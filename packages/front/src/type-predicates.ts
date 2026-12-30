import type { Assumption, SourceSpan } from "@ts-lean/tsir"
import { PredicateUses } from "./predicate-uses.ts"
import { allAround, textOf } from "./lower/syntax-shape.ts"
import { spanOf } from "./span.ts"
import { certain, CheckerPanicError, SyntaxKind, type CheckerAdapter, type Node, type SourceFile, type TypeRef } from "./tsapi.ts"

/* The type predicates that a program writes (T-P6-592). TypeScript takes the word of `s is Item`, and never looks whether the body gives `true`
 * for an `Item` alone. What reads `s.tag` behind it rests on that word, as behind a cast. So each one is an assumption, unless its body is one
 * of the few forms that are read here and proves it. All that is not known here proves nothing. */

interface Written {
  readonly body?: Node
  readonly type?: Node
  readonly parameters?: readonly { readonly name: Node; readonly initializer?: Node }[]
}
interface Predicate {
  readonly assertsModifier?: Node
  readonly parameterName: Node
  readonly type?: Node
}
interface Parts {
  readonly expression: Node
  readonly left: Node
  readonly right: Node
  readonly operand: Node
  readonly operator: SyntaxKind
  readonly operatorToken: Node
  readonly name: Node
  readonly text: string
  readonly statements: readonly Node[]
  readonly thenStatement: Node
  readonly elseStatement?: Node
}
const view = (node: Node): Parts => node as unknown as Parts

/** What a value can be: a part of its declared type, or a value of a primitive kind that a `typeof` found in an `unknown`. */
type Possible = TypeRef | "string" | "number" | "bigint" | "undefined" | "null"
const PRIMITIVES = ["string", "number", "boolean", "bigint", "symbol"] as const
type Literal = string | number | boolean | null | undefined

/** Whether every answer of the body is as the predicate says: the parameter has the type where the answer is `true`, and where it is
 * `false`, TypeScript takes away no part of the declared type that the value can still be. */
class Proof {
  readonly #adapter: CheckerAdapter
  readonly #name: string
  readonly #all: readonly Possible[]
  constructor(adapter: CheckerAdapter, name: string, declared: TypeRef) {
    this.#adapter = adapter
    this.#name = name
    this.#all = certain(() => adapter.unionParts(declared))
  }

  /** Where the condition gives `isTrue`, the value has the claimed type. `asserts x` claims that `x` is truthy. */
  shown(condition: Node, isTrue: boolean, claimed: TypeRef | undefined): boolean {
    return this.#given(condition, isTrue, this.#all).every((part) => (claimed === undefined ? this.#truth(part) === true : this.#is(part, claimed)))
  }

  /** Where the condition is `false`, the value has not the claimed type: no value of the claimed type makes it `false`. Asked of the claimed
   * type and not of the declared one, for TypeScript takes the claim away from the type that the caller has, which can be a narrower one:
   * `(x: unknown): x is string | number => typeof x === "string"`, asked of a `string | number`, leaves nothing where a number is. */
  excluded(condition: Node, claimed: TypeRef): boolean {
    return this.#given(condition, false, certain(() => this.#adapter.unionParts(claimed))).length === 0
  }

  /** What of `parts` the value can be when the condition gives `answer`. */
  #given(condition: Node, answer: boolean, parts: readonly Possible[]): readonly Possible[] {
    const { expression, left, right, operand, operator, operatorToken } = view(condition)
    switch (condition.kind) {
      case SyntaxKind.ParenthesizedExpression:
        return this.#given(expression, answer, parts)
      case SyntaxKind.TrueKeyword:
      case SyntaxKind.FalseKeyword:
        return answer === (condition.kind === SyntaxKind.TrueKeyword) ? parts : []
      case SyntaxKind.PrefixUnaryExpression:
        return operator === SyntaxKind.ExclamationToken ? this.#given(operand, !answer, parts) : parts
      case SyntaxKind.Identifier:
        return this.#isName(condition) ? parts.filter((part) => this.#truth(part) !== !answer) : parts
      case SyntaxKind.PropertyAccessExpression:
        return this.#byMember(condition, parts, (one) => (typeof one === "boolean" ? one : this.#truth(one)) !== !answer)
      case SyntaxKind.BinaryExpression: {
        const op = operatorToken.kind
        if (op === SyntaxKind.AmpersandAmpersandToken || op === SyntaxKind.BarBarToken) {
          // The left side alone decides with `stops`; else the right side is asked.
          const stops = op === SyntaxKind.BarBarToken
          const behind = this.#given(right, answer, this.#given(left, !stops, parts))
          return answer === stops ? [...new Set([...this.#given(left, stops, parts), ...behind])] : behind
        }
        const isEqual = op === SyntaxKind.EqualsEqualsEqualsToken
        if (!isEqual && op !== SyntaxKind.ExclamationEqualsEqualsToken) return parts
        for (const [asked, other] of [[left, right], [right, left]] as const) {
          const literal = this.#literalOf(other)
          if (literal !== undefined) return this.#compared(asked, literal.value, isEqual === answer, parts)
        }
        return parts
      }
      default:
        return parts
    }
  }

  /** `x === "a"`, `x.k === "a"`, `x?.k === "a"`, `typeof x === "string"`. */
  #compared(asked: Node, literal: Literal, isSame: boolean, parts: readonly Possible[]): readonly Possible[] {
    const { expression } = view(asked)
    if (this.#isName(asked)) {
      return parts.flatMap((part) => {
        if (isSame && typeof part !== "string" && this.#adapter.typeFacts(part).has("unknown") && (literal === null || literal === undefined)) return [literal === null ? "null" : "undefined"]
        return this.#canBe(part, literal, isSame) ? [part] : []
      })
    }
    if (asked.kind === SyntaxKind.TypeOfExpression && this.#isName(expression) && typeof literal === "string") {
      return parts.flatMap((part): readonly Possible[] => {
        const kind = this.#kindOf(part)
        if (kind !== undefined) return (kind === literal) === isSame ? [part] : []
        const facts = this.#adapter.typeFacts(part as TypeRef)
        if (this.#isNoPrimitive(part as TypeRef)) return !isSame || literal === "object" || literal === "function" ? [part] : []
        return isSame && facts.has("unknown") && (literal === "string" || literal === "number" || literal === "bigint" || literal === "undefined") ? [literal] : [part]
      })
    }
    if (asked.kind === SyntaxKind.PropertyAccessExpression) return this.#byMember(asked, parts, (one) => (typeof one === "boolean" ? (literal === undefined) === isSame : this.#canBe(one, literal, isSame)))
    return parts
  }

  /** The parts of the value whose member can be one that `fits`. `x?.k` of a part that has no members is `undefined`: `false` stands for it. */
  #byMember(access: Node, parts: readonly Possible[], fits: (one: Possible | false) => boolean): readonly Possible[] {
    const { expression, name } = view(access)
    if (!this.#isName(expression)) return parts
    return parts.filter((part) => {
      if (typeof part === "string") return true
      const facts = this.#adapter.typeFacts(part)
      if (facts.has("undefined") || facts.has("null")) return fits(false)
      const member = certain(() => this.#adapter.propertyNamed(part, view(name).text))
      const type = member === undefined ? undefined : certain(() => this.#adapter.typeOfSymbol(member))
      return type === undefined || certain(() => this.#adapter.unionParts(type)).some(fits)
    })
  }

  /** A literal that is written there. */
  #literalOf(node: Node): { readonly value: Literal } | undefined {
    switch (node.kind) {
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral:
        return { value: view(node).text }
      case SyntaxKind.NumericLiteral:
        return { value: Number(view(node).text) }
      case SyntaxKind.TrueKeyword:
        return { value: true }
      case SyntaxKind.FalseKeyword:
        return { value: false }
      case SyntaxKind.NullKeyword:
        return { value: null }
      case SyntaxKind.Identifier: {
        // A program can have a parameter of this name. What the language itself has is declared nowhere.
        const symbol = textOf(node) === "undefined" ? certain(() => this.#adapter.symbolAt(node)) : undefined
        return symbol !== undefined && this.#adapter.declarationPaths(symbol).length === 0 ? { value: undefined } : undefined
      }
      default:
        return undefined
    }
  }

  #isName(node: Node): boolean {
    return node.kind === SyntaxKind.Identifier && textOf(node) === this.#name
  }

  /** Whether a value of the type can be the literal (`isSame`), or another value. */
  #canBe(part: Possible, literal: Literal, isSame: boolean): boolean {
    const own = this.#unitOf(part)
    if (own !== undefined) return (own.value === literal) === isSame
    // A primitive kind that the literal is not of. An object is none of the literals.
    if (!isSame || typeof part === "string") return true
    const kind = this.#kindOf(part)
    return kind === undefined ? !this.#isNoPrimitive(part) : kind === (literal === null ? "object" : typeof literal)
  }

  /** The one value of a literal type, of `undefined` and of `null`. */
  #unitOf(part: Possible): { readonly value: Literal } | undefined {
    if (part === "undefined" || part === "null") return { value: part === "null" ? null : undefined }
    if (typeof part === "string") return undefined
    const facts = this.#adapter.typeFacts(part)
    if (facts.has("undefined")) return { value: undefined }
    if (facts.has("null")) return { value: null }
    const value = certain(() => this.#adapter.literalValue(part))
    return value === undefined || typeof value === "bigint" ? undefined : { value }
  }

  /** What `typeof` gives, where the type says it. An object can be a function. */
  #kindOf(part: Possible): string | undefined {
    if (typeof part === "string") return part === "null" ? "object" : part
    const facts = this.#adapter.typeFacts(part)
    return facts.has("stringLike") ? "string" : facts.has("numberLike") ? "number" : facts.has("booleanLike") ? "boolean" : facts.has("bigintLike") ? "bigint" : facts.has("undefined") ? "undefined" : facts.has("null") ? "object" : undefined
  }

  /** Whether every value of the type is truthy, or falsy. */
  #truth(part: Possible): boolean | undefined {
    const own = this.#unitOf(part)
    if (own !== undefined) return Boolean(own.value)
    if (typeof part === "string") return undefined
    return this.#isNoPrimitive(part) ? true : undefined
  }

  /** Every value of the type is an object or a function: for each kind of primitive value the type has a member that must be there and that no
   * such value has. Whether TypeScript lets a text stand for the type is not asked: it says no for `{ readonly a?: number }`, and lets the same
   * text through as a `{}` (`const e: {} = ""; const w: W = e`). A text is a `{ readonly length: number }` too. */
  #isNoPrimitive(part: TypeRef): boolean {
    if (!this.#adapter.typeFacts(part).has("object")) return false
    const needed = certain(() => this.#adapter.properties(part)).filter((member) => !this.#adapter.symbolFacts(member).has("optional")).map((member) => this.#adapter.symbolName(member))
    return PRIMITIVES.every((kind) => {
      const primitive = certain(() => this.#adapter.primitiveType(kind))
      return primitive !== undefined && needed.some((name) => certain(() => this.#adapter.propertyNamed(primitive, name)) === undefined)
    })
  }

  /** The part is one of the claimed type. That TypeScript lets an object stand for another type proves
   * nothing: a `{ k }` can have a `t` that its type does not show, and `{ k; t?: number }` says that it is a number. */
  #is(part: Possible, claimed: TypeRef): boolean {
    return certain(() => this.#adapter.unionParts(claimed)).some((one) => {
      if (typeof part !== "string") return this.#adapter.typeId(one) === this.#adapter.typeId(part)
      const facts = this.#adapter.typeFacts(one)
      return facts.has(part) || facts.has("unknown")
    })
  }
}

const QUIET: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword, SyntaxKind.ParenthesizedExpression, SyntaxKind.PropertyAccessExpression, SyntaxKind.TypeOfExpression, SyntaxKind.QuestionDotToken,
  SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.BinaryExpression,
])
/** The expression only reads and compares: what it asks is the value that the caller gave, and it runs nothing that writes it. */
function isQuiet(node: Node): boolean {
  if (!QUIET.has(node.kind) && !(node.kind === SyntaxKind.PrefixUnaryExpression && view(node).operator === SyntaxKind.ExclamationToken)) return false
  let quiet = true
  node.forEachChild((child) => {
    quiet &&= isQuiet(child)
  })
  return quiet
}

/** The condition that the answer of the body is, and the answer that lets the caller go on: `return c`, or `if (c) throw e` of an assertion. */
function conditionOf(body: Node, isAssertion: boolean): readonly [condition: Node, isTrue: boolean] | undefined {
  if (body.kind !== SyntaxKind.Block) return isAssertion ? undefined : [body, true]
  const [only, ...more] = view(body).statements
  if (only === undefined || more.length > 0) return undefined
  const { expression, thenStatement, elseStatement } = view(only)
  if (!isAssertion) return only.kind === SyntaxKind.ReturnStatement && expression !== undefined ? [expression, true] : undefined
  if (only.kind !== SyntaxKind.IfStatement || elseStatement !== undefined) return undefined
  const [first] = thenStatement.kind === SyntaxKind.Block ? view(thenStatement).statements : [thenStatement]
  return first?.kind === SyntaxKind.ThrowStatement ? [expression, false] : undefined
}

/** What the body does not show of the claim. An assertion claims nothing of the values that it throws for. */
interface Open {
  readonly whenTrue: boolean
  readonly whenFalse: boolean
}

function openOf(fn: Written, predicate: Predicate, adapter: CheckerAdapter): Open {
  const { parameterName, type, assertsModifier } = predicate
  const parameter = fn.parameters?.find(({ name }) => name.kind === SyntaxKind.Identifier && parameterName.kind === SyntaxKind.Identifier && textOf(name) === textOf(parameterName))
  const isAssertion = assertsModifier !== undefined
  const asked = parameter === undefined ? undefined : conditionOf(fn.body!, isAssertion)
  const nothing: Open = { whenTrue: true, whenFalse: !isAssertion }
  // A default takes the place of `undefined`, and a default or a pattern can write another parameter: the body asks another value then.
  if (asked === undefined || fn.parameters!.some(({ name, initializer }) => initializer !== undefined || name.kind !== SyntaxKind.Identifier)) return nothing
  const [condition, isTrue] = asked
  if (!isQuiet(condition)) return nothing
  try {
    const symbol = certain(() => adapter.symbolAt(parameter!.name))
    const declared = symbol === undefined ? undefined : certain(() => adapter.typeOfSymbol(symbol))
    const claimed = type === undefined ? undefined : certain(() => adapter.typeAt(type))
    if (declared === undefined || (type !== undefined && claimed === undefined)) return nothing
    const proof = new Proof(adapter, view(parameterName).text, declared)
    return { whenTrue: !proof.shown(condition, isTrue, claimed), whenFalse: !isAssertion && !proof.excluded(condition, claimed!) }
  } catch (error) {
    // The checker could not answer: nothing is proved.
    if (!(error instanceof CheckerPanicError)) throw error
    return nothing
  }
}

/** `extracted`: where the extracted declarations of each file stand.
 *
 * The assumptions about the type predicates that extracted code has: one for each that it writes, and those of
 * `predicate-uses.ts`, one in each declaration for each value. In the order of the source. Nothing of the model rests on refused code. */
export function predicateAssumptions(sourceFile: SourceFile, adapter: CheckerAdapter, repoRoot: string, extracted: ReadonlyMap<string, readonly SourceSpan[]>): Assumption[] {
  const found: { readonly span: SourceSpan; readonly note: string }[] = []
  const calls: Node[] = []
  const around = allAround(extracted.get(spanOf(sourceFile, sourceFile, repoRoot).file) ?? [])
  const outerOf = (span: SourceSpan): SourceSpan | undefined => around(span)[0]
  const walk = (node: Node): void => {
    const { body, type } = node as unknown as Written
    if (body !== undefined && type?.kind === SyntaxKind.TypePredicate) {
      const span = spanOf(type, sourceFile, repoRoot)
      const predicate = type as unknown as Predicate
      const { whenTrue, whenFalse } = outerOf(span) === undefined ? { whenTrue: false, whenFalse: false } : openOf(node as unknown as Written, predicate, adapter)
      if (whenTrue || whenFalse) {
        const claimed = predicate.type === undefined ? undefined : spanOf(predicate.type, sourceFile, repoRoot)
        const type = claimed === undefined ? undefined : `of the type \`${sourceFile.text.slice(claimed.start, claimed.end)}\``
        const other = type === undefined ? "a falsy value" : `a value that is not ${type}`
        const doubts = predicate.assertsModifier !== undefined ? [`return for ${other}`] : [...(whenTrue ? [`answer \`true\` for ${other}`] : []), ...(whenFalse ? [`answer \`false\` for a value ${type}`] : [])]
        found.push({ span, note: `the type predicate \`${sourceFile.text.slice(span.start, span.end)}\` is assumed to be true: TypeScript does not check it, and the body may ${doubts.join(", or ")}` })
      }
    }
    if ((node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression) && outerOf(spanOf(node, sourceFile, repoRoot)) !== undefined) calls.push(node)
    node.forEachChild(walk)
  }
  sourceFile.forEachChild(walk)
  const seen = new Set<string>()
  for (const { at, says, symbol } of new PredicateUses(adapter).of(calls)) {
    const span = spanOf(at, sourceFile, repoRoot)
    const text = sourceFile.text.slice(span.start, span.end)
    const key = `${outerOf(span)?.start} ${symbol === undefined ? "" : adapter.symbolId(symbol)} ${text} ${says}`
    if (seen.has(key)) continue
    seen.add(key)
    found.push({ span, note: `\`${text}\` ${says}` })
  }
  return found.sort((a, b) => a.span.start - b.span.start).map(({ span, note }, i) => ({ id: `a:predicate.${i + 1}`, k: "cast", span, note }))
}

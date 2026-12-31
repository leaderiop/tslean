import { textOf } from "./lower/syntax-shape.ts"
import { isEsLibraryPath } from "./origin.ts"
import { certain, SyntaxKind, type CheckerAdapter, type Node, type SymbolRef, type TypeRef } from "./tsapi.ts"

/* What the body of a type predicate proves of its claim (T-P6-592, T-P6-596). A few forms are read. All that is not known here proves nothing. */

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
  readonly arguments: readonly Node[]
  readonly questionDotToken?: Node
  readonly body: Node
  readonly parameters: readonly Parameter[]
  readonly modifiers?: readonly Node[]
  readonly asteriskToken?: Node
}
interface Parameter {
  readonly name: Node
  readonly initializer?: Node
  readonly dotDotDotToken?: Node
}
const view = (node: Node): Parts => node as unknown as Parts

type Literal = string | number | boolean | null | undefined
/** One value that a comparison found. */
class Unit {
  readonly value: Literal
  constructor(value: Literal) {
    this.value = value
  }
}
/** A real array, and what each element can be. */
class List {
  readonly elements: readonly Possible[]
  readonly isReadonly: boolean
  constructor(elements: readonly Possible[], isReadonly: boolean) {
    this.elements = elements
    this.isReadonly = isReadonly
  }
}
/** What tests find in an `unknown`. An `object` is one that is no array and no function. */
type Kind = "unknown" | "string" | "number" | "bigint" | "symbol" | "object" | "function"
/** What a value can be: a part of its declared type, or what the tests before found. */
type Possible = TypeRef | Kind | Unit | List
const PRIMITIVES = ["string", "number", "boolean", "bigint", "symbol"] as const
const BOOLEANS: readonly Unit[] = [new Unit(true), new Unit(false)]
const ARRAY = new List(["unknown"], false)
/** What an `unknown` can be behind each answer of `typeof`. */
const BY_TYPEOF: ReadonlyMap<Literal, readonly Possible[]> = new Map<Literal, readonly Possible[]>([
  ["string", ["string"]], ["number", ["number"]], ["bigint", ["bigint"]], ["symbol", ["symbol"]], ["boolean", BOOLEANS],
  ["undefined", [new Unit(undefined)]], ["object", [new Unit(null), ARRAY, "object"]], ["function", ["function"]],
])
const WORDS: Readonly<Record<Exclude<Kind, "unknown" | "object">, string>> = { string: "a text", number: "a number", bigint: "a bigint", symbol: "a symbol", function: "a function" }

const isType = (part: Possible): part is TypeRef => typeof part !== "string" && !(part instanceof Unit) && !(part instanceof List)

/** Whether every answer of the body is as the predicate says: the parameter has the type where the answer is `true`, and where it is
 * `false`, TypeScript takes away no part of the declared type that the value can still be. */
export class Proof {
  readonly #adapter: CheckerAdapter
  readonly #name: string
  constructor(adapter: CheckerAdapter, name: string) {
    this.#adapter = adapter
    this.#name = name
  }

  /** What has not the claimed type, and still makes the condition give `isTrue`. `asserts x` claims that `x` is truthy. */
  wrong(condition: Node, isTrue: boolean, declared: TypeRef, claimed: TypeRef | undefined): readonly Possible[] {
    return this.#given(condition, isTrue, this.#partsOf(declared)).filter((part) => (claimed === undefined ? this.#truth(part) !== true : !this.#is(part, claimed)))
  }

  /** What of the claimed type makes the condition `false`. Asked of the claimed
   * type and not of the declared one, for TypeScript takes the claim away from the type that the caller has, which can be a narrower one:
   * `(x: unknown): x is string | number => typeof x === "string"`, asked of a `string | number`, leaves nothing where a number is. */
  missed(condition: Node, claimed: TypeRef): readonly Possible[] {
    return this.#given(condition, false, this.#partsOf(claimed))
  }

  /** The names of these values, or nothing where one has no name that says more than its type. */
  named(parts: readonly Possible[], claimed: TypeRef | undefined): readonly string[] {
    const isDictionary = claimed !== undefined && certain(() => this.#adapter.unionParts(claimed)).some((one) => certain(() => this.#adapter.indexInfos(one)).some(({ key }) => key === "string"))
    const names = parts.map((part): readonly string[] | undefined => {
      if (part instanceof List) return ["an array"]
      if (part instanceof Unit) return [`\`${JSON.stringify(part.value) ?? "undefined"}\``]
      if (part === "object") return isDictionary ? ["a `Date`", "a `Map`", "an instance of a class"] : ["an object of another type"]
      return part === "unknown" || isType(part) ? undefined : [WORDS[part]]
    })
    return names.includes(undefined) ? [] : [...new Set(names.flatMap((name) => name ?? []))]
  }

  /** The parts of a type. An `unknown` can be anything, and an `object` a function or an array as well. */
  #partsOf(type: TypeRef): readonly Possible[] {
    return certain(() => this.#adapter.unionParts(type)).flatMap((part): readonly Possible[] => {
      const facts = this.#adapter.typeFacts(part)
      if (facts.has("unknown") || facts.has("any")) return ["unknown"]
      return this.#isObjectKeyword(part) ? [ARRAY, "object", "function"] : [part]
    })
  }
  #isObjectKeyword(type: TypeRef): boolean {
    return !this.#adapter.typeFacts(type).has("object") && certain(() => this.#adapter.typeText(type)) === "object"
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
      case SyntaxKind.CallExpression:
        return this.#byCall(condition, answer, parts)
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

  /** `Array.isArray(x)`, `x.every((y) => …)`: `isQuiet` lets no other call in. */
  #byCall(call: Node, answer: boolean, parts: readonly Possible[]): readonly Possible[] {
    const { expression, arguments: [given] } = view(call)
    if (given === undefined) return parts
    const asked = arrayCallOf(this.#adapter, call)
    if (asked === "isArray") {
      if (!this.#isName(given)) return parts
      return parts.flatMap((part): readonly Possible[] => {
        if (part === "unknown") return answer ? [ARRAY] : [part]
        const isArray = this.#isArray(part)
        return isArray === undefined || isArray === answer ? [part] : []
      })
    }
    if (asked !== "every" || !this.#isName(view(expression).expression)) return parts
    const [condition] = answerOf(view(given).body) ?? []
    const own = view(given).parameters[0]
    if (condition === undefined || own === undefined) return parts
    const inside = new Proof(this.#adapter, view(own.name).text)
    return parts.flatMap((part): readonly Possible[] => {
      const list = this.#listOf(part)
      if (list === undefined) return [part]
      const elements = inside.#given(condition, answer, list.elements)
      // `false` needs one element that the condition is `false` for.
      return answer ? [new List(elements, list.isReadonly)] : elements.length === 0 ? [] : [part]
    })
  }

  /** Whether the value is a real array. The model holds a value of an array type as a list, so one is. */
  #isArray(part: Possible): boolean | undefined {
    if (part instanceof List) return true
    if (!isType(part)) return part === "unknown" ? undefined : false
    if (this.#isArrayType(part)) return true
    return this.#kindOf(part) === undefined ? undefined : false
  }

  /** An array whose elements have one type; `#isArrayType`: a tuple too. */
  #isArrayOf(type: TypeRef): boolean {
    return certain(() => this.#adapter.typeFacts(type).has("array"))
  }

  #isArrayType(type: TypeRef): boolean {
    return certain(() => this.#adapter.typeFacts(type).has("array") || this.#adapter.typeFacts(type).has("tuple"))
  }

  /** `T[]`, not `readonly T[]`, of a type that is one of the two. */
  #isWritable(array: TypeRef): boolean {
    const symbol = certain(() => this.#adapter.typeSymbol(array))
    return symbol === undefined || this.#adapter.symbolName(symbol) !== "ReadonlyArray"
  }

  #listOf(part: Possible): List | undefined {
    if (!isType(part)) return part instanceof List ? part : undefined
    if (!this.#isArrayOf(part)) return undefined
    const [element] = certain(() => this.#adapter.typeArguments(part)) ?? []
    return element === undefined ? undefined : new List(this.#partsOf(element), !this.#isWritable(part))
  }

  /** `x === "a"`, `x.k === "a"`, `x?.k === "a"`, `typeof x === "string"`. */
  #compared(asked: Node, literal: Literal, isSame: boolean, parts: readonly Possible[]): readonly Possible[] {
    const { expression } = view(asked)
    if (this.#isName(asked)) {
      return parts.flatMap((part) => {
        if (!this.#canBe(part, literal, isSame)) return []
        // A whole kind of values becomes this one.
        return isSame && (typeof part === "string" || (isType(part) && ["string", "number"].some((kind) => this.#adapter.typeFacts(part).has(kind as "string" | "number")))) ? [new Unit(literal)] : [part]
      })
    }
    if (asked.kind === SyntaxKind.TypeOfExpression && this.#isName(expression) && typeof literal === "string") {
      return parts.flatMap((part): readonly Possible[] => {
        if (part === "unknown") return isSame ? (BY_TYPEOF.get(literal) ?? []) : [part]
        const kind = this.#kindOf(part)
        if (kind !== undefined) return (kind === literal) === isSame ? [part] : []
        return this.#isNoPrimitive(part) && isSame && literal !== "object" && literal !== "function" ? [] : [part]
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
      if (!isType(part)) return true
      const facts = this.#adapter.typeFacts(part)
      if (facts.has("undefined") || facts.has("null")) return fits(false)
      const member = certain(() => this.#adapter.propertyNamed(part, view(name).text))
      const type = member === undefined ? undefined : certain(() => this.#adapter.typeOfSymbol(member))
      return type === undefined || certain(() => this.#adapter.unionParts(type)).some(fits)
    })
  }

  /** A literal that is written there. */
  #literalOf(node: Node): Unit | undefined {
    switch (node.kind) {
      case SyntaxKind.StringLiteral:
      case SyntaxKind.NoSubstitutionTemplateLiteral:
        return new Unit(view(node).text)
      case SyntaxKind.NumericLiteral:
        return new Unit(Number(view(node).text))
      case SyntaxKind.PrefixUnaryExpression:
        return isNegative(node) ? new Unit(-Number(view(view(node).operand).text)) : undefined
      case SyntaxKind.TrueKeyword:
        return new Unit(true)
      case SyntaxKind.FalseKeyword:
        return new Unit(false)
      case SyntaxKind.NullKeyword:
        return new Unit(null)
      case SyntaxKind.Identifier: {
        // A program can have a parameter of this name. What the language itself has is declared nowhere.
        const symbol = textOf(node) === "undefined" ? certain(() => this.#adapter.symbolAt(node)) : undefined
        return symbol !== undefined && this.#adapter.declarationPaths(symbol).length === 0 ? new Unit(undefined) : undefined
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
    if (!isSame || part === "unknown") return true
    // A primitive kind that the literal is not of. An object is none of the literals.
    if (part instanceof List || part === "object" || part === "function") return false
    const word = this.#kindOf(part)
    return word === undefined || word === "object" ? !this.#isNoPrimitive(part) : word === typeof literal
  }

  /** The one value of a literal type, of `undefined` and of `null`. */
  #unitOf(part: Possible): Unit | undefined {
    if (part instanceof Unit) return part
    if (!isType(part)) return undefined
    const facts = this.#adapter.typeFacts(part)
    if (facts.has("undefined")) return new Unit(undefined)
    if (facts.has("null")) return new Unit(null)
    const value = certain(() => this.#adapter.literalValue(part))
    return value === undefined || typeof value === "bigint" ? undefined : new Unit(value)
  }

  /** What `typeof` gives, where the type says it. An object can be a function, and an array is none. */
  #kindOf(part: Possible): string | undefined {
    if (typeof part === "string") return part === "unknown" ? undefined : part
    if (part instanceof List) return "object"
    if (part instanceof Unit) return part.value === null ? "object" : typeof part.value
    const facts = this.#adapter.typeFacts(part)
    return facts.has("stringLike") ? "string" : facts.has("numberLike") ? "number" : facts.has("booleanLike") ? "boolean" : facts.has("bigintLike") ? "bigint" : facts.has("esSymbolLike") ? "symbol" : facts.has("undefined") ? "undefined" : facts.has("null") || this.#isArrayType(part) ? "object" : undefined
  }

  /** Whether every value of the type is truthy, or falsy. */
  #truth(part: Possible): boolean | undefined {
    const own = this.#unitOf(part)
    if (own !== undefined) return Boolean(own.value)
    if (part instanceof List || part === "object" || part === "function" || part === "symbol") return true
    return this.#isNoPrimitive(part) ? true : undefined
  }

  /** Every value of the type is an object or a function: for each kind of primitive value the type has a member that must be there and that no
   * such value has. Whether TypeScript lets a text stand for the type is not asked: it says no for `{ readonly a?: number }`, and lets the same
   * text through as a `{}` (`const e: {} = ""; const w: W = e`). A text is a `{ readonly length: number }` too. */
  #isNoPrimitive(part: Possible): boolean {
    if (!isType(part) || !this.#adapter.typeFacts(part).has("object")) return false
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
      if (isType(part)) return this.#adapter.typeId(one) === this.#adapter.typeId(part)
      const facts = this.#adapter.typeFacts(one)
      if (facts.has("unknown") || facts.has("any")) return true
      if (part instanceof Unit) return this.#holds(one, part)
      if (part === "object" || part === "function") return this.#isObjectKeyword(one)
      if (!(part instanceof List)) return facts.has(part === "symbol" ? "esSymbol" : (part as "string" | "number" | "bigint"))
      if (this.#isObjectKeyword(one)) return true
      const wanted = this.#isArrayOf(one) ? certain(() => this.#adapter.typeArguments(one))?.[0] : undefined
      return wanted !== undefined && (!part.isReadonly || !this.#isWritable(one)) && part.elements.every((element) => this.#is(element, wanted))
    })
  }

  /** Whether the type has this value. The value of an `enum` is written with its name: a literal is none. */
  #holds(type: TypeRef, unit: Unit): boolean {
    const facts = this.#adapter.typeFacts(type)
    if (facts.has("enumLike")) return false
    const own = this.#unitOf(type)
    if (own !== undefined) return own.value === unit.value
    const word = typeof unit.value
    return (word === "string" || word === "number" || word === "boolean") && facts.has(word)
  }
}

const QUIET: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.Identifier, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NumericLiteral, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword, SyntaxKind.ParenthesizedExpression, SyntaxKind.PropertyAccessExpression, SyntaxKind.TypeOfExpression, SyntaxKind.QuestionDotToken,
  SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.BinaryExpression,
])
const isNegative = (node: Node): boolean => node.kind === SyntaxKind.PrefixUnaryExpression && view(node).operator === SyntaxKind.MinusToken && view(node).operand.kind === SyntaxKind.NumericLiteral

/** The expression only reads and compares: what it asks is the value that the caller gave, and it runs nothing that writes it. */
export function isQuiet(node: Node, adapter: CheckerAdapter): boolean {
  if (isNegative(node)) return true
  if (node.kind === SyntaxKind.CallExpression) {
    const [given] = view(node).arguments
    const asked = arrayCallOf(adapter, node)
    if (asked === undefined || given === undefined) return false
    if (asked === "isArray") return isQuiet(given, adapter)
    const condition = isPlain(given) ? answerOf(view(given).body) : undefined
    return condition !== undefined && isQuiet(view(view(node).expression).expression, adapter) && isQuiet(condition[0], adapter)
  }
  if (!QUIET.has(node.kind) && !(node.kind === SyntaxKind.PrefixUnaryExpression && view(node).operator === SyntaxKind.ExclamationToken)) return false
  let quiet = true
  node.forEachChild((child) => {
    quiet &&= isQuiet(child, adapter)
  })
  return quiet
}

/** `(y) => …`, `function (y) { … }`: one name, and what the caller gives stands behind it. An `async` function and a generator answer with an
 * object, which is truthy whatever the body says. */
function isPlain(node: Node): boolean {
  if (node.kind !== SyntaxKind.ArrowFunction && node.kind !== SyntaxKind.FunctionExpression) return false
  if ((view(node).modifiers?.length ?? 0) > 0 || view(node).asteriskToken !== undefined) return false
  const [own, ...more] = view(node).parameters
  return own !== undefined && more.length === 0 && own.name.kind === SyntaxKind.Identifier && own.initializer === undefined && own.dotDotDotToken === undefined
}

/** `Array.isArray(…)` and `x.every(…)` with one argument, where both are the library's own. */
function arrayCallOf(adapter: CheckerAdapter, call: Node): "isArray" | "every" | undefined {
  const { expression: callee, arguments: given, questionDotToken } = view(call)
  if (questionDotToken !== undefined || given.length !== 1 || callee.kind !== SyntaxKind.PropertyAccessExpression || view(callee).questionDotToken !== undefined) return undefined
  const { expression: of, name } = view(callee)
  const member = textOf(name)
  if (member !== "isArray" && member !== "every") return undefined
  const symbol = certain(() => adapter.symbolAt(name))
  if (symbol === undefined || !isOfLibrary(adapter, symbol)) return undefined
  const owner = certain(() => adapter.parentSymbol(symbol))
  const type = owner === undefined ? undefined : adapter.symbolName(owner)
  if (member === "every") return type === "Array" || type === "ReadonlyArray" ? "every" : undefined
  // A program can have a value of this name.
  const global = of.kind === SyntaxKind.Identifier && textOf(of) === "Array" ? certain(() => adapter.symbolAt(of)) : undefined
  return type === "ArrayConstructor" && global !== undefined && isValueOfLibrary(adapter, global) ? "isArray" : undefined
}
/** The value is the library's. An interface that a package adds to its name (`@types/node`) leaves it so. */
function isValueOfLibrary(adapter: CheckerAdapter, symbol: SymbolRef): boolean {
  const values = certain(() => adapter.declarationsOf(symbol)).filter(({ kind }) => kind !== SyntaxKind.InterfaceDeclaration)
  return values.length > 0 && values.every((at) => isEsLibraryPath((certain(() => adapter.sourceFileOf(at)) as { readonly fileName: string } | undefined)?.fileName ?? ""))
}
function isOfLibrary(adapter: CheckerAdapter, symbol: SymbolRef): boolean {
  const paths = adapter.declarationPaths(symbol)
  return paths.length > 0 && paths.every(isEsLibraryPath)
}

/** The condition that the answer of the body is: an expression, or `{ return c }`. */
function answerOf(body: Node): readonly [condition: Node, isTrue: boolean] | undefined {
  if (body.kind !== SyntaxKind.Block) return [body, true]
  const [only, ...more] = view(body).statements
  const expression = only === undefined || more.length > 0 || only.kind !== SyntaxKind.ReturnStatement ? undefined : view(only).expression
  return expression === undefined ? undefined : [expression, true]
}

/** The condition that decides, and the answer that lets the caller go on: `return c`, or `if (c) throw e` of an assertion. */
export function conditionOf(body: Node, isAssertion: boolean): readonly [condition: Node, isTrue: boolean] | undefined {
  if (!isAssertion) return answerOf(body)
  if (body.kind !== SyntaxKind.Block) return undefined
  const [only, ...more] = view(body).statements
  if (only === undefined || more.length > 0) return undefined
  const { expression, thenStatement, elseStatement } = view(only)
  if (only.kind !== SyntaxKind.IfStatement || elseStatement !== undefined) return undefined
  const [first] = thenStatement.kind === SyntaxKind.Block ? view(thenStatement).statements : [thenStatement]
  return first?.kind === SyntaxKind.ThrowStatement ? [expression, false] : undefined
}

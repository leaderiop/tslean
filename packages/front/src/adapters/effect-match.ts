/** `Match` of effect where it is a `switch` (EL-COMP-011 §4.1, T-P6-825).
 *
 * `Match.value(x).pipe(…)` runs the first arm whose pattern fits, and `Match.type<T>().pipe(…)` is the function that does so with its
 * argument. With `tagsExhaustive`, or with `when` and `whenOr` over literals and `exhaustive` at the end, that is the `switch` over the
 * tag or over the value, in each release that was compared with our rows. Every other form is refused, and says why. */
import type { Diagnostic, LocalId, TsirExpr, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { typeKey } from "@ts-lean/tsir"
import { bindingKind, certain, SyntaxKind } from "../tsapi.ts"
import type { Node, TypeRef, VariableDeclarationList } from "../tsapi.ts"
import { mapType } from "../types.ts"
import { unionMembers } from "../types/substitution.ts"
import { caseLabel } from "../lower/case-label.ts"
import type { LabelValue } from "../lower/case-label.ts"
import { bindLocal, freshSynthesizedLocal, lowerExpr, spanIn, withLocalScope } from "../lower/context.ts"
import type { LowerContext } from "../lower/context.ts"
import { placeArm } from "../lower/expr/callback-place.ts"
import { checkerContextualType, isConstAssertion } from "../lower/expr/demanded-type.ts"
import { lowerAccessorRead } from "../lower/expr/class-members.ts"
import { lowerPatternPropertyRead } from "../lower/expr/field.ts"
import { refuseType, typeAt } from "../lower/expr/lowered.ts"
import { isDiagnostic } from "../lower/lowered-statements.ts"
import type { LoweredStatements } from "../lower/lowered-statements.ts"
import { completesNormally } from "../tsir-completion.ts"
import { skipParentheses } from "./async.ts"
import { hasModifier, memberKey, n, textOf } from "./effect-syntax.ts"
import { argumentsOf, calleeOf, matchName, matcherAt, refuse } from "./effect-match-place.ts"

/** An arm: what its value fits, and the function that gives the result. */
interface Arm {
  readonly labels: readonly LabelValue[]
  /** The constant lists that give some of the labels. */
  readonly lists: readonly TsirExpr[]
  readonly fn: Node
}

/** What the arms of a {@link Matcher} compare: the tag of the value, or the value. */
interface Arms {
  readonly tagged: boolean
  readonly arms: readonly Arm[]
}

const ADMITTED = "`Match.tagsExhaustive`, or `Match.when` and `Match.whenOr` over literals with `Match.exhaustive` at the end"

/** Why a part of `Match` is not read, where the reason is more than that it is no `switch` of ours. */
const NOT_READ: ReadonlyMap<string, string> = new Map([
  ["tags", "`Match.tags` with an arm that is `undefined` fails in effect 4.0.0-rc.117 and 4.1.2, and goes on in 4.2.3: name every tag in `Match.tagsExhaustive`"],
  ["orElse", "`Match.orElse` is not read: name every case, and end with `Match.exhaustive`"],
  ["orElseAbsurd", "`Match.orElseAbsurd` throws for a value that no arm names: name every case, and end with `Match.exhaustive`"],
  ["tag", "`Match.tag` is not read: name every tag in `Match.tagsExhaustive`"],
  ["not", "`Match.not` fits every value but one: name the cases that it stands for"],
  ["option", "`Match.option` gives an `Option` for a value that no arm names: name every case, and end with `Match.exhaustive`"],
  ["result", "`Match.result` gives a `Result` for a value that no arm names: name every case, and end with `Match.exhaustive`"],
])

/** The arms of the steps, in order. */
function armsOf(ctx: LowerContext, at: Node, steps: readonly Node[]): Arms | Diagnostic {
  const arms: Arm[] = []
  for (const [i, step] of steps.entries()) {
    const last = i === steps.length - 1
    const name = step.kind === SyntaxKind.SpreadElement ? undefined : matchName(ctx, step)
    const key = step.kind === SyntaxKind.CallExpression && calleeOf(step).kind === SyntaxKind.CallExpression ? matchName(ctx, calleeOf(step)) : undefined
    if (key !== undefined) return refuse(ctx, step, `\`Match.${key}\` is not read: compare the tag \`_tag\` with \`Match.tagsExhaustive\``)
    if (name === undefined) return refuse(ctx, step, `a step of a \`Match\` that is not written in place is not read: write ${ADMITTED}`)
    const called = step.kind === SyntaxKind.CallExpression
    if (name === "exhaustive" && !called && last && arms.length > 0) return { tagged: false, arms }
    if (name === "tagsExhaustive" && called && last && arms.length === 0) {
      const tagged = armsOfTags(ctx, step)
      return "code" in tagged ? tagged : { tagged: true, arms: tagged }
    }
    if ((name !== "when" && name !== "whenOr") || !called) {
      return refuse(ctx, step, NOT_READ.get(name) ?? `\`Match.${name}\` is not read here: a \`Match\` is read with ${ADMITTED}`)
    }
    const arm = armOfLiterals(ctx, step)
    if ("code" in arm) return arm
    arms.push(arm)
  }
  return refuse(ctx, at, `a \`Match\` that does not end is a matcher and no value: end it with \`Match.exhaustive\``)
}

/** `Match.when(literal, f)` and `Match.whenOr(literal, …, f)`. */
function armOfLiterals(ctx: LowerContext, step: Node): Arm | Diagnostic {
  const args = argumentsOf(step)
  const fn = args.at(-1)
  if (fn === undefined || args.length < 2) return refuse(ctx, step, "an arm of a `Match` needs a literal and a function")
  const labels: LabelValue[] = []
  const lists: TsirExpr[] = []
  for (const pattern of args.slice(0, -1).flatMap((one) => (one.kind === SyntaxKind.SpreadElement ? (writtenList(ctx, one) ?? [one]) : [one]))) {
    if (pattern.kind === SyntaxKind.SpreadElement) return refuse(ctx, pattern, "the patterns that a spread gives are read where it spreads a constant written as a list of literals `as const`: write each literal")
    const bare = skipParentheses(pattern)
    if (bare.kind === SyntaxKind.ArrowFunction || bare.kind === SyntaxKind.FunctionExpression) {
      return refuse(ctx, pattern, "a function as a pattern is a test of the program, and no literal: use an `if`")
    }
    if (bare.kind === SyntaxKind.ObjectLiteralExpression) {
      return refuse(ctx, pattern, "an object as a pattern is not read: effect 4.0.0-rc.117 and 4.1.2 compare a key of it that is not enumerable, and 4.2.3 does not. Compare a tag with `Match.tagsExhaustive`")
    }
    if (bare.kind === SyntaxKind.ArrayLiteralExpression) {
      return refuse(ctx, pattern, "an array as a pattern is not read: one that is longer than the value fits it in effect 4.0.0-rc.117, and not in 4.1.2 and 4.2.3")
    }
    // What lowering a name reports about it is no reason here: the one that is given is that it is no literal.
    const before = ctx.diagnostics.length
    const label = caseLabel(ctx, bare)
    if ("refusal" in label) {
      ctx.diagnostics.length = before
      return refuse(ctx, pattern, "a pattern of a `Match` that is no text, boolean, `null` or integer written in place is not read: write the literal")
    }
    labels.push(label.value)
  }
  for (const pattern of args) {
    if (pattern.kind !== SyntaxKind.SpreadElement) continue
    const list = lowerExpr(ctx, calleeOf(pattern))
    if ("code" in list) return list
    lists.push(list)
  }
  return { labels, lists, fn }
}

/** The elements of the list that `spread` spreads, a constant declared as `[…] as const`; `undefined` for any other. */
function writtenList(ctx: LowerContext, spread: Node): readonly Node[] | undefined {
  const symbol = certain(() => ctx.adapter.symbolAt(calleeOf(spread)))
  const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(ctx.adapter.canonicalSymbol(symbol)))
  const initializer = declaration?.kind === SyntaxKind.VariableDeclaration && isConstant(ctx, declaration) ? (n(declaration)["initializer"] as Node | undefined) : undefined
  if (initializer?.kind !== SyntaxKind.AsExpression || !isConstAssertion(ctx, initializer)) return undefined
  const list = skipParentheses(calleeOf(initializer))
  return list.kind === SyntaxKind.ArrayLiteralExpression ? (n(list)["elements"] as readonly Node[]) : undefined
}

function isConstant(ctx: LowerContext, declaration: Node): boolean {
  const list = certain(() => ctx.adapter.parentOf(declaration))
  return list !== undefined && bindingKind(list as VariableDeclarationList) === "const"
}

/** `Match.tagsExhaustive({ A: f, … })`. */
function armsOfTags(ctx: LowerContext, step: Node): readonly Arm[] | Diagnostic {
  const fields = argumentsOf(step)[0]
  const literal = fields === undefined ? undefined : skipParentheses(fields)
  if (literal?.kind !== SyntaxKind.ObjectLiteralExpression) return refuse(ctx, fields ?? step, "the arms of `Match.tagsExhaustive` are read where they are written in place, as an object literal")
  const arms: Arm[] = []
  const seen = new Set<string>()
  for (const property of n(literal)["properties"] as readonly Node[]) {
    if (property.kind === SyntaxKind.SpreadAssignment) return refuse(ctx, property, "the arms that a spread gives are not read: write each tag")
    const name = n(property)["name"] as Node
    const tag = name.kind === SyntaxKind.NumericLiteral ? undefined : memberKey(ctx.adapter, name)
    if (tag === undefined) return refuse(ctx, name, "the tag of an arm is a name or a text: a number fits the tag `1` and the tag `\"1\"`, and a computed key is not read")
    if (tag === "__proto__") return refuse(ctx, name, "`__proto__: f` makes no arm: it sets the prototype of the object")
    if (property.kind !== SyntaxKind.PropertyAssignment) return refuse(ctx, property, ARM)
    if (seen.has(tag)) return refuse(ctx, name, `the tag ${JSON.stringify(tag)} has two arms: JavaScript keeps the last one`)
    seen.add(tag)
    arms.push({ labels: [tag], lists: [], fn: n(property)["initializer"] as Node })
  }
  return arms
}

const ARM = "an arm of a `Match` is read where it is an arrow function written in place, with at most one parameter, which is a name alone"

/** The parameter of an arm; `null` when it has none. */
function parameterOf(ctx: LowerContext, fn: Node): Node | null | Diagnostic {
  const { parameters, typeParameters } = n(fn) as unknown as { readonly parameters?: readonly Node[]; readonly typeParameters?: readonly Node[] }
  if (fn.kind !== SyntaxKind.ArrowFunction || hasModifier(fn, SyntaxKind.AsyncKeyword) || typeParameters !== undefined || parameters === undefined || parameters.length > 1) return refuse(ctx, fn, ARM)
  const parameter = parameters[0]
  if (parameter === undefined) return null
  const view = n(parameter) as unknown as { readonly name: Node; readonly type?: Node; readonly initializer?: Node; readonly dotDotDotToken?: unknown }
  if (view.type !== undefined) return refuse(ctx, parameter, "the parameter of an arm takes its type from the pattern: leave its own type out")
  return view.name.kind !== SyntaxKind.Identifier || view.initializer !== undefined || view.dotDotDotToken !== undefined ? refuse(ctx, parameter, ARM) : view.name
}

/** The tag of `subject`, when each member of its type has one that is a text, and an arm for it. It is read as a written `subject._tag` is. */
function tagOf(ctx: LowerContext, subject: TsirExpr, type: TypeRef, arms: readonly Arm[], at: Node): TsirExpr | Diagnostic {
  const tags = new Set(arms.map((arm) => arm.labels[0]))
  const tagTypeOf = (one: TypeRef): TypeRef | undefined => {
    const property = certain(() => ctx.adapter.propertyNamed(one, "_tag"))
    return property === undefined ? undefined : certain(() => ctx.adapter.typeOfSymbol(property))
  }
  for (const member of unionMembers(ctx.adapter, type)) {
    const own = tagTypeOf(member)
    const tag = own === undefined ? undefined : certain(() => ctx.adapter.literalValue(own))
    if (typeof tag !== "string") return refuse(ctx, at, "`Match.tagsExhaustive` is read over a union whose every member has a `_tag` that is one text")
    if (!tags.has(tag)) return refuse(ctx, at, `no arm names the tag ${JSON.stringify(tag)}: effect throws for it`)
  }
  const accessor = lowerAccessorRead(ctx, at, at, subject, "_tag", false)
  if (accessor !== undefined) return accessor
  const read = lowerPatternPropertyRead(ctx, at, subject, "_tag")
  const mapped = mapType(ctx.types, tagTypeOf(type)!, at, 0)
  return "code" in read ? read : "code" in mapped ? refuseType(ctx, { refusal: mapped }) : { ...read, type: mapped }
}

/** The `switch` over `subject`, a local of the type `type`, whose every arm returns. `demanded`: what the place of the result takes. */
function switchOver(ctx: LowerContext, at: Node, read: Arms, subject: Extract<TsirExpr, { readonly k: "var" }>, type: TypeRef, demanded: TypeRef | undefined): LoweredStatements {
  const scrutinee = read.tagged ? tagOf(ctx, subject, type, read.arms, at) : subject
  if ("code" in scrutinee) return scrutinee
  // Each list that a pattern spreads is read where the patterns are.
  const lists = read.arms.flatMap((arm) => arm.lists).map((list): TsirStmt => ({ k: "let", id: freshSynthesizedLocal(ctx, "patterns"), name: "patterns'", type: list.type, mutable: false, init: list }))
  const cases: Extract<TsirStmt, { readonly k: "switch" }>["cases"][number][] = []
  for (const arm of read.arms) {
    const body = armBody(ctx, arm.fn, subject, demanded)
    if (isDiagnostic(body)) return body
    cases.push({ match: { k: "literal", values: [...arm.labels] }, body, fallsThrough: false })
  }
  return [...lists, { k: "switch", scrutinee, cases, default: null }]
}

/** The body of an arm, which binds its parameter to the value: in the case of its pattern that has the type the checker gives it. */
function armBody(ctx: LowerContext, written: Node, subject: Extract<TsirExpr, { readonly k: "var" }>, demanded: TypeRef | undefined): LoweredStatements {
  const fn = skipParentheses(written)
  const parameter = parameterOf(ctx, fn)
  if (parameter !== null && "code" in parameter) return parameter
  if (demanded !== undefined && n(fn)["type"] === undefined) placeArm(fn, demanded)
  return withLocalScope(ctx, (): LoweredStatements => {
    const head: TsirStmt[] = []
    if (parameter !== null) {
      const type = typeAt(ctx, parameter)
      if (!("type" in type)) return refuseType(ctx, type)
      const name = textOf(parameter)!
      head.push({ k: "let", id: bindLocal(ctx, parameter, name), name, type: type.type, mutable: false, init: { ...subject, type: type.type } })
    }
    const body = ctx.lowerers.body(ctx, n(fn)["body"] as Node)
    if (isDiagnostic(body)) return body
    // An arm that reaches its end gives `undefined`, and nothing after the `switch` runs. TypeScript lets an arm reach it only where its result
    // takes `undefined`: the end of any other is a `switch` over every case.
    return [...head, ...body, ...(completesNormally(body) && givesUndefined(ctx, fn) ? [{ k: "return", value: null } as const] : [])]
  })
}

/** Does the result of the function `fn` take `undefined`? */
function givesUndefined(ctx: LowerContext, fn: Node): boolean {
  const type = certain(() => ctx.adapter.typeAt(fn))
  const signature = type === undefined ? undefined : certain(() => ctx.adapter.callSignatures(type))[0]
  if (signature === undefined) return true
  const returnType = certain(() => ctx.adapter.signatureShape(signature)).returnType
  return returnType === undefined || unionMembers(ctx.adapter, returnType).some((part) => {
    const facts = certain(() => ctx.adapter.typeFacts(part))
    return facts.has("undefined") || facts.has("void") || facts.has("any") || facts.has("unknown")
  })
}

/** The statements of `return Match.value(x).pipe(…)`; `undefined` when the expression is another. */
export function lowerReturnedMatch(ctx: LowerContext, node: Node): LoweredStatements | undefined {
  const matcher = matcherAt(ctx, node)
  if (matcher?.kind !== "value") return undefined
  const read = armsOf(ctx, node, matcher.steps)
  if ("code" in read) return read
  const value = lowerExpr(ctx, matcher.of)
  if ("code" in value) return value
  const type = certain(() => ctx.adapter.typeAt(matcher.of))
  if (type === undefined) return refuse(ctx, matcher.of, "the value of a `Match` has no type")
  const held: TsirStmt[] = []
  let subject = value
  if (subject.k !== "var") {
    const id = freshSynthesizedLocal(ctx, "match")
    held.push({ k: "let", id, name: "match'", type: value.type, mutable: false, init: value })
    subject = { k: "var", ref: id, type: value.type, span: value.span }
  }
  const made = switchOver(ctx, node, read, subject, type, checkerContextualType(ctx, node))
  return isDiagnostic(made) ? made : [...held, ...made]
}

/** The function that a constant declared as `Match.type<T>().pipe(…)` is: its parameter, its result and its body. */
export interface MatcherFunction {
  readonly given: TsirFunction["params"][number]
  readonly result: TsirType
  readonly body: () => LoweredStatements
}

/** The function that `initializer`, the value of the constant `name` of a module, is; `undefined` when it is no `Match.type`. */
export function matcherFunction(ctx: LowerContext, initializer: Node, name: Node): MatcherFunction | Diagnostic | undefined {
  const node = skipParentheses(initializer)
  const matcher = matcherAt(ctx, node)
  if (matcher?.kind !== "type") return undefined
  const read = armsOf(ctx, node, matcher.steps)
  if ("code" in read) return read
  const declared = typeAt(ctx, name)
  if (!("type" in declared)) return refuseType(ctx, declared)
  const taken = typeAt(ctx, matcher.of)
  if (!("type" in taken)) return refuseType(ctx, taken)
  const type = certain(() => ctx.adapter.typeAt(matcher.of))
  const own = certain(() => ctx.adapter.typeAt(name))
  const signatures = own === undefined ? [] : certain(() => ctx.adapter.callSignatures(own))
  if (type === undefined || declared.type.k !== "fn" || declared.type.params.length !== 1 || signatures.length !== 1 || typeKey(declared.type.params[0]!) !== typeKey(taken.type)) {
    return refuse(ctx, name, "a constant that holds a `Match.type<T>()` is read where it is a function of one `T`")
  }
  const id: LocalId = "l:value"
  const at = { k: "var", ref: id, type: taken.type, span: spanIn(ctx, matcher.of) } as const
  return {
    given: { id, name: "value", type: taken.type },
    result: declared.type.result,
    body: () => switchOver(ctx, node, read, at, type, certain(() => ctx.adapter.signatureShape(signatures[0]!).returnType)),
  }
}

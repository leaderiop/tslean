import { isUnknownType, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, TypeFact } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { unionMembers } from "../../types/substitution.ts"
import { elementNameType, flagEvidence, refuseExpr } from "../context.ts"
import type { ElementOption, LowerContext } from "../context.ts"
import { arrayElementType, indexSignaturesOf } from "./checker-types.ts"
import { checkerContextualType, contextualType } from "./demanded-type.ts"
import { landsAbsent, landsUnread } from "./landing.ts"
import { typeAt, typeAtHandle } from "./lowered.ts"
import { constantOperand } from "./present.ts"
import { contextualTypeIsTheRead, isArgument, isAssertion, useOf } from "./syntax.ts"
import { typeofUnionDeclOf } from "./type-facts.ts"
import { same } from "../syntax-shape.ts"

/* Reads that may be absent where the checker does not say so (`noUncheckedIndexedAccess` off): what the use of the read takes. */

/** ADR-EL-006 clause (e) with `noUncheckedIndexedAccess` off (T-P6-27): the checker types `xs[i]` and `s[i]` as the
 * element, where JavaScript reads `undefined` out of range, so that type is not evidence. The read is lowered from the
 * model instead: option-typed exactly as with the flag on (EL-COMP-014: out of range is `none`) where its use takes the
 * absent value ({@link useTakesAbsent}), and refused `TSL-E246` where the use needs the element (no in-range obligation
 * exists yet: a later ADR-EL-001 construct). Two elements are refused whatever the use. A `null` element: no TSIR type is
 * `null | undefined` (`TSL-E103` with the flag on). A `T | null` element: a limit of this lowering, which builds only
 * `T | undefined`; the type of the read exists (an option with `none: "both"`, what the flag on gives), and an option
 * around the element's own would be another type. The type is kept as it is, and is evidence, when it admits `undefined` or
 * the element is declared to ({@link elementDeclaredAbsent}: `unknown`, `T | undefined`): what the flag adds is in it, so
 * the checker types and narrows the read alike with the flag on and off (T-P6-100, T-P6-217). It is kept too when the
 * receiver is a tuple (a fixed member is not read through an index signature), and when it is a deferred refusal (the
 * declaration is refused anyway). */
export function uncheckedIndexReadType(ctx: LowerContext, node: Node, arr: TsirExpr, type: TsirType, takesAbsent: () => boolean): TsirType | Diagnostic {
  if ("code" in type) return type
  const decls = declarations(ctx.types)
  const receiver = unaliased(arr.type.k === "option" ? arr.type.some : arr.type, decls)
  if (receiver.k === "tuple") return type
  if (admitsUndefined(ctx, type) || elementDeclaredAbsent(ctx, node, receiver)) return type
  const element = unaliased(type, decls)
  if (element.k !== "option" && element.k !== "null" && takesAbsent()) return { k: "option", some: type, none: "undef" }
  return refuseExpr(
    ctx,
    "TSL-E246",
    node,
    "an index read whose use needs the element, with `noUncheckedIndexedAccess` off: the checker types it as the element, but JavaScript reads `undefined` out of range",
  )
}

/** Is `undefined` a value of `type`: `unknown`, an option whose absent value is `undefined`, `undefined`, `void`? */
function admitsUndefined(ctx: LowerContext, type: TsirType): boolean {
  const resolved = unaliased(type, declarations(ctx.types))
  return isUnknownType(resolved) || resolved.k === "undef" || resolved.k === "void" || (resolved.k === "option" && resolved.none !== "null")
}

/** Does the element that `node` (`xs[i]`, `d[k]`, `d.k`) reads of `receiver`, a list or a plain object, have a DECLARED type that
 * admits `undefined`, whatever a test narrowed the read to (T-P6-217)? For a union (`string | (string | undefined)[]`) one of the
 * declared types is enough, since the read has the union of them. The evidence is the checker's type: the model's own list may
 * say more (a match array holds `string | undefined`, where the library declares `string`), so it only says when to ask. */
function elementDeclaredAbsent(ctx: LowerContext, node: Node, receiver: TsirType): boolean {
  const held = (typeofUnionDeclOf(ctx, receiver)?.members ?? [receiver]).map((holder) => (holder.k === "array" ? holder.elem : holder.k === "map" ? holder.value : holder))
  if (!held.some((element) => admitsUndefined(ctx, element))) return false
  if (node.kind !== SyntaxKind.ElementAccessExpression && node.kind !== SyntaxKind.PropertyAccessExpression) return false
  const declared = unionMembers(ctx.adapter, typeAtHandle(ctx, (node as unknown as { readonly expression: Node }).expression)).flatMap((holder) => {
    const item = arrayElementType(ctx, holder)
    return item === undefined ? indexSignaturesOf(ctx, holder).map((info) => info.value) : [item]
  })
  return declared.some((element) => unionMembers(ctx.adapter, element).some((part) => ABSENT_FACTS.some((fact) => ctx.adapter.typeFacts(part).has(fact))))
}

/** The checker's facts of a type that `undefined` is a value of. */
const ABSENT_FACTS: readonly TypeFact[] = ["unknown", "any", "undefined"]

/** The use of an index read takes the absent value `undefined` as JavaScript produces it, so the option-typed read means
 * what JavaScript does. The rule (T-P6-27, T-P6-88): JavaScript defines the use on `undefined` without the element, and
 * no checker type around the read is computed from the (weakened) element. So: the left operand of `??`; an operand of a
 * strict comparison `===`/`!==`; the operand of a non-null assertion `!` (recorded as an assumption, as with the flag on);
 * the operand of `typeof` (typed by the operator alone), except a `typeof` that is the scrutinee of a `switch` without a
 * `default` ({@link isScrutineeWithoutDefault}); a thrown value; an interpolation of a template literal typed `string`;
 * a test of truthiness ({@link isTested}, {@link negationTakesAbsent}); a place typed `unknown` ({@link landsUnread},
 * T-P6-217); or a position whose contextual type admits `undefined` (a returned value, an argument, an arrow body, the
 * operand of `as T`; an item of an enclosing literal or conditional where nothing narrows that place, {@link landsAbsent}), an argument whose parameter is declared `any`
 * included (`Number(value?: any)`). The initializer of a local takes it too: every use of the name is then judged by this
 * same rule (T-P6-90, `patterns.ts` `bindName`).
 * Not the value of an assignment to a variable declared `T | undefined`: the checker narrows the variable to the
 * value's (weakened) type there, so a later read of it would rest on that type. Parentheses are looked through. */
export function useTakesAbsent(ctx: LowerContext, node: Node): boolean {
  // `unknown` holds `undefined`.
  if (landsUnread(ctx, node)) return true
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind === SyntaxKind.NonNullExpression) return true
  // Any value is thrown, and the checker types nothing by it.
  if (parent?.kind === SyntaxKind.ThrowStatement) return true
  if (parent?.kind === SyntaxKind.TypeOfExpression) return !isScrutineeWithoutDefault(ctx, parent)
  // A template literal is typed `string`, or a literal type built from the element's (`as const`, a contextual literal
  // union: `x-${ks[i]}` is `"x-a" | "x-b"`), which is then the weakened type.
  if (parent?.kind === SyntaxKind.TemplateSpan) {
    const template = useOf(ctx, parent).parent
    return template !== undefined && mappedKind(typeAt(ctx, template)) === "str"
  }
  if (isTested(ctx, node)) return true
  if (parent?.kind === SyntaxKind.PrefixUnaryExpression) return negationTakesAbsent(ctx, parent)
  if (parent?.kind === SyntaxKind.BinaryExpression) {
    const view = parent as unknown as { operatorToken: { kind: SyntaxKind }; left: Node; right: Node }
    const operator = view.operatorToken.kind
    // `a ?? d` is typed as `a` alone, since the checker takes the element never to be absent: that is its type only when
    // `d` is an element too.
    if (operator === SyntaxKind.QuestionQuestionToken) return same(view.left, site) && assignableAt(ctx, view.right, node)
    // A strict comparison reads the absent element as JavaScript does: `undefined` equals only `undefined`, so an
    // out-of-range read compared with an element is unequal in both, and compared with `undefined` (or an option that
    // is `none`) equal in both. Where the checker gives the read one value (`"a"[]`, a `boolean` tested before), it takes
    // `v !== xs[i]` to say that `v` is not that value, which an absent element does not say: only a comparison with a
    // literal or `undefined`, which narrows nothing but the read, is taken then.
    if (operator === SyntaxKind.EqualsEqualsEqualsToken || operator === SyntaxKind.ExclamationEqualsEqualsToken) {
      return constantOperand(ctx, same(view.left, site) ? view.right : view.left) !== undefined || mappedKind(typeAt(ctx, node)) !== "lit"
    }
    // An assignment narrows a target declared as a union to the type of the value (the weakened element type): a later
    // read of the target would rest on it. One declared `unknown` is not narrowed, and was taken above.
    if (operator === SyntaxKind.EqualsToken) return false
  }
  // The initializer of a declaration: the name holds the absent value, and each of its uses is judged. A module constant
  // is read by other declarations, so it is not one.
  if (parent?.kind === SyntaxKind.VariableDeclaration) {
    return parent.parent?.parent?.parent?.kind !== SyntaxKind.SourceFile
  }
  // A contextual type is the read's type only where nothing around the read is typed from it: a returned value, an argument, an
  // arrow function's expression body, the operand of `as T`, which is a `T` whatever it holds. The checker types a literal or a
  // conditional around it from the weakened element (`[xs[i]]` is `number[]` even into `(number | undefined)[]`): an item is taken
  // where the place alone types what holds it.
  if (!contextualTypeIsTheRead(parent, site) && !isAssertion(parent)) return contextTakesAbsent(ctx, site) && landsAbsent(ctx, node)
  // A parameter declared `any` or `unknown` says that it takes `undefined`. A type parameter is not one: the checker
  // instantiates it with the weakened element.
  if ((isArgument(parent, site) || isAssertion(parent)) && contextTakesAnyValue(ctx, site)) return true
  return contextTakesAbsent(ctx, site)
}

/** The contextual type of `site` is `T | undefined`. */
function contextTakesAbsent(ctx: LowerContext, site: Node): boolean {
  const contextual = contextualType(ctx, site)
  if (contextual === undefined) return false
  const resolved = unaliased(contextual, declarations(ctx.types))
  return resolved.k === "option" && resolved.none === "undef"
}

/** The checker's type at `value` is assignable to its type at `target`. A query it cannot answer is no. */
function assignableAt(ctx: LowerContext, value: Node, target: Node): boolean {
  const source = certain(() => ctx.adapter.typeAt(value))
  const wanted = certain(() => ctx.adapter.typeAt(target))
  return source !== undefined && wanted !== undefined && certain(() => ctx.adapter.isAssignable(source, wanted)) === true
}

/** The type `T | undefined` of `value`, the read at `node` (an initializer, or a name of a binding pattern), when it may
 * be absent and the checker types it `T` (T-P6-90): an index read, or a read of a name that holds one. `undefined` for
 * any other value, whose checker type is evidence, and so for every value with `noUncheckedIndexedAccess` on. */
export function absentElementType(ctx: LowerContext, node: Node, value: TsirExpr): ElementOption | undefined {
  if (flagEvidence(ctx).indexReads || value.type.k !== "option" || !testsElementOption(ctx, value)) return undefined
  return value.k === "var" || mappedKind(typeAt(ctx, node)) !== "option" ? value.type : undefined
}

/** The refusal of a read of a name bound to an index read, where it needs the element and no test proves it present. */
export function refuseElementName(ctx: LowerContext, node: Node): Diagnostic {
  return refuseExpr(
    ctx,
    "TSL-E246",
    node,
    "a name bound to an index read, used where the element is needed and no enclosing or earlier test proves it present, with `noUncheckedIndexedAccess` off: the checker types it as the element, but JavaScript reads `undefined` out of range",
  )
}

/** `node` is directly the scrutinee of a `switch` with no `default` clause (T-P6-88). For `switch (typeof xs[i])` the checker
 * decides from the weakened element that the clauses are exhaustive: it takes the path that matches none, the one
 * `undefined` takes, as unreachable, and narrows by it every variable the clauses assign. A parenthesized `typeof` is not
 * the scrutinee the checker looks for, and a `default` clause leaves no such path. */
function isScrutineeWithoutDefault(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  if (parent?.kind !== SyntaxKind.SwitchStatement || !same(site, node)) return false
  const { clauses } = (parent as unknown as { caseBlock: { clauses: readonly Node[] } }).caseBlock
  return !clauses.some((clause) => clause.kind === SyntaxKind.DefaultClause)
}

/** The contextual type of `site` is `unknown` or `any`: it takes every value, `undefined` included. */
function contextTakesAnyValue(ctx: LowerContext, site: Node): boolean {
  const contextual = checkerContextualType(ctx, site)
  if (contextual === undefined) return false
  const facts = ctx.adapter.typeFacts(contextual)
  return facts.has("unknown") || facts.has("any")
}

/** The kind of the TSIR type a checker type maps to, or `undefined` when it does not map. */
function mappedKind(typed: ReturnType<typeof typeAt>): TsirType["k"] | undefined {
  return "type" in typed ? typed.type.k : undefined
}

/** Is only the truthiness of `node` read (ECMA-262 ToBoolean, defined on `undefined`), its value never an operand's or a
 * result's (T-P6-88)? The test of `if`, `while`, `do`, `for` and `?:`, and an operand of `!`, `&&` and `||` that is itself
 * tested. The value of `xs[i] || d` is not a test: the checker types it from the weakened element (`O`, never `O | D`). */
export function isTested(ctx: LowerContext, node: Node): boolean {
  const { site, parent } = useOf(ctx, node)
  switch (parent?.kind) {
    case SyntaxKind.IfStatement:
    case SyntaxKind.WhileStatement:
    case SyntaxKind.DoStatement:
      return same((parent as unknown as { expression: Node }).expression, site)
    case SyntaxKind.ForStatement:
    case SyntaxKind.ConditionalExpression: {
      const condition = (parent as unknown as { condition?: Node }).condition
      return condition !== undefined && same(condition, site)
    }
    case SyntaxKind.PrefixUnaryExpression:
      return (parent as unknown as { operator: SyntaxKind }).operator === SyntaxKind.ExclamationToken && isTested(ctx, parent)
    case SyntaxKind.BinaryExpression: {
      const operator = (parent as unknown as { operatorToken: { kind: SyntaxKind } }).operatorToken.kind
      return (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken) && isTested(ctx, parent)
    }
    default:
      return false
  }
}

/** Does the test `e` (through `!`, `&&` and `||`) read an element that may be absent (T-P6-88)? With
 * `noUncheckedIndexedAccess` off the checker types an enclosing `&&` / `||` from the weakened element (`xs[i] || c` of an
 * object element is typed as the element alone), so that type is no evidence, and {@link truthOf} replaces it. A name bound
 * to such a read is one too (T-P6-90). */
export function testsElementOption(ctx: LowerContext, e: TsirExpr): boolean {
  if (e.k === "not") return testsElementOption(ctx, e.arg)
  if (e.k === "logic" && e.op !== "nullish") return testsElementOption(ctx, e.l) || testsElementOption(ctx, e.r)
  if (e.k === "var") return e.type.k === "option" && elementNameType(ctx, e.ref) !== undefined
  // A read of a union of a string and an array of strings is a `cond` over the two member reads (T-P6-22).
  return e.type.k === "option" && (e.k === "index" || e.k === "field" || e.k === "cond")
}

/** ToBoolean of an operand of a tested `&&` / `||` (T-P6-88): JavaScript reads nothing else of it (ECMA-262 §13.13.1, the
 * test's own ToBoolean), so `a && b` tested is `!!a && !!b`, typed `boolean` with no part of the checker's type. */
export function truthOf(e: TsirExpr): TsirExpr {
  if (e.type.k === "bool") return e
  const bool: TsirType = { k: "bool" }
  return { k: "not", arg: { k: "not", arg: e, type: bool, span: e.span }, type: bool, span: e.span }
}

/** A `!e` that is not tested takes the absent value of `e` where it is a `boolean` (T-P6-88). For an element that is always
 * truthy (an object) the checker types `!xs[i]` as the literal `false`, a type computed from the weakened element: it is
 * taken only at a returned value or an argument declared `boolean`, where nothing else is typed from it. The result of any
 * other prefix operator (`-xs[i]`) is no boolean and lands at none. */
function negationTakesAbsent(ctx: LowerContext, negation: Node): boolean {
  if (mappedKind(typeAt(ctx, negation)) === "bool") return true
  const { site, parent } = useOf(ctx, negation)
  return contextualTypeIsTheRead(parent, site) && contextualType(ctx, site)?.k === "bool"
}

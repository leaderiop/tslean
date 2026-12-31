import { operatorForm } from "../../form-names.ts"
import { memberKindOf, typeTable, typeofTagOfMember } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { canonicalModelId, constantBySpelling } from "@ts-lean/tsir/builtins"
import { checkIdentityEquality } from "../../ownership/identity.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { flagEvidence, lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { isTested, testsElementOption, truthOf } from "./absentable.ts"
import { dateNumberHint } from "./date-operand.ts"
import { LOOSE_EQUALITY_REFUSAL, sameTypeLooseEquality, typeTestFromComparison } from "./eq.ts"
import { landedType, landsIf } from "./landing.ts"
import { libConstOf, libConstUndefined } from "./lib-const.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { VALUE_POSITION, qualifiedText } from "./syntax.ts"
import { refuseImplicitToString } from "./to-string.ts"
import { isNumType, isStrType, primitiveDeclaration } from "./type-facts.ts"
import { lowerInOfUnknown, lowerInOfUntagged, lowerInstanceofDate } from "./type-test.ts"

/* Binary and logical operators. */

/** `typeof x === "…"` and `x._tag === "…"` lower to typeTest nodes; numeric
 * comparisons become `num` relations; strict equality keeps operand types
 * only primitive-typed operands pass (R-Identity, TSL-E303). Loose equality
 * refuses. */
/** The model of `a ** b`: the catalogue's `Math.pow` row (`lib:es/Math#pow`). */
const MATH_POW = canonicalModelId({ owner: "Math", member: "pow", placement: "static" })

/** The binary operators whose operands are converted with ToPrimitive hint number (ECMA-262 §13.6-§13.10: `**`, `*`, `/`,
 * `%`, `-` by ApplyStringOrNumericBinaryOperator's ToNumeric, the relational operators by IsLessThan), by spelling for
 * the coercion's site name (T-P6-52). Binary `+` (hint default) and the equalities are not among them. */
const NUMBER_HINT_OPERATORS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.AsteriskAsteriskToken, "`**`"],
  [SyntaxKind.AsteriskToken, "`*`"],
  [SyntaxKind.SlashToken, "`/`"],
  [SyntaxKind.PercentToken, "`%`"],
  [SyntaxKind.MinusToken, "`-`"],
  [SyntaxKind.LessThanToken, "`<`"],
  [SyntaxKind.LessThanEqualsToken, "`<=`"],
  [SyntaxKind.GreaterThanToken, "`>`"],
  [SyntaxKind.GreaterThanEqualsToken, "`>=`"],
])

export function lowerBinary(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as {
    operatorToken: Node
    left: Node
    right: Node
  }
  const written = view.operatorToken.kind
  const left = view.left
  const right = view.right

  if (written === SyntaxKind.EqualsEqualsToken || written === SyntaxKind.ExclamationEqualsToken) {
    if (!sameTypeLooseEquality(ctx, left, right)) return lowerNilTest(ctx, node, left, right, written === SyntaxKind.ExclamationEqualsToken) ?? refuseExpr(ctx, "TSL-E200", node, LOOSE_EQUALITY_REFUSAL)
  }
  // T-P6-68: an admitted loose equality takes the strict path below (one code path, one emission).
  const operator =
    written === SyntaxKind.EqualsEqualsToken ? SyntaxKind.EqualsEqualsEqualsToken :
    written === SyntaxKind.ExclamationEqualsToken ? SyntaxKind.ExclamationEqualsEqualsToken : written
  if (operator === SyntaxKind.InKeyword) {
    return lowerInOfUnknown(ctx, node, left, right) ?? lowerInOfUntagged(ctx, node, left, right) ?? refuseExpr(ctx, "TSL-E201", node, "`in` operator")
  }
  if (operator === SyntaxKind.CommaToken) {
    return refuseExpr(ctx, "TSL-E204", node, "comma operator")
  }
  if (operator === SyntaxKind.InstanceOfKeyword) {
    const test = lowerInstanceofDate(ctx, node, left, right)
    if (test !== undefined) return test
  }

  const lowerL = lowerExpr(ctx, left)
  if (isDiagnostic(lowerL)) return lowerL
  const lowerR = lowerExpr(ctx, right)
  if (isDiagnostic(lowerR)) return lowerR
  const type = deferredType(typeAt(ctx, node))
  // T-P6-52: a `Date` operand of a number-hint operator is its time value; every other operator sees the `Date` itself.
  const numberHint = NUMBER_HINT_OPERATORS.get(operator)
  const l = numberHint === undefined ? lowerL : dateNumberHint(ctx, lowerL, left, numberHint)
  if (isDiagnostic(l)) return l
  const r = numberHint === undefined ? lowerR : dateNumberHint(ctx, lowerR, right, numberHint)
  if (isDiagnostic(r)) return r

  if (operator === SyntaxKind.PlusToken) {
    if (isNumType(l.type) && isNumType(r.type)) {
      return { k: "num", op: "add", args: [l, r], type, span: ctxSpan(ctx, node) }
    }
    if (isStrType(l.type) || isStrType(r.type)) {
      const refusal = refuseImplicitToString(ctx, l, left) ?? refuseImplicitToString(ctx, r, right)
      if (refusal !== undefined) return refusal
      return { k: "strConcat", parts: [l, r], type, span: ctxSpan(ctx, node) }
    }
    return refuseExpr(ctx, "TSL-E212", node, `\`+\` with ${arithmeticOperand(ctx, l.type, r.type)}: the model adds two numbers, or joins text when one side is a \`string\``)
  }
  if (operator === SyntaxKind.AsteriskAsteriskToken) {
    // `a ** b` on numbers is `Math.pow(a, b)` (ECMA-262 §13.6.1 and §21.3.2.26 both apply Number::exponentiate to the
    // operands in the same order), so it is the `Math.pow` libCall: one TSIR spelling, one `JsNum.pow` (T-P0-62; it
    // lowered to `floorDiv` until T-P0-52, then was refused TSL-E214). BigInt exponentiation is not modelled.
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, `\`**\` with ${arithmeticOperand(ctx, l.type, r.type)}: the model has arithmetic on numbers only`)
    }
    return lowerOpaqueCall(ctx, { synthesized: "**" }, { libCall: { model: MATH_POW, form: "Math.pow", receiver: null, args: [l, r], type } }, node, "`**`")
  }
  if (operator === SyntaxKind.MinusToken || operator === SyntaxKind.AsteriskToken ||
      operator === SyntaxKind.SlashToken || operator === SyntaxKind.PercentToken) {
    if (!isNumType(l.type) || !isNumType(r.type)) {
      return refuseExpr(ctx, "TSL-E212", node, `${NUMBER_HINT_OPERATORS.get(operator)} with ${arithmeticOperand(ctx, l.type, r.type)}: the model has arithmetic on numbers only`)
    }
    const op =
      operator === SyntaxKind.MinusToken ? "sub" :
      operator === SyntaxKind.AsteriskToken ? "mul" :
      operator === SyntaxKind.SlashToken ? "div" : "mod"
    return { k: "num", op, args: [l, r], type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.LessThanToken || operator === SyntaxKind.LessThanEqualsToken ||
      operator === SyntaxKind.GreaterThanToken || operator === SyntaxKind.GreaterThanEqualsToken) {
    const op =
      operator === SyntaxKind.LessThanToken ? "lt" :
      operator === SyntaxKind.LessThanEqualsToken ? "le" :
      operator === SyntaxKind.GreaterThanToken ? "gt" : "ge"
    if (isNumType(l.type) && isNumType(r.type)) return { k: "num", op, args: [l, r], type, span: ctxSpan(ctx, node) }
    // T-P6-20: two strings compare by UTF-16 code units, and a string, a number or a union of string and number members
    // by ECMA-262 IsLessThan (`rel`, `tsir/0.13`); any other operand keeps TSL-E212.
    const refusal = relOperandRefusal(ctx, l.type) ?? relOperandRefusal(ctx, r.type)
    if (refusal !== undefined) return refuseExpr(ctx, "TSL-E212", node, `${NUMBER_HINT_OPERATORS.get(operator)} with ${refusal}: the model compares numbers and strings only`)
    return { k: "rel", op, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.EqualsEqualsEqualsToken || operator === SyntaxKind.ExclamationEqualsEqualsToken) {
    const negate = operator === SyntaxKind.ExclamationEqualsEqualsToken
    const typeTest = typeTestFromComparison(l, r, negate)
    if (typeTest !== undefined) return typeTest
    if (isNumType(l.type) && isNumType(r.type)) {
      return { k: "num", op: negate ? "ne" : "eq", args: [l, r], type, span: ctxSpan(ctx, node) }
    }
    const identity = checkIdentityEquality(l.type, r.type, { isEnumDecl: (decl) => primitiveDeclaration(ctx, decl) })
    if (!identity.ok) return refuseExpr(ctx, "TSL-E303", node, identity.reason)
    return { k: "eq", strict: true, negate, l, r, type, span: ctxSpan(ctx, node) }
  }
  if (operator === SyntaxKind.AmpersandAmpersandToken || operator === SyntaxKind.BarBarToken ||
      operator === SyntaxKind.QuestionQuestionToken) {
    const op =
      operator === SyntaxKind.AmpersandAmpersandToken ? "and" :
      operator === SyntaxKind.BarBarToken ? "or" : "nullish"
    if (op !== "nullish" && !flagEvidence(ctx).indexReads && (testsElementOption(ctx, l) || testsElementOption(ctx, r)) && isTested(ctx, node)) {
      return { k: "logic", op, l: truthOf(l), r: truthOf(r), type: { k: "bool" }, span: ctxSpan(ctx, node) }
    }
    // `o && { n, kids: [] }`: the checker's type of the whole holds its own type of the literal, which is lowered at the type of the
    // place (T-P6-334).
    const landed = landedType(ctx, node, [l, r])
    return landsIf(landed !== undefined, { k: "logic", op, l, r, type: landed ?? type, span: ctxSpan(ctx, node) })
  }
  if (operator === SyntaxKind.AsteriskAsteriskEqualsToken) {
    return refuseExpr(ctx, "TSL-E215", node, "`**=` is not lowered: write the assignment `x = x ** e`")
  }
  if (operator === SyntaxKind.EqualsToken || operator === SyntaxKind.PlusEqualsToken ||
      operator === SyntaxKind.MinusEqualsToken || operator === SyntaxKind.AsteriskEqualsToken ||
      operator === SyntaxKind.SlashEqualsToken || operator === SyntaxKind.PercentEqualsToken ||
      operator === SyntaxKind.AmpersandAmpersandEqualsToken || operator === SyntaxKind.BarBarEqualsToken ||
      operator === SyntaxKind.QuestionQuestionEqualsToken) {
    return refuseExpr(ctx, "TSL-E215", node, "an assignment whose target is not a local or a field or element path rooted at one, or whose value is used here: " + VALUE_POSITION)
  }
  return refuseExpr(ctx, "TSL-E214", node, operatorForm(operator, ctx.sf.text.slice(view.operatorToken.getStart(ctx.sf), view.operatorToken.end)))
}

/** The library constant that the word `undefined` reads. */
const UNDEFINED = constantBySpelling("undefined")!.id

/** `x == null`, `x == undefined` and their negations (T-P6-766): `null` and `undefined` equal each other and nothing else (ECMA-262 §7.2.14 steps
 * 1 to 3; the one other value, `document.all`, is of a browser). So with one nil in the type of `x` it is the strict comparison with that nil.
 * With both it is the two strict ones, and `x` is read twice: only a local or a field path of one can be. `undefined` for any other `x`. */
function lowerNilTest(ctx: LowerContext, node: Node, left: Node, right: Node, negate: boolean): Lowered | undefined {
  if (![left, right].some((side) => side.kind === SyntaxKind.NullKeyword || libConstOf(ctx, qualifiedText(side) ?? "", side) === UNDEFINED)) return undefined
  const l = lowerExpr(ctx, left)
  if (isDiagnostic(l)) return l
  const r = lowerExpr(ctx, right)
  if (isDiagnostic(r)) return r
  const x = isNil(r) ? l : isNil(l) ? r : undefined
  if (x === undefined || x.type.k !== "option") return undefined
  const span = ctxSpan(ctx, node)
  const type: TsirType = { k: "bool" }
  const is = (nil: TsirExpr): TsirExpr => ({ k: "eq", strict: true, negate, l: x, r: nil, type, span })
  const isNull = is({ k: "lit", value: null, type: { k: "null" }, span })
  const isUndefined = is(libConstUndefined(span))
  if (x.type.none !== "both") return x.type.none === "null" ? isNull : isUndefined
  return readTwice(x) ? { k: "logic", op: negate ? "and" : "or", l: isNull, r: isUndefined, type, span } : undefined
}

/** Is a value the word `null` or the word `undefined`? */
const isNil = (x: TsirExpr): boolean => (x.k === "lit" && x.value === null) || (x.k === "libConst" && x.type.k === "undef")

/** May a value be read twice, with one answer and no effect? */
const readTwice = (x: TsirExpr): boolean => x.k === "var" || (x.k === "field" && readTwice(x.obj))

/** Why the model does not compare an operand of `<`, `<=`, `>`, `>=` whose other operand is not also a number (T-P6-20),
 * or `undefined` when it does: a string (`string`, a string literal, a string enum), a number, or a union of primitive
 * members that are all strings or numbers (T-P6-08), through aliases. ECMA-262 IsLessThan (§7.2.13) on two strings
 * compares their code units and otherwise converts both with ToNumeric; on a boolean, a bigint, `undefined`, `null` or an
 * object (ToPrimitive calls its `valueOf`) it is not modelled. */
/** The operand that keeps an arithmetic operator from two numbers. */
function arithmeticOperand(ctx: LowerContext, left: TsirType, right: TsirType): string {
  const types = typeTable(declarations(ctx.types))
  for (const type of [left, right]) {
    if (isNumType(type) || "code" in type) continue
    const resolved = types.resolve(type)
    const tag = resolved.k === "type" ? typeofTagOfMember(resolved.ty, (id) => types.decl(id)?.k === "enum") : undefined
    return tag === undefined ? "an operand that is not always a `number`" : `a \`${tag}\` operand`
  }
  return "an operand whose type does not map"
}

function relOperandRefusal(ctx: LowerContext, type: TsirType): string | undefined {
  if ("code" in type) return "an operand whose type does not map"
  const types = typeTable(declarations(ctx.types))
  const resolved = types.resolve(type)
  if (resolved.k === "unresolved") return "an operand whose type does not resolve"
  const isEnum = (id: string): boolean => types.decl(id)?.k === "enum"
  if (resolved.k === "decl") {
    if (resolved.decl.k === "enum") return undefined
    if (resolved.decl.k !== "typeofUnion") return `a value of the ${resolved.decl.k} \`${resolved.decl.name}\``
    const other = resolved.decl.members.map((m) => memberKindOf(m, (id) => types.decl(id)?.k)).find((kind) => kind !== "string" && kind !== "number")
    return other === undefined ? undefined : `a union with a \`${other}\` member (only string and number members are compared)`
  }
  const tag = typeofTagOfMember(resolved.ty, isEnum)
  if (tag === "string" || tag === "number") return undefined
  if (tag !== undefined) return `a \`${tag}\` operand`
  return resolved.ty.k === "option" ? "an optional operand (`undefined` or `null` is not compared)" : `a \`${resolved.ty.k}\` operand`
}

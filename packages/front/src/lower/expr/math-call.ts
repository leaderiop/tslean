import type { Diagnostic, TsirExpr } from "@ts-lean/tsir"
import { builtinRefOfOrigin, builtinRow, canonicalModelId, selectForm } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, FormId } from "@ts-lean/tsir/builtins"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { freshAssumption, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { constantKeyValue, literalUnionMembers } from "./constant-value.ts"
import { callShapeFacts, formCallOf } from "./lib-call.ts"
import { libConstUndefined } from "./lib-const.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, isDiagnostic, refuseType, typeAt, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { esGlobalName } from "./origins.ts"
import { refuseForeignOverload } from "./member-sources.ts"
import { isTotalPure } from "./total-pure.ts"

/* `Math[k](…)` with a key of a union of literals (T-P6-58). */

/** The subject of a computed `Math` member call's `TSL-E213` details (T-P6-58). */
const MATH_KEYED_CALL = "a computed `Math` member call"

/** A call `Math[k](a…)` (T-P6-58; tempo's `diffRound`: `Math[method](value)` with `method: "trunc" | "round" | "floor" |
 * "ceil"`), where `Math` is the library's own global by symbol (a local or imported `Math` is an ordinary value,
 * ADR-EL-005) and `k`'s checker type is a union of string literals each of which names a `Math` function whose catalogue
 * row has a form that admits the call: it lowers to a match on `k` whose arms are those rows' calls
 * (`k === m₁ ? Math.m₁(a…) : … k === mₙ ? Math.mₙ(a…) : (undefined as T)`), the members in code-unit order, every
 * arm guarded and the fallback a recorded TSL-S4 assumption that fails the model, as for a literal-union-keyed read
 * (T-P6-23): the key's type is trusted, not checked, and in JS a key outside it calls another function or throws. The
 * rows are chosen by the member's resolved origin `es/Math#m`, never by the callee's spelling; the arguments are
 * lowered once and evaluated in the arm that runs, after the key, as in JS.
 *
 * `undefined` when the callee is not an element access on the global `Math` (the caller lowers it as before). A located
 * `TSL-E213` (the code such a call had before this lowering) when it is one but is not admitted: an optional chain, a
 * key the program's constants fix, a key type that is not a union of string literals (a `string`), a member without a
 * modelled row or whose forms do not admit the call, or a key expression that is not a plain read. */
export function lowerMathKeyedCall(ctx: LowerContext, node: Node, callee: Node, args: readonly TsirExpr[]): Lowered | undefined {
  if (callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
  const access = callee as unknown as { readonly expression: Node; readonly argumentExpression: Node; readonly questionDotToken?: unknown }
  if (esGlobalName(ctx, access.expression) !== "Math") return undefined
  const keyNode = access.argumentExpression
  const refuse = (why: string): Diagnostic => refuseExpr(ctx, "TSL-E213", callee, `${MATH_KEYED_CALL}: ${why}`)
  if (access.questionDotToken !== undefined || (node as unknown as { readonly questionDotToken?: unknown }).questionDotToken !== undefined) {
    return refuse("an optional chain (`Math?.[k]`, `Math[k]?.()`) is not modelled")
  }
  if (typeof constantKeyValue(ctx, keyNode, 0) !== "object") return refuse("a key the program's constants fix is not modelled: call the member by name (`Math.trunc(x)`)")
  const members = literalUnionMembers(ctx, keyNode)
  if (typeof members === "string") return refuse(`its key type is not a union of string literals naming modelled \`Math\` functions: ${members}`)
  // Each member names a `Math` property by its resolved origin `es/Math#m` (checked before the call's type, which the
  // checker makes `any` for a key outside `Math`'s own).
  const refs: { readonly member: string; readonly ref: BuiltinRef }[] = []
  for (const member of members) {
    if (typeof member !== "string") return refuse(`its key type admits ${member}, which names no \`Math\` function`)
    const ref = builtinRefOfOrigin({ k: "lib", name: `es/Math#${member}` })
    if (ref === undefined) return refuse(`its key type admits ${JSON.stringify(member)}, which names no \`Math\` function`)
    refs.push({ member, ref })
  }
  // T-P6-544: a signature that the program or a package adds to one of them types the call.
  const math = certain(() => ctx.adapter.typeAt(access.expression))
  const called = refs.map(({ member }) => (math === undefined ? undefined : certain(() => ctx.adapter.propertyNamed(math, member))))
  const foreign = refuseForeignOverload(ctx, node, called, "Math[…]")
  if (foreign !== undefined) return foreign
  const typed = typeAt(ctx, node)
  if ("refusal" in typed) return refuseType(ctx, typed)
  const type = typed.type
  const arms: { readonly member: string; readonly model: ReturnType<typeof canonicalModelId>; readonly form: FormId }[] = []
  for (const { member, ref } of refs) {
    const row = builtinRow(ref)
    const selected = selectForm(row, formCallOf(ctx, node, ref, null, args, type), typeResolverOf(ctx), callShapeFacts(ctx, node, row))
    if (selected.k !== "form") return refuse(`its key type admits ${JSON.stringify(member)}, and no modelled row admits the call \`Math.${member}\`: ${selected.reason}`)
    arms.push({ member, model: canonicalModelId(ref), form: selected.form.id })
  }
  const key = lowerExpr(ctx, keyNode)
  if (isDiagnostic(key)) return key
  if (!isTotalPure(key)) return refuse("a key expression that is not a plain read (the match tests it once per arm)")
  const span = ctxSpan(ctx, node)
  // The arms in code-unit order of their members: the checker's union order is its type ids'.
  arms.sort((a, b) => (a.member < b.member ? -1 : a.member > b.member ? 1 : 0))
  const assumption = freshAssumption(ctx, node, "cast", `${MATH_KEYED_CALL}: the key is assumed one of its literal-union members (its type is not checked at runtime), recorded for TSL-S4`)
  const absent: TsirExpr = { ...libConstUndefined(span), type: { k: "option", some: type, none: "undef" } }
  let out: TsirExpr = { k: "assumeCast", arg: absent, to: type, assumption, type, span }
  for (const { member, model, form } of [...arms].reverse()) {
    const call = lowerOpaqueCall(ctx, { call: node }, { libCall: { model, form, receiver: null, args: [...args], type } }, node, `Math.${member}`)
    if (isDiagnostic(call)) return call
    const lit: TsirExpr = { k: "lit", value: member, type: { k: "lit", value: member }, span }
    out = { k: "cond", test: { k: "eq", strict: true, negate: false, l: key, r: lit, type: { k: "bool" }, span }, then: call, else: out, type, span }
  }
  return out
}

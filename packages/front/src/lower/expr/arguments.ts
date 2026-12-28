import { baseTypeOf, unaliased } from "@ts-lean/tsir"
import type { ArrayItem, Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { canonicalModelId } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { awaitedCallType } from "../../adapters/async.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node, SymbolRef } from "../../tsapi.ts"
import { declarations, mapType, restListOf } from "../../types.ts"
import { refuseExpr, refuseTupleRestCall } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { libConstUndefined } from "./lib-const.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt } from "./lowered.ts"
import { refuseAddedIterator } from "./member-sources.ts"

/* What a call is given: its callee, its lowered arguments, and the list a rest parameter takes. */

/** The type of a call of a user function (a declaration, an instance or a local): the call's own, deferred, except
 * that the operand of an `await` is typed by the awaited type and a promise that is not awaited is refused (the async
 * adapter, T-P5-05, TSL-E406). */
export function userCallType(ctx: LowerContext, node: Node): { readonly type: TsirType } | { readonly refusal: Diagnostic } {
  const typed = typeAt(ctx, node)
  const awaited = awaitedCallType(ctx, node, "type" in typed)
  if (awaited === undefined) return { type: deferredType(typed) }
  return "code" in awaited ? { refusal: awaited } : { type: awaited }
}

/** The REST parameter of the signature a call resolves to: how many parameters come before it, and its symbol. `undefined`
 * for a call whose signature has none (or none the checker resolved). */
interface RestCall {
  readonly fixed: number
  readonly symbol: SymbolRef
}

export function restCallOf(ctx: LowerContext, node: Node): RestCall | undefined {
  const signature = certain(() => ctx.adapter.resolvedSignature(node))
  if (signature === undefined) return undefined
  const shape = ctx.adapter.signatureShape(signature)
  if (certain(() => shape.rest) !== true) return undefined
  const parameters = certain(() => shape.parameters)
  const symbol = parameters[parameters.length - 1]
  return symbol === undefined ? undefined : { fixed: parameters.length - 1, symbol }
}

/** What a spread packs into a rest list: the values a list literal takes from it (`[...xs]`). A tuple is no list. */
const GIVES_A_LIST: ReadonlySet<TsirType["k"]> = new Set(["array", "set", "map", "str"])

/** The arguments of a call of a rest signature, packed (`tsir/0.6`, T-CHK-25): the arguments at the fixed parameters one
 * for one (an omitted OPTIONAL one is the `undefined` constant, so the list keeps its position), then ONE `array` for the rest
 * parameter whose items are the trailing arguments in order and whose spread items are the `...ys` arguments (`sum(1, 2, 3)`
 * is `[1, 2, 3]`, `sum()` is `[]`, `sum(...ys)` is `[...ys]`, `sum(1, ...ys)` is `[1, ...ys]`). The list type is the rest
 * parameter's own (the instantiated one for a generic callee). A spread at a fixed parameter, and a spread of a tuple or of a value
 * that may be nothing, are refused, as is a tuple rest (its members are separate arguments). */
export function lowerRestArguments(ctx: LowerContext, node: Node, argumentNodes: readonly Node[], rest: RestCall, calleeText: string): TsirExpr[] | Diagnostic {
  const declared = certain(() => ctx.adapter.typeOfSymbol(rest.symbol))
  if (declared === undefined) return refuseExpr(ctx, "TSL-E214", node, `call of ${calleeText}: the rest parameter has no checker type`)
  const mapped = mapType(ctx.types, declared, node, 0)
  if ("code" in mapped) return mapped
  const list = restListOf(ctx.types, mapped)
  if (list.k === "tuple") return refuseTupleRestCall(ctx, (node as unknown as { expression: Node }).expression, calleeText)
  if (list.k === "other") return refuseExpr(ctx, "TSL-E230", node, `call of ${calleeText}, whose rest parameter is neither an array nor a tuple`)
  const out: TsirExpr[] = []
  for (const [index, arg] of argumentNodes.slice(0, rest.fixed).entries()) {
    if (arg.kind === SyntaxKind.SpreadElement) return refuseExpr(ctx, "TSL-E214", arg, `a spread argument at parameter ${index + 1} of ${calleeText}: only the rest parameter takes a spread`)
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    out.push(lowered)
  }
  // An omitted optional parameter before the rest list: the list must keep its own position.
  for (let index = argumentNodes.length; index < rest.fixed; index++) out.push(libConstUndefined(ctxSpan(ctx, node)))
  const items: ArrayItem[] = []
  const decls = declarations(ctx.types)
  for (const arg of argumentNodes.slice(rest.fixed)) {
    if (arg.kind === SyntaxKind.SpreadElement) {
      const expression = (arg as unknown as { expression: Node }).expression
      const lowered = lowerExpr(ctx, expression)
      if (isDiagnostic(lowered)) return lowered
      if (!GIVES_A_LIST.has(baseTypeOf(lowered.type, decls).k)) return refuseExpr(ctx, "TSL-E214", arg, `a spread argument of ${calleeText} that is not an array, a Set, a Map or a string: nothing else is packed into the rest parameter`)
      const added = refuseAddedIterator(ctx, expression)
      if (added !== undefined) return added
      items.push({ k: "spread", value: lowered })
      continue
    }
    const lowered = lowerExpr(ctx, arg)
    if (isDiagnostic(lowered)) return lowered
    items.push({ k: "item", value: lowered })
  }
  out.push({ k: "array", items, type: list.type, span: ctxSpan(ctx, node) })
  return out
}

/** The global `NaN`: the catalogue's constant (`lib:es/NaN#value`). */
const GLOBAL_NAN = canonicalModelId({ owner: "NaN", member: "value", placement: "value" })

/** The argument of `Number(v)` with its absent value converted (T-P6-88): ToNumber(`undefined`) is NaN (ECMA-262 §7.1.4), so
 * a number that may be `undefined` is `v ?? NaN`, and a string that may be is `v ?? "NaN"` (StringToNumber, §7.1.4.1.1),
 * exactly the reads a program writes by hand. Any other argument is returned as it is: `Number(null)` is 0, and a boolean
 * that may be `undefined` has no absent value of its own kind (the form refuses both, `TSL-E214`). */
export function numberArgument(ctx: LowerContext, value: TsirExpr): TsirExpr {
  if ("code" in value.type) return value
  const decls = declarations(ctx.types)
  const option = unaliased(value.type, decls)
  if (option.k !== "option" || option.none !== "undef") return value
  const some = unaliased(option.some, decls)
  if (some.k !== "num" && some.k !== "str") return value
  const absent: TsirExpr =
    some.k === "num"
      ? { k: "libConst", model: GLOBAL_NAN, type: { k: "num" }, span: value.span }
      : { k: "lit", value: "NaN", type: { k: "lit", value: "NaN" }, span: value.span }
  return { k: "logic", op: "nullish", l: value, r: absent, type: some, span: value.span }
}

/** A call after its arguments are lowered: what the lowering of the callee reads. */
export interface CallSite {
  readonly node: Node
  readonly callee: Node
  readonly argumentNodes: readonly Node[]
  readonly isNew: boolean
  /** The text of a callee that is a name, else `""`. */
  readonly calleeText: string
  /** The catalogue's reference to the member of the library the callee is. */
  readonly ref: BuiltinRef | undefined
  readonly args: readonly TsirExpr[]
  /** The callee's name in a refusal of an argument. */
  readonly calleeName: string
}

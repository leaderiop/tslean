import { typeTable } from "@ts-lean/tsir"
import type { TsirExpr } from "@ts-lean/tsir"
import { declResolver, externalOperands } from "@ts-lean/tsir/builtins"
import { takenReadOf } from "../builders.ts"
import { isEffectScope } from "../effect-types.ts"
import { arg, bindMonadic, declsOf, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { checkedOperands } from "../external-operands.ts"
import { externalSignature } from "../externals.ts"
import { ident } from "../leandoc.ts"
import { fixedDetails, libraryArgTypes } from "../library-args.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { overweightArguments } from "../literal-size.ts"
import { isUnitType } from "../types.ts"
import { emitArgs, refuseDroppedLocalWrite } from "./arguments.ts"
import { chainPayload, initialiserOf, receiverTuple } from "./declared-types.ts"
import { chainOption, emitOptionalChainCall, refuseChainOfBothNils } from "./optional-chain.ts"
import { emitRebinding, emitTakenRead } from "./rebinding.ts"

/** The call of an external function. */
export function emitExtCall(expr: Extract<TsirExpr, { readonly k: "extCall" }>, ctx: DeclarationScope): Emission {
  const rebinding = ctx.rebindings.get(expr)
  if (rebinding !== undefined) return emitRebinding(expr, rebinding, ctx)
  const taken = takenReadOf(expr)
  if (taken !== undefined) return emitTakenRead(expr, taken.rebinding, ctx)
  // The update of a local that the function owns is no call: it throws nothing (T-P6-343).
  if (isEffectScope(ctx)) return refuse("TSL-E500", `the external call \`${expr.ext}\` inside an Effect computation has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)`)
  refuseDroppedLocalWrite(expr, ctx)
  // The receiver of a member call is the external's first argument and is
  // evaluated first (JS order): `xs.find(f)` is `ext_…find_<hash> xs f`.
  const types = declResolver(declsOf(ctx))
  const chain = expr.receiver === undefined ? undefined : chainPayload(expr.receiver.type, types)
  const receiverType = chain ?? expr.receiver?.type
  if (receiverType !== undefined && receiverTuple(receiverType, ctx) !== undefined) {
    return refuse("TSL-E500", `the external call \`${expr.ext}\` on a tuple receiver has no emission (a tuple is a product, not a list)`)
  }
  const receiver = expr.receiver === undefined ? null : ctx.emit.expr(expr.receiver, ctx)
  // `externalSignature` takes the chain's payload as the receiver (`externals.ts`): the external is called only
  // when the chain is present, so it is declared on the value, with the chain's own type as its result.
  // The calling types are read with the program's declaration table, as `externalUses` reads them (T-FLOW-31).
  const table = typeTable(declsOf(ctx))
  const operands = externalOperands(expr, table, (use) => initialiserOf(String(use.ref), ctx))
  const sig = externalSignature(expr.ext, libraryArgTypes(expr, table), expr.type, expr.receiver?.type, fixedDetails(operands), declsOf(ctx))
  const tooMany = overweightArguments(expr.args)
  if (tooMany !== null) return refuse("TSL-E500", `the library call \`${expr.ext}\` has arguments too large for Lean to compile: ${tooMany}`)
  const { bindings, argDocs } = emitArgs(expr.args, ctx, expr)
  const external = `${ctx.lean.external}.${sig.name}`
  const run = (applied: string): string => (sig.openResult === true ? `(${applied} : TsLean.JsResult _ ${tyOf(expr.type, ctx)})` : applied)
  if (chain !== undefined) {
    // The external's Lean result is the type TSIR records for the chain (`T | undefined`, or `undefined`): it is
    // the whole chain's value once the receiver is present, so it is not wrapped again.
    const resultType = types.resolve(expr.type)
    if (resultType.k !== "option" && !isUnitType(resultType)) {
      return refuse("TSL-E500", `the external call \`${expr.ext}\` on an optional-chain receiver has a \`${resultType.k}\` result: the chain's value is \`T | undefined\``)
    }
    refuseChainOfBothNils(resultType, `the external call \`${expr.ext}\``)
    const payload = ctx.names.fresh("v")
    const checked = checkedOperands(expr, operands, { receiver: payload, args: argDocs.map(arg) }, ctx)
    return emitOptionalChainCall(chainOption(receiver!, expr.receiver!.type, types), [...bindings, ...checked.bindings], { fn: external, monadic: true, args: [checked.receiver!, ...checked.args], run }, payload, resultType.k === "option" ? "flatten" : "unit", ctx)
  }
  const checked = checkedOperands(expr, operands, { receiver: receiver === null ? null : arg(receiver.doc), args: argDocs.map(arg) }, ctx)
  const applied = [external, ...(checked.receiver === null ? [] : [checked.receiver]), ...checked.args].join(" ")
  const bound = bindMonadic(sig.name.replace(/_[0-9a-f]{8}$/, "").replace(/^ext_/, ""), run(applied), ctx)
  return { bindings: [...(receiver?.bindings ?? []), ...bindings, ...checked.bindings, bound.binding], doc: ident(bound.name) }
}

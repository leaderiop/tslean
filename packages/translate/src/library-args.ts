import type { FixedDetails } from "./externals.ts"
import type { TsirExpr, TsirType, TypeTable } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, builtinCallOf, functionOperand } from "@ts-lean/tsir/builtins"
import type { externalOperands } from "@ts-lean/tsir/builtins"

/** Does the library call `call` store its argument at `index` (`push`, `Map.set`), so that a function there is one of the type of its place from then
 * on? One that the call itself runs keeps its own arity (T-P6-698). */
export function storesArgument(call: Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>, index: number): boolean {
  return builtinCallOf(call)?.row.facts.valueArgs.some((flow) => (flow.rest ? index >= flow.arg : index === flow.arg)) === true
}

/** The types a library call's arguments have AFTER the conversion of their flow sites (T-FLOW-06).
 *
 * An argument at a typed `parameter` site lands at the catalogue's calling type (`BUILTIN_FLOW_FACTS`), so the Lean
 * term the emitter applies to the callee is of that type, not of the argument's own. A signature-keyed external
 * (`externals.ts`) is declared FROM the call site, so its parameter types must be those of the emitted terms: the
 * emitter (`emitExpr`, `extCall`) and the `External.lean` generator (`collectExternalSignatures`, through the program
 * index) both read them here, so the name a module calls is still, by construction, the name `External.lean`
 * declares.
 *
 * A callback is not adapted to the calling type's arity (it keeps its own: `convert.ts`, `etaFunction` without `calling`),
 * so its converted type has the value's own parameter count; a function that the call stores is ({@link storesArgument}). An argument at no
 * typed site keeps its own type.
 *
 * `types` is the program's declaration table, the one the flow enumeration reads (`programFlowContext`), so the calling
 * type here is the one the emitter converts the argument to (D-02 Decisions 4 and 6, T-FLOW-31): a `flatMap` callback
 * whose own result is a declared reference (`(r) => ({ ... })` typed at `Rule`, or an alias) is classified by
 * `flattenedResult` through it and lands at the call's result element, not at its own result. */
export function libraryArgTypes(call: Extract<TsirExpr, { readonly k: "extCall" }>, types: TypeTable): readonly TsirType[] {
  const targets = BUILTIN_FLOW_FACTS.parameterTypes(call, types)
  return call.args.map((arg, i) => {
    const target = targets?.[i]
    if (target === undefined) return arg.type
    if (storesArgument(call, i)) return target
    // A REST callback is adapted to the calling type's full arity (`etaRestFunction`: it takes one list, the library's
    // arguments are packed into it), not to the value's own parameter count (one: the list).
    const [calling, value] = [target, arg.type].map((type) => functionOperand(type, { resolve: (id) => types.decl(id) }))
    if (calling === undefined || value === undefined || value.fn.rest === true) return target
    const fn: TsirType = { ...calling.fn, params: calling.fn.params.slice(0, value.fn.params.length) }
    return calling.none === undefined ? fn : { k: "option", some: fn, none: calling.none }
  })
}

/** The details the call and its types fix, or `undefined` when they fix none. */
export function fixedDetails(operands: ReturnType<typeof externalOperands>): FixedDetails | undefined {
  const of = (operand: ReturnType<typeof externalOperands>["args"][number] | undefined): string | undefined => (operand !== undefined && "check" in operand && operand.fixed ? operand.fixed : undefined)
  const [receiver, args, result] = [of(operands.receiver), operands.args.map(of), of(operands.result)]
  return [receiver, ...args, result].every((text) => text === undefined) ? undefined : { receiver, args, result }
}

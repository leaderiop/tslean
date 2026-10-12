import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"

/** The types a library call's arguments have AFTER the conversion of their flow sites (T-FLOW-06).
 *
 * An argument at a typed `parameter` site lands at the catalogue's calling type (`BUILTIN_FLOW_FACTS`), so the Lean
 * term the emitter applies to the callee is of that type, not of the argument's own. A signature-keyed external
 * (`externals.ts`) is declared FROM the call site, so its parameter types must be those of the emitted terms: the
 * emitter (`emitExpr`, `extCall`) and the `External.lean` generator (`collectExternalSignatures`, through the program
 * index) both read them here, so the name a module calls is still, by construction, the name `External.lean`
 * declares.
 *
 * A function value is not adapted to the calling type's arity (a library callback keeps its own: `convert.ts`,
 * `etaFunction` without `calling`), so its converted type has the value's own parameter count. An argument at no
 * typed site keeps its own type. */
export function libraryArgTypes(call: Extract<TsirExpr, { readonly k: "extCall" }>): readonly TsirType[] {
  const targets = BUILTIN_FLOW_FACTS.parameterTypes(call)
  return call.args.map((arg, i) => {
    const target = targets?.[i]
    if (target === undefined) return arg.type
    // A REST callback is adapted to the calling type's full arity (`etaRestFunction`: it takes one list, the library's
    // arguments are packed into it), not to the value's own parameter count (one: the list).
    if (target.k === "fn" && arg.type.k === "fn") return arg.type.rest === true ? target : { ...target, params: target.params.slice(0, arg.type.params.length) }
    return target
  })
}

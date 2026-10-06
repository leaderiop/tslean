// The spec binding environment: the ONE module that says which TSIR ids a spec
// expression may read and how each is bound (T-RUN-05, C06.6, D-10 §8). Both
// sides of the wire contract build their environment here: the encoder
// (`encode.ts`, the symbolic spec environment) and replay (`reify.ts`, the
// concrete evaluation bindings).
//
// A spec reads exactly the ids of `specEnvironment(fn)`: every parameter by its
// TSIR id, and the reserved result `RESULT_LOCAL` (spelled once, in
// `@ts-lean/tsir`'s `ids.ts`). There is no bare-name binding and no second
// spelling of the result: a spec that reads `__result` or a parameter name (not
// an id) reads nothing — `EncoderBug` in replay, an unsupported term in the
// encoder. This is the rule T-PS-16 gave model lookup (`names.ts`), applied to
// the spec environment.

import type { TsirFunction } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"

/** The ids a spec expression of `fn` may read: its parameters' ids and `RESULT_LOCAL`. */
export function specEnvironment(fn: TsirFunction): ReadonlySet<string> {
  return new Set<string>([...fn.params.map((p) => p.id), RESULT_LOCAL])
}

/** The input bindings of one call: each parameter's id to its argument. By id only; the result is not bound yet
 * (`withResult`). */
export function bindInputs(fn: TsirFunction, args: readonly unknown[]): Map<string, unknown> {
  const bindings = new Map<string, unknown>()
  fn.params.forEach((p, i) => {
    bindings.set(p.id, args[i])
  })
  return bindings
}

/** `bindings` with the call's result bound under `RESULT_LOCAL` (a copy; `bindings` is not changed). */
export function withResult(bindings: ReadonlyMap<string, unknown>, value: unknown): ReadonlyMap<string, unknown> {
  const out = new Map(bindings)
  out.set(RESULT_LOCAL, value)
  return out
}

/** `bindings` without the result (a copy): the environment a value is computed in when it must not read the result
 * (`expectedOf`). */
export function withoutResult(bindings: ReadonlyMap<string, unknown>): ReadonlyMap<string, unknown> {
  const out = new Map(bindings)
  out.delete(RESULT_LOCAL)
  return out
}

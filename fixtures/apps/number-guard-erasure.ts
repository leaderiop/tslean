/**
 * §93 pilot (CCR-EL-078/081) — `Number.isInteger`/`Number.isFinite`/
 * `Number.isNaN` (SUB-R-186, E020), qadi's own `Number.isInteger(permits)
 * && permits > 0` idiom (RetryingLayer.ts/DecisionSinkFeed.ts) and
 * `Gte`/`Lt`'s own `Number.isFinite` Infinity guard (Matcher.ts,
 * CCR-QD-115) / `clampRelationshipDepth`'s own `Number.isNaN` guard
 * (Evaluate.ts).
 *
 * Lowers to a CONSTANT (`true` for `isInteger`/`isFinite`, `false` for
 * `isNaN`), never inspecting the argument — SOUND given an ALREADY-
 * established convention, not a new approximation: every TS `number`
 * this dialect ever sees is already erased to `Nat` (the SAME erasure
 * every other extracted `number`-typed field/param already accepts), and
 * a Lean `Nat` cannot represent a fractional value, `Infinity`, or `NaN`
 * in the first place — there is no `Nat` value for which any of these
 * three predicates could ever answer otherwise. The claim this makes is
 * narrower than the real function's (it says nothing about what happens
 * for a REAL `Infinity`/`NaN`/non-integer `number` input, which the `Nat`
 * erasure already doesn't model), but it is not WRONG about any input the
 * Lean representation can actually receive — the guard reduces to exactly
 * the real function's own behavior on every input this dialect claims to
 * cover.
 *
 * `isValidPermits`/`clampDepth` are SYNTHETIC demos, not byte-faithful to
 * a specific real qadi function — the same honest disclosure CCR-EL-066/
 * 067/068's own fixtures make.
 */

export const isValidPermits = (permits: number): boolean => Number.isInteger(permits) && permits > 0

export const isBoundedValue = (value: number, bound: number): boolean =>
  Number.isFinite(value) && Number.isFinite(bound) && value >= bound

export const clampDepth = (depth: number): number => (Number.isNaN(depth) ? 0 : depth)

/** CCR-EL-081 (SUB-R-192, E025): `!(a && b)` — qadi's own
 * `!(Number.isInteger(capacity) && capacity > 0)` idiom
 * (DecisionSinkFeed.ts). A comparison or `&&`/`||` combination is ALWAYS
 * Bool-typed by construction in this dialect (no numeric/bitwise `&`/`|`
 * exist at all, and `&&`/`||` only ever combine boolean conditions
 * throughout the accepted subset) — general negation, not the narrower
 * undefined-narrowing one `!` was scoped to before. */
export const isInvalidPermits = (permits: number): boolean => !(Number.isInteger(permits) && permits > 0)

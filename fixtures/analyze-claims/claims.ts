/**
 * Claim-level scenarios of `ts-lean analyze` (T-PS-24, REQ-EL-013, BEH-EL-010/011):
 * one function per outcome of an untrusted solver answer. Not part of the
 * corpus (it lives outside fixtures/apps); the BDD steps analyze it as its own
 * project. Booleans and numbers only, no clock, no randomness.
 */

// REFUTED: the ensures is deliberately false. The solver's model
// {allowed: true, revoked: true} is replayed on the real TypeScript, which
// returns false where the ensures demands true: replay-confirmed.
//@ ensures __result === allowed
export const grantIgnoringRevocation = (allowed: boolean, revoked: boolean): boolean => allowed && !revoked

// unconfirmed: the ensures holds for every JavaScript number (NaN short-circuits,
// a square is never negative), but the encoder over-approximates rounded
// fraction products by a havoc value, which the solver may pick negative. The
// replay on the real TypeScript returns true, so the model is not a bug.
//@ ensures __result
export const squareIsNonNegative = (x: number): boolean => x !== x || x * x >= 0

// BOUNDED: both planned queries (spec, and no-fail for a number result) are
// unsat at the analysis depth.
//@ ensures __result === 0 || __result === 1
export const flagAsBit = (flag: boolean): number => (flag ? 1 : 0)

// BOUNDED at the default solver timeout; under `--timeout 1` its query cannot
// be answered in time, so it is unknown (a timeout is never a bound).
//@ ensures __result
export const countIsNonNegative = (xs: number[]): boolean => {
  let n = 0
  for (const x of xs) {
    if (x > 0) n = n + 1
  }
  return n >= 0
}

// unknown: reading xs[0] of an empty array is `undefined`, a state the
// bounded model cannot represent (a reachable model escape), so no answer of
// the solver is trusted.
//@ ensures __result
export const firstIsBoolean = (xs: boolean[]): boolean => xs[0] === true || xs[0] === false

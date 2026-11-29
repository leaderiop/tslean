/**
 * Claim-level exhibit (T-CLAIM-10, C08.13, TSL-S8): the one corpus module with
 * real `//@ requires`/`//@ ensures` specs, so the combined claims report,
 * `ts-lean analyze`, DRT and the claims gate exercise both spec levels end to end.
 *
 * - `grantWhenAllowed`: its ensures holds for every input; the solver finds no
 *   counterexample within its bounds, so its headline level is BOUNDED(N).
 * - `grantIgnoringRevocation`: its ensures is DELIBERATELY false. The solver
 *   finds `{allowed: true, revoked: true}`, the real TypeScript returns `false`
 *   where the spec promises `true`, and the Lean oracle returns the same value,
 *   so the counterexample is replay-confirmed and the level is REFUTED. A
 *   refuted spec is a claim about the program (the spec is wrong, on purpose),
 *   not a tool failure: the claims verdict stays `pass`.
 *
 * Not a qadi port; no clock, no randomness, booleans only, arrow constants like
 * the rest of the corpus (inside the subset; no hoisted declaration, tsir/0.5).
 */

//@ ensures __result === (allowed && !revoked)
export const grantWhenAllowed = (allowed: boolean, revoked: boolean): boolean => (allowed ? !revoked : false)

//@ ensures __result === allowed
export const grantIgnoringRevocation = (allowed: boolean, revoked: boolean): boolean => allowed && !revoked

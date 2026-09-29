/-!
# IterativeJsonDepthGuard — proof port BLOCKED (T-P2-11h)

Nothing in this module can be proved yet: the front-end refuses every declaration of
`fixtures/apps/iterative-json-depth-guard.ts` (`isPlainObject`, `exceedsJsonDepth`)
with `TSL-E101` (a value typed `unknown`), so the emitted corpus module
`TsLeanCorpus.Apps.IterativeJsonDepthGuard` contains no function.
Causes, the divergence analysis of the legacy claims, and the follow-up tasks (T-P0-45, then
T-P2-23 for the proofs) are in `.plan/reports/P2-proof-port/T-P2-11h.md`. A theorem here would
have to be about a re-derived `inductive Json` model, which the port rules forbid, so this file
stays a stub (no `sorry`, nothing to build).
-/

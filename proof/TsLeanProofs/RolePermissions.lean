/-!
# RolePermissions — proof port BLOCKED (T-P2-11e)

Nothing in this module can be proved yet: the front-end refuses every declaration
of `fixtures/apps/role-permissions.ts` that the legacy theorems talk about, so the emitted corpus
module `TsLeanCorpus.Apps.RolePermissions` contains no function.
Causes and the follow-up tasks (T-P0-29, then T-P2-19 for the proofs) are in
`.plan/reports/P2-proof-port/T-P2-11e.md`. A theorem here would have to be about a
re-derived definition, which the port rules forbid, so this file stays a stub
(no `sorry`, nothing to build).
-/

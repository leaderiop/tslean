---
date: 2026-12-28
task: T-P6-472
---

CCR-EL-498 — T-P6-472 (TSL-S2): the proofs of others are built and read behind a wall (`bwrap`). To build a proof library runs its code, with the rights of the user. A process that such a build left behind replaced the report, and `P.fermat : False` was PROVEN; the build of one project replaced `TsLean/Num.olean` of the repository, and in a later run of another project `known (JsNum.int 2) = pure false` was PROVEN for `return Number.isFinite(n)`. Now each package of a user is built with everything read-only but its own `.lake`, without a variable, a file of the home folder, a service, a key or the network, and the audit and the introspection run behind the same wall. The wall is tried before each run. Where it does not hold, `verify` builds nothing of the library; with `--trust-proof-build` it does, and a theorem is CONDITIONAL under `a:proof-build`, never PROVEN. A proof library of `--project` is a package of its own, in `tsl-proofs` of the workspace. Behind the wall nothing can change the compiled files of the repository, and a run that trusts the code removes them all; this closes what CCR-EL-511 left open. No longer built: a proof that reads a file beside its library, and one behind a link in its folder, with `--project` too. A combined report with `a:proof-build` in its register does not pass, and every theorem of such a run rests on it. Tests: `packages/cli/test/claims.test.ts`, `packages/cli/test/lean-wall.test.ts`, `packages/cli/test/kept-library.test.ts`, `packages/cli/test/pipeline.test.ts`.

## spec/components/013-tsl-report.md

CCR-EL-498 — T-P6-472: §1.2 says what the wall is, what it opens, how it is tried, what `--trust-proof-build` does and what stays open; §1.3 has the workspace of the proofs; §3 has the level CONDITIONAL and `summary.conditional`; §4 has `a:proof-build`.

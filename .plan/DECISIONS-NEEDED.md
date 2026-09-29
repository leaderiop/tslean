# Human gates (decisions agents must not take)

> **Doc ID:** TSL-PLAN-HUMAN · **Version:** 1.0 · **Date:** 2026-09-26
>
> A task with `human_gate: H-n` stays `needs-human` until the gate below is marked **Resolved** by the human owner, with the date and the decision. Agents may add their **recommendation** and evidence under a gate, never the decision.

| Gate | Question | Blocks | Recommendation (agent) | Status |
|---|---|---|---|---|
| **H-1** | Which license for the repository and the future `@ts-lean/*` packages? | T-M0-03, T-P4-06 (test262 vendoring), P7 packaging | **Apache-2.0**: same as TypeScript, Aeneas and Strata; patent grant; compatible with test262 (BSD) and MIT deps | **Resolved 2026-09-26** |
| **H-2** | Approve the **idiom freeze** (ADR-EL-001) and land or park the in-flight legacy work (uncommitted CCR-EL-089/090 at plan time) | T-M0-00 | Land the in-flight round as-is (it's already written), then freeze; evidence EV-03 (≈ 0.75 declarations per commit) | **Resolved 2026-09-26** |
| **H-3** | Approve the product **rename** effect-lean → ts-lean and the **PRD scope amendment** (any TypeScript, Effect as an adapter) | T-P7-04, ADR-EL-017 | Approve; keep an `effect-lean` CLI alias for one release | **Resolved 2026-09-26** |
| **H-4** | Choose the **generality corpus**: 3 non-Effect OSS TS libraries, pinned at a commit | T-P6-01 | Pure-logic, MIT/Apache, 2–10 kLOC, no DOM/IO. Candidates to evaluate: a semver implementation, a date-arithmetic core, a validation/parsing library | **Resolved 2026-09-26** |
| **H-5** | Staffing and parallelism budget (how many agents, how many human review hours per week) | whole plan | 3–4 agents on lanes front / lean / translate(drt) / process, plus 1 reviewer rotation; the human reviews phase exits only | **Resolved 2026-09-26** |
| **H-6** | Adopt **lean-smt (cvc5)** for kernel-checked SMT goals, despite toolchain lag (4.33 vs repo 4.34)? | T-PS-06 | Evaluate in PS; adopt only if it builds on our pin without Mathlib | **Resolved 2026-09-26** |
| **H-7** | **Lean toolchain upgrades**: stay on 4.34.0, move to 4.34.1, or track the release that ships `Std.WP` | T-P1-11, R-1 | Stay on 4.34.0 until the `Std.WP` release, then upgrade once through the facade migration | **Resolved 2026-09-26** |
| **H-8** | **Node version** pin; note that CI currently uses Node 24 (`.github/workflows/check.yml`) | T-M0-02, T-M0-14 | One version for local and CI via `.node-version` + `node-version-file` (22.22.0 is in use locally; 24 is fine too, if chosen for both) | **Resolved 2026-09-26** |
| **H-9** | The local `typescript` binary is **patched** by `@effect/tsgo` (`tsc --version` → `7.0.2+effect-tsgo.0.45.0`), while CI installs the pristine binary. Keep the patch (reproducibly) or remove it? | T-M0-02 | Remove it from the verification path (the verifier's checker must equal the lockfile's), and keep Effect LSP diagnostics as a separate optional lint | **Resolved 2026-09-26** |
| **H-10** | Push to the remote and **enable scheduled CI** (nightly DRT, canaries), which agents can't do | T-P4-08 | Enable after T-P4-05 is green | **Resolved 2026-09-26** |
| **H-11** | `apps/permission-provenance.ts#visit` compares two recursive `Role` objects with `===` inside `seen.some(...)`: R-Identity (spec 007 §5) refuses it (TSL-E303) because JS compares references and the translation cannot. Which way: **A** change the fixture to compare by the primitive key `name`, **B** admit an explicit identity-by-structure assumption for `Role`, or **C** keep the refusal? | T-P0-32 (`visit`, `permissionProvenance`; T-P2-EXIT waits for it) | **A**: the domain invariant (`resolveRoleGraph` forbids duplicate role names) makes the name comparison equal to the reference comparison on every real graph, it is exactly what the extracted-and-evaluated translate fixture does, and it needs no exception to R-Identity. Consequence of A: the corpus function differs textually from qadi's (provenance row in `fixtures/README.md`), and disagrees with JS only on a graph holding two DISTINCT roles with the same name. B keeps the fixture faithful but makes every theorem about `visit` conditional on an assumption and needs a `BEq` for a nested-inductive record (translator work); C changes nothing and leaves 2 declarations refused. | **Open** |

## Resolution log

| Date | Gate | Decision | By |
|---|---|---|---|
| 2026-09-26 | H-1 | **Apache-2.0** for the repository and future `@ts-lean/*` packages (T-M0-03 adds LICENSE) | owner ("go with recommendations") |
| 2026-09-26 | H-2 | In-flight round landed as-is after a green `pnpm check` (`abe2d6f`, CCR-EL-089/090); the **idiom freeze (ADR-EL-001) is approved** and applies from that commit | owner |
| 2026-09-26 | H-3 | Rename to **ts-lean** and PRD scope amendment approved (executed by T-P7-04; keep an `effect-lean` CLI alias for one release) | owner |
| 2026-09-26 | H-4 | Criteria approved (pure logic, MIT/Apache, 2–10 kLOC, no DOM/IO; kinds: semver, date arithmetic, validation/parsing). T-P6-01 proposes 3 concrete pinned libraries; the owner may veto at review | owner |
| 2026-09-26 | H-5 | 3–4 agents on the lanes in DISPATCH.md plus a rotating reviewer; the owner reviews phase exits only | owner |
| 2026-09-26 | H-6 | Adopt lean-smt **only if** T-PS-06 shows it builds on the repo's Lean pin without Mathlib; otherwise don't | owner |
| 2026-09-26 | H-7 | Stay on Lean **4.34.0** until the release that ships `Std.WP`, then upgrade once through the facade migration (T-P1-11) | owner |
| 2026-09-26 | H-8 | **Node 22.22.0**, one version for local and CI via `.node-version` + `node-version-file` (T-M0-02, T-M0-14) | owner |
| 2026-09-26 | H-9 | **Remove the `@effect/tsgo` patch from the verification path** (the verifier's checker must equal the lockfile's); keep Effect LSP diagnostics as an optional separate lint | owner |
| 2026-09-26 | H-10 | Scheduled CI (nightly DRT, canaries) approved once T-P4-05 is green; the push and enabling remain an owner action | owner |

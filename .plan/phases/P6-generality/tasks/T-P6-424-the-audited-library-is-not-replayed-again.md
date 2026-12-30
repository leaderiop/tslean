---
id: T-P6-424
title: "One `ts-lean verify` replays the same declarations through the kernel up to three times: the libraries are audited and the theorems are read in one Lean run, with one replay"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T02:56Z
size: M
priority: normal
depends_on: [T-P6-419, T-P6-465]
human_gate: null
touches:
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "spec/README.md"
  - "spec/changes/CCR-EL-488.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-488
---

# T-P6-424 — One verify, one replay

> **Filed 2026-12-27T20:39Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Rewritten 2026-12-28T02:56Z on the coordinator's order, after the measurement below. The file keeps its name.

## Goal
`ts-lean verify` replays each declaration outside the toolchain once, and trusts nothing that it does not trust today.

## Why
CPU seconds of the Lean runs, two runs each, at load 80, on c92b730a1:

| Lean run | today | `TsLean` not replayed | this task (prototype) |
|---|---|---|---|
| audit of a project with one function | 8.8, 9.1 | 5.2, 7.4 | the same as today |
| introspection of that project, no proofs | 5.6, 5.8 | — | 3.4, 3.5 |
| audit of `TsLeanCorpus` | 8.9, 10.1 | — | no run of its own |
| audit of `TsLeanProofs` | 15.3, 15.9 | 12.0, 13.0 | 15.0, 15.4 for both libraries |
| introspection of the proofs | 19.1, 20.1 | — | 11.1, 12.7 |

The proofs reach 10,308 of the 10,402 declarations that both libraries have together, so nearly all of the corpus is audited twice, and the introspection replays 2,877 of them again.

**Closed: the list of hashes.** This task was filed to take over an audited `TsLean` by a committed list of the SHA-256 of its `.olean` files. That saves about 3 s an audit, needs a decision record and a soundness review, and a digest of the toolchain (3.3 s) would eat the gain.

## Instructions
Amended 2026-12-28T06:17Z by obj-O2, after T-P6-465: a library is loaded as data now and runs no code in our programs, so the audit and the introspection can share one process. The earlier way (two runs, tied together by digests of the compiled files) is dropped; it is in the history of this file.
1. One Lean program (`packages/cli/src/lean/verdict.ts`) loads the libraries of one `verify`, audits them all with one replay, and then reads the theorems from the same constants without a replay of its own. Also when there is no proof library.
2. It ends at the first group of findings. Its result is used only when every library is clean, the sources and lakefiles are clean too, and the report is whole.
3. After anything else (a finding, a crash, a time limit, a report that was cut) nothing of that run is used: the introspection and the audit of each library run alone, as before, and say which library is to blame.

## Acceptance criteria
- [x] A row for each end of the run without a full verdict: a finding, a crash, a timeout, killed, cut output, a missing summary, a refusal of the kernel → the separate runs
- [x] Through `verify`: a false axiom, a declaration put in past the kernel and a `sorry`, each in the generated library and in the proof library, each blamed on the right one; and a project in which both libraries hold the same name
- [x] A finding in the proofs does not take away the verdict on the generated library
- [x] The clean run says what the separate runs say, field by field; the corpus report and its digest do not change
- [x] An introspection and an audit called alone behave as before
- [x] Hand mutants of the new code; one that lives gets a row or a reason
- [x] CPU seconds before and after, on the final head
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T07:31Z · obj-O2 · claimed → review
- Branch `tsl/T-P6-424-on-465`, head 2c4e89d08, on T-P6-465 (d381bdef3). It lands after that task. The older branch `tsl/T-P6-424-one-replay` (two runs tied by digests) is dropped.
- Did: `packages/cli/src/lean/verdict.ts` is one Lean program that audits the libraries of a `verify` with one replay and then reads the theorems. `packages/cli/src/pipeline/verify.ts` asks it first; after any finding, crash, time limit or report that is not whole, the separate runs follow as before.
- CPU seconds (user + system) of the Lean runs on the corpus, two rounds each at load 50, without the names of the source maps:

  | | one run | separate runs |
  |---|---|---|
  | with `TsLeanProofs` | 21.2, 27.7 | 33.4, 50.2 |
  | no proofs | 10.2, 14.8 | 15.2, 21.4 |

- A `verify` that fails in the audit or the introspection costs one Lean run more than before.
- The corpus report and its digest do not change. Of the ten recorded scenarios, four now have the new run; `project-external-hypothesis`, which is clean, has it alone. In the other six only the hash of a program, times and one line number differ.
- Tests: `verdict`, `pipeline`, `lean-audit`, `lean-scenarios`: 176 passed at this head. `verify-interrupt`, `axiom-audit`, `library-takes-no-part`: passed before the last rebase. guards, source-readers and static-steps of the gate, spec checks, type check, seam: green.
- Hand mutants: 17, 16 killed, three of them by a row added for them. One lives: the introspection replays although the audit accepted. It changes no answer, only the time, and no row measures that.
- Not run: `lean-scenarios --check`, the verify features, step 89, `pnpm check`, Stryker.
- For the reviewer: is it right to believe the introspection of a process that has just run the audit? Both read the constants of one environment; the filter of `inspect.ts` is applied after the audit, which has to see all that a library says.

### 2026-12-28T10:46Z · obj-O2 · review, the joint gate
- Lands with T-P6-465, T-P6-426 and T-P6-489 (branch `tsl/joint-465-424-426`). The commits of this task are unchanged from 2c4e89d08, by `git range-diff`, but for the form of the spec record; so the CPU seconds, the mutants and the comparison with the separate runs above stand for this head.
- The recorded scenarios, the corpus report and its digest were made again on the joint branch: no difference.

### 2026-12-28T10:46Z · a091-successor · review, approved, done
- **May the introspection of a process that has just run the audit be believed?** Yes: no attack I tried gained anything from the shared process. The programs of T-P6-465 gave the expected answers on 2c4e89d08, and constants of a library that are named like ours change nothing.
- **`Lean.reduceBool` in a type**, the one way found for compiled code of a library to run while Lean reads a statement, brings the axiom `Lean.trustCompiler`. The one run stops at that finding before it reads a theorem; the separate runs read the theorems first.
- **Every unclean end** leads to the separate runs or to an error of ours, by reading each exit. A theorem put past the kernel is refused.
- **For T-P6-474** one run fits better: one reader behind the wall, one report.
- **Run by me on 2c4e89d08:** `library-takes-no-part`, `verdict`, `pipeline` and my attack file, 120 of 120; `lean-scenarios.mjs --check`, 12 equal.
- **Rebases** compared with `git range-diff`: the code is the approved one.
- **Gate:** 25 checks green on 31ca58180; its cli-suite holds the tests of this task. `pnpm check` is deferred to the sentinel (§9.2). Stryker was not run (D-21). `features/ts_lean_verify*`: 166 passed on 9e95f9247; the other features are left to the sentinel.

### 2026-12-30T12:20Z · obj-O3 · note, no change of status: asked a second time, and closed again
The coordinator asked whether the replay of `TsLean` can be kept under the hash of its compiled files, Lean and the checker. Decided by the coordinator: no, neither for the gate nor for users.
- **What it would bring.** On one small project, three runs in turn, a program beside the product: the replay of all 4,026 declarations 3.7 to 4.3 s, of the 14 that are not of `TsLean` 1.0 to 1.3 s. So at most about 2.9 s in each Lean run that has `TsLean`, of about 14 s for a user. The 31 compiled files (25 MB) are hashed in 0.02 s.
- **How often in the cli suite.** Counted: `proven-needs-every-step` 14 such runs, `verify-shipped-build` 7, `verdict` 0. For the whole suite 70 to 100 by an estimate from the sources: 200 to 290 of 7,320 s of processor, 3 to 4 %.
- **Why not in a folder of the user.** The entry says only "accepted" and holds nothing that can be checked. Who can write it can compute its key. So a false entry cannot be told from a true one. In the store of builds (T-P6-517) a wrong entry is still replayed.
- **Why not as a list in the repository.** It could be made safe: a gate row that builds and replays afresh, the hashed bytes are the loaded ones, a full replay where there is no wall, and all other parts of the audit still read `TsLean`. But then that one row alone would check `TsLean`, where today each `verify` does on the user's own machine. That is too much for 3 s.

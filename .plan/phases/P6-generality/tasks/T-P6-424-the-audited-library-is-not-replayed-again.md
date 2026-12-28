---
id: T-P6-424
title: "One `ts-lean verify` replays the same declarations through the kernel up to three times: the libraries are audited and the theorems are read in one Lean run, with one replay"
phase: P6
lane: process
status: review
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
- [ ] A row for each end of the run without a full verdict: a finding, a crash, a timeout, killed, cut output, a missing summary, a refusal of the kernel → the separate runs
- [ ] Through `verify`: a false axiom, a declaration put in past the kernel and a `sorry`, each in the generated library and in the proof library, each blamed on the right one; and a project in which both libraries hold the same name
- [ ] A finding in the proofs does not take away the verdict on the generated library
- [ ] The clean run says what the separate runs say, field by field; the corpus report and its digest do not change
- [ ] An introspection and an audit called alone behave as before
- [ ] Hand mutants of the new code; one that lives gets a row or a reason
- [ ] CPU seconds before and after, on the final head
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

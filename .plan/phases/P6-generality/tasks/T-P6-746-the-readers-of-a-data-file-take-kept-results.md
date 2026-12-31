---
id: T-P6-746
title: "The checks for the readers of a data file take kept results, and leave out what a suite of the same gate runs"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T22:41Z
size: S
priority: critical-path
depends_on: [T-P6-733]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "scripts/check-gate-readers.mjs"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-746 — The checks for the readers of a data file take kept results

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
`data-readers`, `document-readers` and `support-readers` run no test file that a suite of the same gate runs, and none that was green with the inputs it has now.

## Why
The table says of `data-readers`: "One that a suite of this gate runs too is not run twice: the second takes the record." It does not. `scripts/heavy.mjs` takes records for the command of a whole package alone (`isPackageSuite`), and these checks give vitest a list of files.

The gate of round 3 (2026-12-30, 23:11:26): `data-readers` ran 62 files in 523 s, 1,913 s of processor time. `cli-suite` had just reused 20 of them (1,172 s of test time) and ran 3 itself (437 s). `support-readers` ran again the one file that `cli-suite` had just run (113 s of processor time). Together 26 % of the processor time of the checks, and `data-readers` was the last long check, 95 s after `cli-suite`. The gate of 22:24 paid the same.

## Scope
1. These checks leave out each file whose package suite runs whole in the same gate, as `within` does for a whole check. So two checks never want one file at the same moment. The gate says how many files it left to which suite.
2. The others run through `node scripts/test-record.mjs run`, with the rules for a record that the suites and the check of main have.
3. `scripts/lib/test-record.mjs` and what else is in every key stays as it is.

## What applies
- **No changed golden loses its reader.** A golden is an input of the suite (`reads: CODE`), so a kept green suite does not count after it changed, and the file's own record names the golden.
- Asked alone, for the branch at fault, a check runs the same files as in the gate that was red.

## Acceptance
- [x] Rows: a changed golden still makes its reader run, in the suite when that is asked for, else in the check itself; no file stands in two commands of one gate; a file of a package whose suite is not asked for, or runs in part, stays in the check
- [x] The files that were not in cli, one line each: which suite runs it, has it a key
- [x] Why a record of `verify-shipped-build.test.ts` did not count for "the machine changed"
- [ ] The clock and the processor time of one real gate beside the calculated gain. Less than half of it: it does not land
- [ ] `pnpm check` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T23:12Z · obj-O3 · claimed → review
- Did: `runOnce` in `scripts/lib/gate-rules.mjs`: the three checks for readers leave out a test file that another check of the gate runs whole (`runsWhole`), and `scripts/gate.mjs` says how many went to which check. Only a check with `reads: CODE` may take one. What stays runs through `scripts/test-record.mjs run`, and `scripts/check-gate-readers.mjs` counts that command. Nothing that is in every key changed.
- Acceptance, on 4c95e98bd: `gate.mjs --only static-steps` exit 0; `--only source-readers` exit 0; `check-gate-readers.mjs --any --since 0` exit 0, 1,230 of 1,231 test files have a record that counts. The reviewer ran the nine gate test files (261 rows) on a22e5c726, and gate-table and source-rows-guard (111 rows) on 4c95e98bd. My own run of fifteen test files is not finished, and `pnpm check` was not run.
- Tree: d3f91f0d76e754878fd587b2a97f68db62d46c8f; base 19bf5a438 (`tsl/P-733`)
- Baseline-only: no
- Probes: none planted; that needs the user's word. On the rules of the first commit the row over all data files is red with 32 cases.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the round of 2026-12-30, 23:11 (f6ccefdb6 to 7978228f9), replayed with the new rules: `data-readers` keeps 3 of 62 files; `document-readers` 0 of 2; `support-readers` 0 of 1.
- **The reviewer's find, repaired:** in the first commit `spec-readers` could take a file. It reads no fixtures, so it stays green when one changes, and `ownership-corpus` or `construct-coverage` would then have run nowhere.
- **`verify-shipped-build`, "the machine changed":** nothing had. Its run of 22:15 had no key, because `ls -l` in `packages/cli/src/lean/build-lock.ts` asks the user database for the names of the owners. The log then compared with a run by hand that had another time zone. Both are repaired in T-P6-737.
- Open: the clock of a real gate. Calculated for that round: about 2,000 s of 7,806 s of processor time and at least 95 s of clock. obj-O3 measures the first gate after the landing. Less than half of it does not stay.
- Next: a new check that runs single test files because of a changed file belongs into `READERS`.

The files outside `packages/cli` that the three checks had in that round:

| File | Runs in | A key |
|---|---|---|
| `features/ts_lean_drt.steps.test.ts` | stays in the check | yes |
| `packages/drt/test/arbitrary.test.ts` | drt-suite | yes |
| `packages/drt/test/related-values.test.ts` | drt-suite | yes |
| `packages/front/test/effect-adapter-golden.test.ts` | front-suite | yes |
| `packages/front/test/externals-from-lowered-calls.test.ts` | front-suite | yes |
| `packages/front/test/externals-params.test.ts` | front-suite | yes |
| `packages/front/test/externals-register.test.ts` | front-suite | yes |
| `packages/front/test/port-operation-contract.test.ts` | front-suite | yes |
| `packages/front/test/type-order.test.ts` | front-suite | yes |
| `packages/smt/test/names.test.ts` | stays in the check | yes |
| `packages/translate/test/a-defect-refuses-one-declaration.test.ts` | translate-suite | yes |
| `packages/translate/test/effect-data-channel.test.ts` | translate-suite | yes |
| `packages/translate/test/effect-oracle.test.ts` | translate-suite | yes |
| `packages/translate/test/eq-audit.test.ts` | translate-suite | yes |
| `packages/translate/test/lean-names.test.ts` | translate-suite | yes |
| `packages/translate/test/name-capture.test.ts` | translate-suite | yes |
| `packages/translate/test/one-lean-type.test.ts` | translate-suite | yes |
| `packages/translate/test/operations.test.ts` | translate-suite | yes |
| `packages/translate/test/oracle.test.ts` | translate-suite | yes |
| `packages/translate/test/oracle-parity-end-to-end.test.ts` | translate-suite | yes |
| `packages/translate/test/program.test.ts` | translate-suite | yes |
| `packages/translate/test/recursive.test.ts` | translate-suite | yes |
| `packages/translate/test/sourcemap.test.ts` | translate-suite | yes |
| `packages/translate/test/translation.test.ts` | translate-suite | yes |
| `packages/translate/test/typed-walks.test.ts` | translate-suite | yes |
| `packages/translate/test/unknown-questions.test.ts` | translate-suite | yes |
| `packages/tsir/test/builtins-ref.test.ts` | tsir-suite | yes |
| `packages/tsir/test/flows.test.ts` | tsir-suite | yes |
| `packages/tsir/test/form-migration.test.ts` | tsir-suite | yes |
| `packages/tsir/test/rest-migration.test.ts` | tsir-suite | yes |
| `packages/tsir/test/version.test.ts` | tsir-suite | yes |
| `tests/drt-mutation-fresh.test.ts` | script-tests | yes |
| `tests/drt-mutation-key.test.ts` | script-tests | yes |
| `tests/drt-mutation-survivors.test.ts` | script-tests | yes |
| `tests/id-grammar-callers.test.ts` | script-tests | yes |
| `tests/pipe-12-lean-scripts.test.ts` | script-tests | no: asks how full a disk is; lists the processes of the machine; reads how busy the machine is |
| `tests/drt-ceilings.test.ts` | stays in the check | yes |
| `packages/tsir/test/value.test.ts` | tsir-suite | yes |
| `tests/random-numbers.test.ts` | script-tests | yes |
| `tests/census-against-node.test.ts` | script-tests | yes |
| `tests/census-generality.test.ts` | script-tests | no: asks git about this repository |

### 2026-12-30T23:19Z · obj-O1-rev-430 · review → done (head 7775d4567)
  - **Did:** read `runOnce`, `runsWhole`, the change of `gate.mjs` and `check-gate-readers.mjs`, the rows and the handoff. The first commit (a767cda3c) had a hole: `spec-readers` could take a file that a changed fixture or document does not make old, so `ownership-corpus` and `construct-coverage` would have run nowhere. Repaired in a22e5c726: only a check with `reads: CODE` takes a file. Approved.
  - **Acceptance:** criteria 1 to 3 hold. Criterion 4 is open: no real gate has been measured, only a calculation. obj-O3 measures the first gate after the landing, and with less than half of the calculated gain the change is taken back. Whole suites: in the gate. `pnpm check` stays unticked (PROTOCOL §9.2).
  - **Tree:** adb6d6dd0734ef6ef1702d29ac5b9f45b45c7648; the code is that of 4c95e98bd.
  - **Probes:** every pair of a tracked data file and its reader, asked one by one and as the faster rows ask: `data-readers` 4,548 and `document-readers` 859 pairs are the same; the 138 pairs of `support-readers` are all among the 1,909 of the new way. None is lost. No mistake was planted: that needs the user's word.
  - **Commands:** nine gate test files, 261 tests, and the static steps (partial run, exit 3) on a22e5c726; `gate-table` and `source-rows-guard`, 111 tests, on 4c95e98bd; on this head `gate-table` with its record, 57 tests, and `check-gate-readers --any --since 0`: ok, 1,231 of 1,231 files. The one file that had no record before was `tests/gate-table.test.ts`.
  - **By the author, not repeated by me:** static-steps and source-readers on 4c95e98bd; the replay of the round of 23:11.
  - **Not run by me:** the static steps on 4c95e98bd, a real gate, whole suites, `pnpm check`. The author's run of fifteen gate test files had not ended when this was written.
  - **Limits:** the choice rests on the table: a new check that runs single files because of a changed file belongs into `READERS`.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none changed, none seen, no.
  - **Valid for:** this head, and a move of it whose `range-diff` shows only equal commits.

### 2026-12-31T03:05Z · a091-successor-2 · note: the measured gate
- Measured in the green gate of place 1 (930019bbd, 2026-12-31, 03:23:32 to 03:55:15; T-P6-683, 722, 739 and 745; load 50 to 90): `data-readers` 14 s of clock and 14 s of processor time for 3 files, `document-readers` 11 s and 12 s; `support-readers` had nothing left to run. In round 3 `data-readers` alone took 523 s and 1,913 s for 62 files.
- The same round with the rules of before, replayed: `data-readers` 63 files, `document-readers` 5, `support-readers` 2. Of these 70, 29 had just run in a suite of this gate (2,893 s of test time) and 41 had a record. All would have run again.
- So the gain of processor time holds: about 1,900 to 2,000 s, as calculated.
- **The gain of clock is not shown.** In this gate `cli-suite` ran until 03:54:46, long after the three checks. Without this task they would have run beside it, and by how much that slows it is not measured. The 95 s of round 3 appear only in a gate where `data-readers` is the last long check.

---
id: T-P6-408
title: "A case that does not end waits 5 s and then 30 s, at every case: five DRT mutants hold a complete run for hours, and a user whose function does not end waits as long"
phase: P6
lane: drt
status: review
owner: obj-O7
claimed_at: 2026-12-27T15:01Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/effect-gate.test.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/drt/test/run.test.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/drt-mutation-key.mjs"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-447
---

# T-P6-408 — Cases that do not end

> **Filed 2026-12-27T15:01Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from a complete DRT mutation run of 2026-12-27.

## Goal
Every case that ends keeps its verdict. Those that do not end cost seconds together, and the report says what was cut short.

## Why
A case with no answer waits the limit (5 s) and is tried again on fresh processes with `RETRY_FACTOR` times as much (30 s). The two mutants of `roleNames` (`apps/iterative-role-names.ts`) have 200 such cases each, the two of `flattenPermissions` 349, one of `volume-quote.ts#bulkTotal` 67: by calculation 7,000, 12,215 and 2,345 s, and four workers are held for hours.

## Read first
- `packages/drt/src/run.ts` (`OracleProcess`, `runFunction`), `packages/drt/src/tsrunner.ts` (the header: "A deadline is a question", T-P6-281).
- `packages/cli/test/drt-gate.test.ts`: the rows on a request that hangs once and one that never answers.

## Instructions
1. The limit of the oracle counts the time its process was given, as that of the Node worker does.
2. The least time for cases that do not end, with every ending case compared. What is cut short is counted in the report.
3. The Node side by the same rule.
4. The change of what a verdict means goes to the coordinator before the handoff.

## Acceptance criteria
- [x] Tests, red before: an endless declaration costs a bounded number of full limits; its ending cases are compared; a case that is only slow keeps its verdict; the report counts what was cut short
- [x] The five mutants measured before and after, the whole run by calculation
- [x] `.reports/tsl/drt/pr.json` as step 80 writes it is byte-identical
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The keys of the DRT mutation results (T-P6-402); the start of a worker (T-P6-405).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:49Z · obj-O7 · claimed → review
- Did (the plan was accepted by the coordinator, with six conditions; each is marked C1 to C6):
  - The limit of the oracle is processor time of its process, over all threads (`/proc/<pid>/stat`), `packages/drt/src/given-time.ts` and `OracleProcess.judge`. The load of the machine takes nothing from it. C2: a process that neither runs nor waits for a processor for 60 s in all is `stuck`: a `harness` failure, for a mutant the status `error`, never `div?`. Without `/proc` the clock on the wall is the limit, as before.
  - Three cases of a declaration confirmed on fresh processes (30 s) with the same verdict of no answer: another case with that verdict keeps it with no second try. From the third case with no answer on a side, the next ones get a tenth of the limit there (0.5 s). C1: counted in the order of the cases. With fewer than three, everything is as before.
  - The Node side by the same rule, for each kind of `timeout/…` alone. C3: the example of a divergence is a confirmed case; the confirmation and the last run of the shrunk input of a `timeout/…` now have 30 s (it was 5 s). The shrink steps between them have the normal 5 s, never the short limit: 200 steps of 30 s would be 100 minutes. A shrunk input that ends within 30 s is not shown.
  - C4: `run.cutShort` and a sentence in `detail` of a mutant that is outside-only or survived. C5: the pin names each declaration with such cases, in the pin or now (`PIN NOT DECIDED`), and a rise is one above the pinned count and the cases the pin cut together. C6: a warning in plain words, and the new option `--full-limits`; no option did that before.
- What can differ from before: a case that needs more than 0.5 s, in a declaration with three confirmed endless ones. A case needing more than the limit of processor time is judged as before.
- Measured:

  | Mutants | Before, by calculation | After, by calculation | `div?` cases, both |
  | --- | --- | --- | --- |
  | `roleNames` (2) | 7,000 s each | 204 s each | 200 |
  | `flattenPermissions` (2) | 12,215 s each | 382 s each | 349 |
  | `bulkTotal` (1) | 2,345 s | 137 s | 67 |

  All five in full with the new code, `--jobs 5`: 453 s, with the unmutated run, the builds and a load of about 50; status and outside counts are those of the committed report. The old code with 10 cases for each function: `roleNames` 348 s from the start of its tree, so about 35 s for a case, as calculated. The whole run, by calculation: 40,775 s of waiting become 1,309 s, so about 2.7 hours less for each of four workers.
- Cost for cases that end: `drt --profile pr --jobs 1`, processor time (user) 50.3 s, with the old code 50.1 s.
- Acceptance:
  - `npx vitest run packages/drt/test/endless-cases.test.ts` → 11 passed. The oracle there is a shell script that measures its own processor time.
  - The DRT tests of drt and cli, the drt-mutation tests, vitest-projects, spread-calls (20 files) → 505 passed, 3 failed. The three are of the base and not of this change: `drt-mutation-fresh` (2 rows: the committed mutation report is older than the corpus of fcc25970b; no file of `lean/` is changed here) and `vitest-projects` (d) (`drt-thrown-constants.test.ts` of T-P6-279 and `tag-of-an-encoded-variant.test.ts` of T-P6-352 are not in `SPAWNING_TESTS`; reported to the coordinator).
  - `drt --profile pr` with `--jobs 1` and `--jobs 4`: `cmp` with `.reports/tsl/drt/pr.json` and with the old code → the same bytes; with `--pin`: 142 held, 0 rises
  - `npx tsc -p packages/tsconfig.json --noEmit` → exit 0
  - `pnpm check`: left to the sentinel
- Tree: on fcc25970b; the first commit of the branch is the task file as on main (it is empty after a rebase)
- Baseline-only: no
- Probes (`scripts/hand-mutants.mjs`): 18 mutants. 17 killed: no short limit, short after two, confirmed after two, counted without confirmation, `fullLimits` ignored at each of its two places, no count, no miss counted on either side, no limit passed to Node, wall time, no warning, example with 5 s, the two of the pin, the two of the mutation report. Three of them survived at first; two rows were added. One (`stuck` never reported) makes its row time out, which the tool counts as not answered.
- Regenerated artifacts: none here. `run.ts`, `given-time.ts` and `drt-mutant-run.mjs` are inputs of every DRT mutation result, so all 600 are older after the merge: it lands with the train that does the same, before the complete run.
- Flakes: none
- Deviations:
  1. Three fake oracles in `drt-gate.test.ts` and `effect-gate.test.ts` that hang used no processor; by C2 that is a fault of the machine now. They loop, as a program does that never ends.
  2. An Effect function has the same limits by the same code (`callEach`, `CaseBudget`); no row of its own cuts one.
- Open: `tsrunner.ts` has three changed places (`TsCall.timeoutMs` may be a function; `armTimer` asks it; `send` leaves it out). T-P6-405 has no change in that file on its branch now.
- Next: review `OracleProcess.judge` and the retry loop of `runFunction` first.

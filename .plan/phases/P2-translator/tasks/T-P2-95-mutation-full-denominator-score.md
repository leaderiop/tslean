---
id: T-P2-95
title: "Full-denominator mutation scoring in step 65: detected over all enumerated mutants, with the timeout split"
phase: P2
lane: process
status: done
owner: wf38-impl-T-P2-95
claimed_at: "2026-12-03T03:39:16Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/fixtures/mutation-gate/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-95 — Full-denominator mutation scoring

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 8 and 9. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

Step 65 and `stryker.config.gate.mjs` compute the **strict full-denominator** score, detected / all enumerated mutants, and print it next to Stryker's standard score, with the Timeout split (Hit limit vs time-based).

## Why

Stryker's standard score leaves Ignored (static) and other excluded mutants out of the denominator, which made T-P2-75 look like 95.75 when it is 78.72. D-15 rules that, until the audit profile exists (T-P2-100), every cited score is the strict full-denominator score: Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. Every slice, area and attestation needs one committed function for it.

## Read first

- D-15 Decision 8, 9, 10; Findings rows for T-P2-74 and T-P2-75.
- `scripts/check-steps/65-mutation.mjs`, `stryker.config.gate.mjs` (`STATIC_REASON`, `consistencyFailures`), `tests/mutation-gate.test.ts`.

## Deliverables

- An exported `fullDenominatorScore(report, { enumerated, confirmedTimeouts, register })` in `stryker.config.gate.mjs` returning `{ standard, strict, counts, timeouts: { hitLimit, timeBased, confirmed } }`.
- Step 65 prints both scores and the timeout split for every run it makes, and uses the strict score for the break decision.
- A fixture report under `tests/fixtures/mutation-gate/` and tests in `tests/mutation-gate.test.ts`.

## Instructions

1. Detected = Killed + Timeout("Hit limit reached") + time-based Timeout that is listed as confirmed (T-P2-98 supplies confirmations later; until then none is). Denominator = every enumerated mutant (T-P2-94 when given; otherwise every mutant in the report). Missing mutants (enumerated, absent from the report) count as undetected.
2. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109); until it exists the register is empty.
3. Distinguish Hit-limit from time-based Timeout by `statusReason`; print the split.

## Acceptance criteria

- [x] a fixture built from the T-P2-74 area2 counts (2196 Killed, 36 Ignored, 59 NoCoverage, 216 Survived, 8 Timeout of which 7 "Hit limit reached" and 1 time-based) scores **88.91** standard and **87.59** strict full-denominator (2203/2515) — `npx vitest run tests/mutation-gate.test.ts`
- [x] confirming the time-based timeout raises the strict score to **87.63** (test)
- [x] a mutant enumerated but absent from the report counts as undetected (test)
- [x] step 65 prints both scores and the timeout split (cite the output)
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The enumerator (T-P2-94), timeout re-confirmation (T-P2-98), the register (T-P2-109), PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-95"; record D-15. The 87.59/87.63 figures are the adversarial review's correction of the panel's first draft.

### 2026-12-03T04:10Z · wf38-impl-T-P2-95 · in-progress → review
- Did:
  - `stryker.config.gate.mjs`: `fullDenominatorScore(report, { enumerated, confirmedTimeouts, register })` → `{ standard, strict, stryker: { detected, valid }, counts, timeouts: { hitLimit, timeBased, confirmed } }`, plus `HIT_LIMIT_REASON` (`"Hit limit reached"`) and `formatScore` (two decimals, `n/a` for an empty denominator). Mutants are keyed with T-P2-94's `mutantKey` (imported from `scripts/mutation-enumerate.mjs`; the module cycle is safe because both sides use the other's bindings only inside functions). Detected = Killed + Timeout whose statusReason starts with `Hit limit reached` + time-based Timeout whose key is in `confirmedTimeouts`. Everything else is undetected: Survived, NoCoverage, Ignored, CompileError, RuntimeError, unknown statuses (`other`), unconfirmed time-based Timeouts and missing mutants. The denominator is `enumerated` when given (a tsl-mutation-plan/1 plan or a list of keys), else every report mutant. A report mutant outside a given enumeration is counted as `extra` and scores nothing. An undetected mutant whose key is a `register` entry (a key string or `{ key }`) leaves the denominator (`equivalent`). A key listed twice in the report or the enumeration throws. The standard score is Stryker's, over the whole report.
  - `scripts/check-steps/65-mutation.mjs`: after every run it reads the report (every package now, not only translate) and prints two lines: `score: standard … % (d/v), strict full-denominator … % (d/n); denominator: …` and `timeouts: H hit limit (detected), T time-based (C confirmed …)`, plus translate's only-static count, reworded. **Break decision:** Stryker runs with `TSL_STRYKER_BREAK=0` (`strykerEnv`), so its exit status reports only a failed run. The step fails a package whose strict score is below `BREAK` (a null score from an empty denominator does not break), whose report is unreadable, or whose report cannot be scored. The T-P2-94 enumeration is used when `TSL_MUTATION_PLAN` names saved `mutation-enumerate.mjs --json` outputs (comma-separated, matched by `package`). A bad plan returns exit 2 before any run. No confirmations or register entries are passed yet (T-P2-98, T-P2-109).
  - Fixtures: `tests/fixtures/mutation-gate/t-p2-74-area2.json` holds the area2 status counts; the tests expand it into a report, one mutant per line. `small-report.json` is a real-shaped report with one mutant of each status in two files.
- Deviations for the reviewer:
  - (1) Stryker's own break is set to 0 when the step runs it. Otherwise Stryker would still fail on its standard score, and with a non-empty register strict can exceed standard. Run directly, `stryker.config.mjs` still breaks at 80 (its `TSL_STRYKER_BREAK` default is unchanged). I checked that `thresholds.break` accepts 0 in the Stryker 10.1.1 schema and that `mutation-test-report-helper.js` fails only when `score < break`.
  - (2) The step now needs a readable report for every package, not only translate, because every run is scored.
  - (3) `TSL_MUTATION_PLAN` is the "T-P2-94 when given" input of Instruction 1; nothing sets it by default.
  - (4) A registered equivalent leaves the denominator only while it is undetected (D-15 decision 10: "count as undetected unless listed"). T-P2-109 may tighten the entry format. Today an entry is matched by key only.
- Acceptance:
  - [x] area2 counts → standard **88.91**, strict **87.59** (2203/2515): `npx vitest run tests/mutation-gate.test.ts` → exit 0, 43 passed (the tests "the T-P2-74 area2 counts score 88.91 standard and 87.59 strict (2203/2515)" and "the same score when the enumeration (T-P2-94) lists exactly the report's mutants").
  - [x] confirming the time-based timeout → **87.63** (2204/2515): the test "confirming the time-based timeout raises the strict score to 87.63 (2204/2515)".
  - [x] enumerated but absent → undetected: the tests "a mutant enumerated but absent from the report counts as undetected" (11 enumerated, 4 detected → 36.36) and, through the step, "counts a mutant the enumeration lists and the report lacks as missing, and one outside it as extra".
  - [x] step 65 prints both scores and the timeout split. Test: "cites the T-P2-74 area2 fixture as 88.91 standard and 87.59 strict, with 7 hit-limit and 1 time-based timeout". Demo: `node <scratch>/demo-step65.mjs <worktree>` runs `run()` in nightly mode with a fake Stryker run that writes the expanded area2 report for translate and prints:
    - `mutation gate: translate (all sources) exit 0`
    - `mutation gate: translate score: standard 88.91 % (2204/2479), strict full-denominator 87.59 % (2203/2515); denominator: every mutant of the report`
    - `mutation gate: translate timeouts: 7 hit limit (detected), 1 time-based (0 confirmed, detected; the rest undetected)`
    - `mutation gate: translate left out 36 only-static mutant(s) (ignoreStatic, reported as Ignored; undetected in the strict score)`
    - The demo exits with status 0. The same run prints both lines for tsir and front.
  - [ ] `pnpm check` exits 0. §7 exception (a) applies (the diff touches `scripts/**`). The implementer's one full run at aadab238 (rebased on main 8bc33769) exited **0**: `run-check: all steps passed`, `ratchet: 14625 tests, 0 unexpected failure(s), 3 known failure(s) still failing`, `65-mutation ok`, **baseline-only: yes** (only the 3 known `evaluate-decision.differential` tests failed). Load 11.96 at the end. I leave the box for the reviewer's solo §9 step 5 run to tick.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0
  - `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (1 warning: stale tracker, expected on a branch)
  - No generator output can change.
  - `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts` → 3 files, 85 passed.
- Pre-review gate: the diff touches no `packages/<pkg>/`. The one check-step whose input changes is `65-mutation`, run alone with `node --input-type=module -e '…' ./scripts/check-steps/65-mutation.mjs` → exit 0 (`consistent for tsir, front, translate`). `tests/mutation-gate.test.ts` was already in `SPAWNING_TESTS`, and no new test file was added.
- Implementer mutations: 34 mutations, all killed; each was applied alone and `tests/mutation-gate.test.ts` was run. The list gives mutation → killing test.
  - M1/M2 Hit limit never/always → "cites the T-P2-74 area2 fixture …"
  - M3 confirmation ignored → "confirming … 87.63"
  - M4 confirmation for any status → "a confirmation counts only for a time-based Timeout …"
  - M5 missing not counted, M6 extra scored, M14 plan form not read → "counts a mutant the enumeration lists and the report lacks as missing …"
  - M7 register applies to detected, M9 register ignored for missing, M13 string register entries dropped → "an equivalent leaves the denominator only as an entry of the register …"
  - M8 register ignored → "prints the registered equivalents …"
  - M10 duplicate report key allowed → "fails when a report cannot be scored …"
  - M11 duplicate enumeration key allowed → "rejects an enumeration or a report that lists a mutant key twice"
  - M12 empty denominator not null → "an empty report scores n/a and does not break"
  - M15 standard drops NoCoverage → area2 step test
  - M16 standard counts Ignored → "prints both scores … for every run"
  - M17 unknown status counted as killed → "counts a status it does not know (Pending) as other …"
  - S1 `<` → `<=` and S13 static count hidden → "prints both scores … for every run" (strict exactly 80 passes)
  - S2 break removed → "fails a package whose strict score is below the threshold …"
  - S3 null guard removed → "an empty report scores n/a …"
  - S4 Stryker break back to `String(BREAK)` and S5 MUTATE kept on all-sources runs → "runs Stryker with its break threshold at 0 …"
  - S6 unreadable report passes → "fails when a run leaves no readable report …"
  - S7 unscorable report passes → "fails when a report cannot be scored …"
  - S8 plan not applied, S15 missing hidden, S16 extra hidden → the TSL_MUTATION_PLAN missing/extra test
  - S9 format unchecked, S10 package unchecked, S11 two plans allowed, S12 plan error not refused → "rejects an unreadable plan …"
  - S14 failing run passes → "a failing run still fails the step after its scores are printed"
  - S17 equivalent hidden first survived; I added the `scoreLines` test "prints the registered equivalents …", and it now kills S17.
- `git diff --stat main...HEAD`: only touched files (`scripts/check-steps/65-mutation.mjs`, `stryker.config.gate.mjs`, `tests/mutation-gate.test.ts`, `tests/fixtures/mutation-gate/{small-report,t-p2-74-area2}.json`) and this task file. No tracker edits.
- Open: none. Next: T-P2-98 passes `confirmedTimeouts`, T-P2-109 passes `register`, and T-P2-96 and T-P2-66 can call `fullDenominatorScore`.

### 2026-12-03T04:35Z · wf38-rev-T-P2-95 · review → done
- Verdict: **approved (solo)**. §7 exception (a) (the diff touches `scripts/**`), so §9 step 5 is solo: the reviewer ran the full gate once and merges; the merge train does not apply (`train: solo`).
- Step 1 (diff): Deliverables met (`fullDenominatorScore` with the required shape plus `stryker`, step 65 prints both scores and the split for every run and breaks on strict, fixtures and tests). Out of scope respected (no enumerator, confirmation or register work; T-P2-94's `mutantKey` reused). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff --stat main...HEAD` → only touches plus this task file. Deviations judged:
  - (1) Stryker break 0 in step 65: reproduced `TSL_STRYKER_BREAK=0 TSL_STRYKER_PACKAGE=translate` → `thresholds.break: 0`, unset → 80. Not a gate weakening: with an empty register and no confirmations strict ≤ standard on every input (strict's denominator is a superset and its detected set a subset), so breaking on strict is at least as strong; a failed Stryker run still fails the step (killed probe R15). Accepted.
  - (2) Every package needs a readable report: consistent with scoring every run. Accepted.
  - (3) `TSL_MUTATION_PLAN`: opt-in, unset by default; a bad plan exits 2 before any run (reproduced: `TSL_MUTATION_PLAN=nope.json` → exit 2, unreadable). Accepted. Nit for T-P2-66: in `pr` mode a full-package plan would count every unchanged file's mutants as missing; PR-mode selection is out of scope here.
  - (4) Register matched by key, only while undetected: matches D-15 decision 10 wording. Accepted.
  - (5) Import cycle gate ↔ mutation-enumerate: imported each module first in a fresh node (`stryker.config.gate.mjs` → 14 exports, `scripts/mutation-enumerate.mjs` → 21 exports, `stryker.config.mjs` loads); `PACKAGES` is used in mutation-enumerate only inside a function (line 266). Accepted.
- Step 2 (acceptance, re-run from the branch):
  - `npx vitest run tests/mutation-gate.test.ts` → exit 0, 43 passed, including "the T-P2-74 area2 counts score 88.91 standard and 87.59 strict (2203/2515)", "confirming the time-based timeout raises the strict score to 87.63 (2204/2515)", "a mutant enumerated but absent from the report counts as undetected". Arithmetic checked by hand: 2196+36+59+216+8 = 2515; strict (2196+7)/2515 = 87.594; standard 2204/2479 = 88.907; confirmed 2204/2515 = 87.634.
  - Step 65 output, reproduced independently (reviewer script runs `run()` in nightly mode in the worktree with a fake Stryker run writing the expanded area2 report for each package; status 0):
    - `mutation gate: translate score: standard 88.91 % (2204/2479), strict full-denominator 87.59 % (2203/2515); denominator: every mutant of the report`
    - `mutation gate: translate timeouts: 7 hit limit (detected), 1 time-based (0 confirmed, detected; the rest undetected)`
    - `mutation gate: translate left out 36 only-static mutant(s) (ignoreStatic, reported as Ignored; undetected in the strict score)`
    - (same two score lines for tsir and front)
- Step 3 (independent mutations, each applied alone, `npx vitest run tests/mutation-gate.test.ts`): 18 run, 17 killed, 1 survivor.
  - killed: R1 missing loop counts reported keys; R2 extra mutant enters the denominator; R3 standard drops Survived; R4 step breaks on standard instead of strict; R5 any confirmation confirms every time-based Timeout; R6 Hit-limit test by `endsWith`; R7 `{ key }` register entries ignored; R8 enumeration flag forced false in the printed line; R9 stale `TSL_STRYKER_MUTATE` kept on all-sources runs; R10 no `continue` after an unreadable report; R11 standard counts Ignored as valid; R12 Killed undetected under an enumeration; R13 registered missing mutant counted missing; R14 plan package filter removed; R15 non-zero Stryker exit no longer fails; T1 fixture hit-limit count 7→6; T2 fixture Hit-limit reason reworded.
  - survivor: T3 break compare `score.strict < BREAK` → `< BREAK - 1`. The tests pin strict = 80 passing and 70 failing, but no score in [79, 80). Not equivalent; recorded as a nit (a boundary test at e.g. 79.x would kill it). Not a bounce: the implementer's `<` → `<=` mutation is killed and the threshold constant is shared with Stryker's config.
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 642 tasks valid (1 warning: stale tracker, expected on a branch); `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts` → 3 files, 86 passed. No generator output can change.
- Step 5: rebased onto main 8bc33769 (already up to date). R4: no regenerated artifact listed, nothing to regenerate. Pre-review gate: no `packages/<pkg>/` touched; check-step `65-mutation` alone → exit 0 (`consistent for tsir, front, translate`). Full gate once, detached, at 375d8945: `pnpm check` → exit **0**, `run-check: all steps passed`, `ratchet: 14625 tests, 0 unexpected failure(s), 3 known failure(s) still failing`, `65-mutation ok`; the only failures are the 3 known `evaluate-decision.differential` tests. **baseline-only: yes**. Load at start 4.00, at end 5.04.
- Nits (no action required for this task): T3 boundary survivor above; `pr` mode with a full-package `TSL_MUTATION_PLAN` (for T-P2-66).
- train: solo

---
id: T-P2-115
title: "Cold re-run of the emit mutation area (T-P2-76) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: translate
status: in-progress
owner: wf40-impl-T-P2-115
claimed_at: 2026-12-03T06:53:44Z
size: M
priority: normal
depends_on: [T-P2-76, T-P2-95]
human_gate: null
touches:
  - "packages/translate/test/mutation-emit-audit*.test.ts"
  - "packages/translate/test/fixtures/mutation-emit-audit*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-115 — Cold re-run of the emit mutation area (T-P2-76)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

The emit area (T-P2-76): `print.ts`, `program.ts`, `facade.ts`, `translation.ts`, `types.ts`, `oracle.ts`, `externals.ts`, `shapes.ts`, `unions.ts`, `refusal.ts`, `library-args.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-76's cited report **rests on reused incremental results**: 2,268 of its 2,635 results were reused across commits (base c5104ea2 → feecd8a7) while `externals.ts` and `unions.ts` changed, which D-15 Decision 7 does not permit (its reviewer said so). The report (`.reports/tmp/stryker/translate/mutation.json` in the implementer's worktree, re-measured at 9b889867) was in a worktree that has since been removed, so it is also **unverifiable** now. From the handoff counts the reviewer checked (Killed 2,305, Timeout 41 of which 27 `Hit limit reached`, Survived 109, NoCoverage 2, Ignored 178; 2,635 mutants) the strict full-denominator score is **88.50** (standard 95.48).

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-76 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-76's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/translate/test/mutation-emit-audit*.test.ts` (fixtures under `packages/translate/test/fixtures/mutation-emit-audit*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/print.ts,packages/translate/src/program.ts,packages/translate/src/facade.ts,packages/translate/src/translation.ts,packages/translate/src/types.ts,packages/translate/src/oracle.ts,packages/translate/src/externals.ts,packages/translate/src/shapes.ts,packages/translate/src/unions.ts,packages/translate/src/refusal.ts,packages/translate/src/library-args.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 2 to 5 h (T-P2-76's full run took 309 min at concurrency 6). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
2. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals the instrumenter's enumeration of the area's files at the head (T-P2-94's enumerator when it has landed; otherwise a `@stryker-mutator/instrumenter` pass over each file, as T-P2-76's reviewer and T-P2-107 did).
3. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
4. If the strict score is below 80, kill survivors and no-coverage mutants in the new files above (assert behaviour the spec or a model states, not the mutant's text; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 1 to 3 once at the new head.

## Acceptance criteria

- [ ] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [ ] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [ ] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [ ] `npx vitest run packages/translate` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10).
- 14 time-based Timeouts appeared under load in the incremental run; re-confirm any that recur per D-15 Decision 9, otherwise they count as undetected.

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-76's area is rests on reused incremental results and is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

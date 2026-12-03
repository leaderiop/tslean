---
id: T-P2-111
title: "Cold re-run of the tsir package mutation area (T-P2-63) under D-15: strict full-denominator score ≥ 80 at the branch head"
phase: P2
lane: process
status: in-progress
owner: wf41-impl-T-P2-111
claimed_at: 2026-12-03T17:19:10Z
size: S
priority: normal
depends_on: [T-P2-63, T-P2-95]
human_gate: null
touches:
  - "packages/tsir/test/mutation-audit-tsir*.test.ts"
  - "packages/tsir/test/fixtures/mutation-audit-tsir*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-111 — Cold re-run of the tsir package mutation area (T-P2-63)

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> Filed by T-P2-107 (audit of done mutation areas, D-15 "Areas"), instruction 3. Its table is `.reports/tsl/mutation-audit/README.md`.

## Goal

The `@ts-lean/tsir` package (T-P2-63's area: the whole package) reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** narrowed run at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim comes only from an attestation (T-P2-69 for translate, the T-P2-101 runner for tsir).

## Why

T-P2-63's cited report (`.reports/tmp/stryker/tsir/mutation.json`, sha256 215548b1…6826, the reviewer's run on the tree rebased onto d3fa4486 after b85bba8a) was in a worktree that has since been removed, so its sources cannot be checked against their commit: **unverifiable**. From the handoff counts (Killed 6,642, Timeout 22 with no recorded split, Survived 673, NoCoverage 263, RuntimeError 164; 7,764 mutants) the strict full-denominator score is between **85.55** (every Timeout time-based) and **85.83** (every Timeout Hit-limit); Stryker's standard score was 87.68.

D-15 accepts an area only on a cold run at its own head whose sources match the commit, scored with Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants as undetected. T-P2-63 was accepted before D-15 on Stryker's standard score.

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10.
- T-P2-63's handoff log (survivors, equivalence notes, run cost); T-P2-107's table (`.reports/tsl/mutation-audit/README.md`).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`.

## Deliverables

- New in-process test files `packages/tsir/test/mutation-audit-tsir*.test.ts` (fixtures under `packages/tsir/test/fixtures/mutation-audit-tsir*/`) only if the cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the result of checking every `report.files` source and `testFiles` entry byte-equal to `git show <head>:<path>`.

## Instructions

1. On the branch head, run `TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard. Expect about 33 to 35 min at concurrency 4 (T-P2-63's runs). Copy the JSON report to `.tmp/` in the worktree and record its sha256.
2. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals the instrumenter's enumeration of the package at the head (T-P2-94's enumerator when it has landed; otherwise a `@stryker-mutator/instrumenter` pass over each file, as T-P2-76's reviewer and T-P2-107 did).
3. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
4. If the strict score is below 80, kill survivors and no-coverage mutants in the new files above (assert behaviour the spec or a model states, not the mutant's text; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 1 to 3 once at the new head.

## Acceptance criteria

- [ ] the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/Ignored/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256
- [ ] every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)
- [ ] the reviewer cites the cold run's commit and both scores (re-running it, or confirming its sources equal the head's)
- [ ] `npx vitest run packages/tsir` green
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10).
- tsir runs without `ignoreStatic`, so no mutant is Ignored, and the run is a whole-package run (no `TSL_STRYKER_MUTATE`): no cut-spanning mutant can be missing.
- RuntimeError and CompileError mutants are in the denominator and undetected under T-P2-95's formula (detected / every enumerated mutant).
- The catalogue golden `packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json` belongs to T-P2-63's test files; do not edit it here (new files only).

## Out of scope

- The package attestation (T-P2-69, T-P2-101); the ledger (T-P2-96); changing `src` or the Stryker config.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf38-impl-T-P2-107 · created
- Filed by T-P2-107 instruction 3 (PROTOCOL §6 step 5): T-P2-63's area is unverifiable (see Why and `.reports/tsl/mutation-audit/README.md`).

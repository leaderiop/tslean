---
id: T-P6-123
title: "Check-step 89 declares its inputs, so a green result is reused"
phase: P6
lane: process
status: done
owner: wf142-impl-T-P6-123
claimed_at: 2026-12-24T14:13Z
size: S
priority: normal
depends_on: [T-P6-118, T-P6-03b]
human_gate: null
touches:
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-123 — Check-step 89 declares its inputs, so a green result is reused

> **Filed by wf138-impl-T-P6-118.** T-P6-118 names seven steps; the seventh, 89-generality-proofs, is in the touches of T-P6-03b (claimed), so T-P6-118 did not edit it (PROTOCOL §6 step 3(c)).

## Goal
In a local full check, step 89 reuses its last green result when every input it reads is unchanged.

## Why
Step 89 took 59 s in the full check of wf136-train-4 and 24 s alone. T-P6-03b adds a second library to it.

## Read first
- `scripts/check-steps/README.md`, "A step that is not repeated"; `scripts/lib/step-record.mjs`; `scripts/check-steps/88-census-generality-fresh.mjs`

## Instructions
1. Export `inputs` from the step. The system-call trace of T-P6-118 gives, for library A: `TS_LEAN_FILES`, `TSLEAN_FILES`, `fixtures/generality`, `PROOF_ROOT`, both optional lists, and the tool `lean`. Trace the step again when T-P6-03b is on `main`: library B may read more.
2. Add the step to the list `DECLARING` of `tests/step-record.test.ts`.

## Acceptance criteria
- [x] `npx vitest run tests/step-record.test.ts` → exit 0
- [x] A hand-made fault in a proof and one in a library source are each found after a green record
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- An input left out hides a failure: when in doubt, declare the directory.

## Out of scope
- Any other step.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T14:49Z · wf142-impl-T-P6-123 · in-progress → review
- Did: `scripts/check-steps/89-generality-proofs.mjs` exports `inputs`: `TS_LEAN_FILES`, `TSLEAN_FILES`, `lean`, `proof`, `fixtures/generality`; the two shared optional lists, `<Lib>` and `<Lib>.lean` in the root for each row of `LIBRARIES`, `.lake/package-overrides.json`; the tool `lean`. `tests/step-record.test.ts`: the step is in `DECLARING` and has a row in `REQUIRED`. `run()` is unchanged.
- How the inputs were derived: a new trace of the step with both libraries (a `ptrace` tracer: open, stat, access, readlink, execve, every descendant; 25,708 distinct records; warm `.lake`). Every path of the worktree in it is declared, except `.lake/build`, the run's own files in `.tmp`, the `stat` of parent directories and one absent lookup of elan (`leanprover/lean4:4.34.0/bin/lean`).
- **More than the task's list, on purpose:**
  - `lean` and `proof` whole, not `PROOF_ROOT`. The generated workspace requires this repository's package, so a proof can import `TsLeanCorpus` or `TsLeanProofs` modules. None does today, so no trace shows it, and a narrower list would hide a failure from the day one does. This also covers the absent files the audit looks for (`lean/TempoProofs.lean`, `proof/SemverProofs.lean` …).
  - `.lake/package-overrides.json` (absent today): Lake looks for it in this package.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 131 passed
  - Faults, in a second worktree, after a green record made in the first one. Each: the record is not reused → the real step runs → file restored → reused:
    - a false `example` in `TempoProofs.lean` → exit 1
    - a theorem by `sorry` in `SemverProofs.lean` → exit 1, "depends on disallowed axiom sorryAx"
    - `===` → `!==` in `tempo` `sameDay.ts` → exit 1, "build fails in theorem sameDay_run"
    - `a === b ? 0` → `? 1` in `std-semver` `_shared.ts` → exit 1, "build fails in theorem compareNumber_refl"
    - `neg` made the identity in `lean/TsLean/Num.lean` → exit 1, both libraries
    - A first fault for `std-semver`, `a < b ? -1 : 1` → `? 1 : -1`, was not reused either, but the step exits 0 on it: the theorems (reflexive, antisymmetric, NaN) stay true of the reversed order.
  - Lookup only (step not run), each not reused, then reused after the restore: `TempoProofs.lean` and `SemverProofs/` in the root, `lean/TempoProofs.lean`, an edit of `proof/TsLeanProofs/DecisionFold.lean`, of a corpus module and of `packages/translate/src/expr.ts`, a valid `.lake/package-overrides.json`, a new `Generality/C/`
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → the line is left to the reviewer (§9 step 5). Mine, required by §7 exception (a): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed", with `REUSED 89-generality-proofs 0fb672f396e7…`
- Gain: the step took 91 s in the run that made the record; the lookup takes 0.3 s in the same worktree and 0.6 s in another one (a new worktree without `.lake`).
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-lean-seam.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-123` → exit 0. No `packages/*` file in the diff, so no package suite.
- Tree: 9a57d73c686f433f3b1a06569dffe6a81fab2d9f (89f111ffc, the tree of the full check; only this file changed since); base dbb27117f
- Baseline-only: yes (the known failures of `tests/known-failures.json`, nothing else)
- Probes: 12 hand-applied, 12 killed: each entry of `files`, `optional` and `tools` deleted alone (both halves of the `<Lib>` pair too) → "89-generality-proofs declares every path, tool and value it must cover"; `export` taken off `inputs` → "are these".
- Regenerated artifacts: none listed, unchanged. No §8.1 hub held.
- Flakes: none
- Evidence: this entry; commit 89f111ffc
- Deviations: none
- Open:
  - As for the other steps (T-P6-118): a hand-edited build product in `.lake/build` is not an input, nor is the user's `~/.lake/config.toml`; the seven-day limit bounds both.
  - Any change in `packages/*/src` or `lean` runs the step again, so a feature branch still pays for it once per tree.
- Next: review. The record of this tree is in the shared cache, so a full check reuses step 89 unless `TSL_CHECK_FRESH=1` is set.

### 2026-12-24T18:47Z · wf142-rev-T-P6-123 · review → done
- Verdict: approved, merged solo (§7 exception (a), `scripts/**`). §9.2 landed on `main` during this review; the prompt of this wave names §9 and §9.1, not §9.2, so the full check ran before the merge.
- Did: review only; no change to the implementation or to its test.
- Diff: the step's module, `tests/step-record.test.ts` and this file; both trackers untouched; `--touches-diff T-P6-123` → exit 0. The inputs are wider than the task's list (`lean`, `proof`, the names in the root, `.lake/package-overrides.json`): accepted, the task's pitfall asks for it.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts tests/generality-proofs-step.test.ts` → exit 0, 153 passed
  - `node scripts/check-plan.mjs` → exit 0
  - Faults after a green record; for each, the lookup does not reuse it, the real step (`run-check.mjs --step 89-generality-proofs`) exits 1, and the record is reused after the restore:
    - `TempoProofs/Calendar.lean`, a year of 364 days → "build fails in theorem daysInYear_eq"
    - `tempo` `yearDays.ts`, `+ 1` → `+ 2` → "build fails in theorem yearDays_run"
    - `tempo` `tsconfig.ts-lean.json`, `include` narrowed → verify exits 1
    - `packages/front/src/lower/expr.ts`, `"add"` → `"sub"` → "build fails in theorem yearDays_run"
  - `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` on tree 88bf162a1 (base 54ff681c4) → exit 0, "all steps passed"; ratchet: 18649 tests, 0 unexpected failures, 3 known. `STEP 89-generality-proofs 80740`: the step ran there, it was not reused, and its record answered afterwards.
- Independent check of the inputs: a copy holding only the declared files, the step and `scripts/lib/step-record.mjs`, without `.lake` or any optional path → the step passes there, 82 theorems of `TempoProofs` PROVEN. So it needs no undeclared file of the repository.
- After the full check `main` moved several times. After each rebase: typecheck, front hygiene, Lean seam, check-plan, the `--check` of the four generators (goldens, corpus, loop examples, grids), check-steps 71, 88 and 89, `tests/step-record.test.ts`, `tests/generality-proofs-step.test.ts`, `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts` → exit 0; and the whole suite of each package the new commits touched → exit 0 (front 9822, drt 523, tsir 2149, smt 362 passed). The last pass, on `main` 9539f4fe8: `packages/translate` exit 0, 3644 passed.
- Tree of the last pass: 096675981; base 9539f4fe8. Only plan documents changed after it.
- Baseline-only: yes
- Probes: 7 hand-applied, 7 killed. `lean` and `proof` narrowed, only library A's sources, no `TS_LEAN_FILES`, no `TSLEAN_OPTIONAL`, the root names of the first library only, no tool → "89-generality-proofs declares every path, tool and value it must cover"; the step taken off `DECLARING` → "are these". Lookup only: `TempoProofs.lean` in the root, `proof/SemverProofs.lean`, a new `tempo` source, `lakefile.lean`, a stray `Generality/B/Stray.lean`, `fixtures/package.json` and `LAKE_HOME` set → not reused; an unrelated file in the root → reused.
- Regenerated artifacts: none listed, unchanged. No §8.1 hub held.
- Flakes: none
- Evidence: this entry
- Deviations: none
- Open: a hand-edited product in `.lake/build` and `~/.lake/config.toml` stay outside the hash, as for the other steps; the seven-day limit bounds both.
- Next: none.

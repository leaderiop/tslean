---
id: T-P6-227
title: "The depth budget and the `sort()` rows of the reference run describe Lean's elaborator, not the kernel"
phase: P6
lane: translate
status: review
owner: wf185-impl-T-P6-227
claimed_at: 2026-12-26T00:21Z
size: M
priority: normal
depends_on: [T-P6-222, T-P6-232]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/funs.ts"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/String.lean"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/model-run-forms.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/mutation-model-run-exprs.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-numbers.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-400
---

# T-P6-227 — a constant over a list of 40 elements is refused, and Lean computes it

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222, from its probes. Loud: a refusal without need, never a wrong value.

## Goal
The reference run refuses a constant for its size only where Lean's kernel takes too long or fails, and `sort()` has a row.

## Why
Since T-P6-222 the proof of a constant is `by decide +kernel`, not `rfl`. `DEPTH_BUDGET` (250) and the weights `BIND_COST`, `FRAME_COST`, `ELEMENT_COST` and `BUILD_COST` were measured on the elaborator's recursion limit, which the kernel does not have. Measured in one block, whole Lean run, start of 1.5 to 3 s included, on a loaded machine:

| Form | Elements | Estimate | Kernel |
|---|---|---|---|
| `for…of`, `reduce` | 2000 | 16018 | passes |
| `map(f).length` | 2000 | 32027 | passes |
| nested `for…of` | 60 × 60 | 978 | 9.7 s |
| nested `for…of` | 80 × 80 | 1298 | 38 s |
| `new Set([…]).size` | 100 | about 1600 | 8 s |
| `Map#get`, a read of a plain object | 100 | about 1600 | 39 to 42 s |
| `sort()` of numbers | 100 | none | 6 s |
| `sort()` of numbers | 300 | none | 29 s |
| `sort((a, b) => a - b)` | 30 | none | rejected |

So the limit is time, not depth, and it differs by form. `sort()` is refused with the reason that Lean's evaluator does not unfold its merge sort, which the kernel does. The bound of a power, `LEAN_POW_THRESHOLD` (`10^k` with `k` past 256), is the elaborator's too: `floatPast256` of `es-global-functions` is a value for Lean.

## Read first
- `packages/translate/src/model-run.ts`: `DEPTH_BUDGET`, `TEXT_BUDGET`, `Run.note`, `Run.keyed`, `sortDefaultRow`, `LEAN_POW_THRESHOLD`
- `lean/TsLean/Array.lean`: `toSorted`, `sortDefaultStr`; `lean/TsLean/Map.lean`: `set`, `ofEntries`

## Instructions
1. Measure what makes `Map` and `Set` grow faster than their comparisons, and prefer a definition the kernel evaluates in fewer steps to a budget, if no theorem statement changes (amend `touches`).
2. Replace the depth estimate by one of time, measured per form, or show that one budget bounds every form.
3. Give `sort()` and `toSorted()` a row that is Node's order; `sort(cmp)` of two elements or more stays refused unless its definition reduces.
4. Update `KERNEL_COMPUTES` of `constant-initialiser-17.test.ts`, which lists the constants refused without need, to what remains.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows below the limit and a located refusal above it for each form of the table
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rules are killed
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The text limits (`TEXT_LIMIT`, `TEXT_BUDGET`), measured by T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:35Z · wf181-impl-T-P6-227 · todo → todo (plan note: not claimed, draft finished)
- Not claimable for 4 h 30 min: `model-run.ts` was held by T-P6-222, then T-P6-216, then T-P6-232, which claimed it within seconds of the merge of T-P6-216. T-P6-232 is in `depends_on` now. T-P6-228 and T-P6-230 wait for the same file.
- The draft is on the local branch `tsl/T-P6-227-kernel-budget` (worktree `../tsl-T-P6-227`, one commit on 7763e8ef2). NOT merged, NOT reviewed. The claim commit is still to be made. It conflicts with the branch of T-P6-232 in `model-run.ts`, `constant-long-text`, `mutation-model-run-exprs` and `mutation-model-run-stmts`.
- `touches` is the list of files of the draft (estimate miss: `funs.ts`, two library files, twelve test files more).
- Measured (Lean 4.34.0):
  - Lean rejects for heartbeats and for depth, never for time. Time follows heartbeats at about 0.5 s of processor per million, for loops and texts alike, and memory grows with them.
  - `Map` and `Set` grow with the square of their keys, no faster; the constant was high. Equality of two texts took 2.6 million heartbeats a comparison, 0.8 with a tail call along the units.
  - A `for…of`, a `reduce` and a search do not nest (22000 elements pass). `map` and `filter` do (4000 pass, 4500 fail), and so do operations put off on a value nobody reads (1600 appends pass, 1800 fail).
  - The kernel evaluates equal terms once: a list with a period hides its cost, so the table of *Why* above is not a base for a budget.
- Draft: one count of work (500000 steps, 65 % of the heartbeats of a declaration) and one of depth (5600); every form at its exact limit is accepted by Lean, the closest at 105 of 200 million heartbeats. `sort()`, `toSorted()` and both with a comparator have rows, after the merge sorts of `Array.lean` were made structural (`stableSort_eq` proves the former one; no statement changes). The power threshold is gone. `KERNEL_COMPUTES` is gone, nothing was left in it.
- Run on the draft: its task tests and 14 neighbouring files, `tests/vitest-projects.test.ts` → 955 passed, after the rebase; the five `gen-* --check` → exit 0 and 66 affected files (5 tests red then, fixed since) before it; 76 hand-applied mutants, each killed or its line deleted.
- Left for the claim: the CCR number (`CCR-EL-XXX` in the spec files), the digest and `.reports/tsl/verify/report.json` (new library declarations), check-steps, the source guards, and the rows T-P6-232 adds to the changed test files.
- Filed: T-P6-256 (a long list literal in a pure constant). The draft also does Instruction 1 of T-P6-236: texts of 8000 units pass in each of five forms.

### 2026-12-26T01:06Z · wf185-impl-T-P6-227 · in-progress → review
- Did: the draft of the entry above, rebased over T-P6-232 and onto `main`, as one commit (CCR-EL-400). What the draft measured and decided is unchanged.
- Merged with T-P6-232 in `model-run.ts` (read these hunks first):
  - `ev` judges what is claimed of a value, `value` counts it, `evaluated` computes it. A cast takes its argument through `value`, so the argument is counted and not judged twice.
  - A `let` keeps T-P6-232's held type and this task's put-off depth. A spread puts its operation off before its tags are checked.
  - `constant-kernel-budget.test.ts` declares its record types and holds each node once: a run enumerates the flows of its declaration since T-P6-232.
- Probed for this merge (Lean 4.34.0): what a list converted or cast where it lands costs, which the run does not count by itself. Number lists taken as `(number | string)[]` or `(number | undefined)[]` (1000, 4000, 20000 elements) and record lists taken to fewer fields or cast to a tagged record (500, 1500, 3000): every one below its estimate, the closest at 48 % of it with distinct elements (`for…of` over 4000 converted numbers, 30 of 61 million heartbeats). The lists past 4000 numbers and 500 records repeat their elements, so they say less about cost: they show that the depth does not grow.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, real Lean included, in the run of 12 files below. Red before the fix: with `model-run.ts` and `funs.ts` of `main`, the translator refuses 18 constants of `input.ts` (`looped`, `nested`, `numberSet`, `sortedNumbers`, …), and none with this change.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - Mutants → 82 applied on the merged tree, 82 killed. The first run left 5 alive, all among the 6 added for the merged lines (the depth put off by a spread update, a spread merge, a `let` and an argument; the count of a cast's argument); 5 rows added, one or more for each. The list is `muts.tsv` in the draft directory plus those 6.
  - `node spec/scripts/check-registries.mjs`, `check-links.mjs`, `check-ccr.mjs` → exit 0 (final tree)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Final tree: `pnpm typecheck:packages` → exit 0; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-tokens` with `--check` → exit 0; 12 test files (598 tests: the task's, nine neighbours, `vitest-projects`, `mutation-guard-census`) → exit 0.
- Before the last rebase (it brought T-P6-253 and plan commits; five test rows were added since): 68 affected files → 2006 passed; 13 guard files and `vitest-projects` → 246 passed; `packages/cli/test/verify.test.ts` → 22 passed; the 17 static steps of §9.2 → exit 3, all ok; steps 49, 50, 51, 52, 53, 71-census, 73, 75, 76, 78, 80-lake-oracle, 80-drt-pr, 81, 88, 89, 90 → ok (78 first failed when my own time limit of 590 s killed the run; alone → ok); `gen-lean-grids --check`, `check-front-hygiene`, `check-lean-axioms.mjs TsLean`, `check-plan`, `check-plan --touches-diff` → exit 0.
- Digest: only `bytes` and `sha256` of the report move. The claims part is equal to `main`'s. In the report, the kernel replays 2879 declarations where it replayed 2852, and two theorems no longer rest on `Quot.sound`.
- Hubs: none held.
- Deviations: no whole package suite and no full check (§9.2). `touches` past the filing is an estimate miss (see the entry above).
- Open: T-P6-256 (a long list literal in a pure constant). T-P6-236 keeps the text limit of 1200 bytes, which is the translator's.

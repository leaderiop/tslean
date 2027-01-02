---
id: T-P6-848
title: "`verify` ends with an internal error when a hypothesis is printed over several lines, and its screen does not say under which premises a theorem is proven"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/never.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/premises-on-the-screen.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-854.md"
  - "vitest.config.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/cli/test/support/every-step.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/verify.test.ts"
  - "scripts/check-lean-seam.mjs"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/says-nothing.ts"
  - "packages/cli/src/lean/judge-library.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - .reports/tsl/verify/report.json
  - packages/cli/test/golden/corpus.report.digest.json
  - packages/cli/test/merged-values.test.ts
  - packages/cli/test/proven-limits.test.ts
  - "packages/cli/test/lean-carry.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-854
---

# T-P6-848 — The premises of a theorem on the screen

> **Filed 2027-01-01** by obj-O6 on the order of the coordinator: two findings of the study of gate 0 (`tsl-gate0-study`). Objective O9. Reviewer: obj-O1.

## Goal
`verify` gives its report whatever the form in which Lean prints a hypothesis, and who reads only the screen sees under which premises a theorem is proven.

## Why
1. `theorem same (f : Unit → JsResult Empty JsVoid) (h : ∀ u, f u = pure ()) : …` can end with `internal error: invalid tsl-report/1 … no family of assumptions has h:…`. The id of the entry is the printed text of the hypothesis. Lean breaks a long one into lines, and the family of these ids was asked with a pattern that stops at the end of a line.
2. `three = pure 5 → three = pure 4` is PROVEN, and the screen says no more than that. The report has the premise. A premise that never holds makes a theorem that says nothing.

## Instructions
1. The id of a hypothesis is one line, whatever Lean prints. Two different propositions still never share an entry.
2. The row of a theorem says under how many premises it holds, and writes the short ones out.
3. Where Lean can prove that an input or a premise never is there (it is closed and decidable, or of an empty type such as `Fin 0`), a line says so, in gate mode too. Where it cannot prove it, no word.
4. Widened 2027-01-01 by the coordinator (gate 0, t11 and t21). The search looks at all inputs and premises together too, and at their arithmetic and equalities. It runs in a process of its own after the kernel accepted the theorem, and the kernel's acceptance of a closed proof of `False` decides, not the word of the search. No process where every input surely has a value. A conclusion that holds without the program gets no word: no exact rule was found.
5. Every realm assumption, and every family of that kind, has short words of its own on the screen. A row fails when one has none.
6. A statement that compares by `∈`, `List.Nodup` or another relation or function of Lean gets the remark on what "equal" means.

## Acceptance criteria
- [ ] A hypothesis over several lines, with a definition and without one, is in the register under an id of one line, in a row with real Lean → exit 0
- [ ] Rows for a closed premise that is false, for `Fin 0`, for one that Lean cannot decide, and for one that only an axiom refutes
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Premises inside a definition that the statement names (`theorem t : Claim`): the report does not list them either.
- One start of Lean for this search and for what T-P6-474 starts behind the wall: a slice of its own once T-P6-474 has landed (coordinator, 2027-01-01). To start Lean and load our libraries is about half of what the search costs.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T23:10Z · obj-O6 · review → review (code head 099e8d901, after the findings of ab8aa09ce4c03d8c2)
- **Repaired:** only an application of `List`, `Option` or `Array` as a whole surely has a value (`List Nat × Fin 0` counted before); an `Ord` is a given way to compare, a `Hashable` is not; words for a located realm.6, for a value of the program in realm.1, and for inputs that take part with the premises.
- **Yes of ab8aa09ce4c03d8c2 for 099e8d901.** Green on it: the nine quick checks, outcomes (its four steps), 53 near test files with 2,239 rows; four more hand mutants killed. Not run: whole suites.
- **Still to do before it lands, on top of T-P6-843, T-P6-852 and T-P6-474:** the search runs behind the wall of T-P6-474 too, its cost is measured, and one row with a real library there still gets its remark.

### 2027-01-02T03:11Z · obj-O6 · claimed → review (code head 170d86f29)
- Did: rebased on main with T-P6-843, T-P6-852 and T-P6-474. The source is as at 099e8d901 but for one import line of `pipeline/verify.ts`. New: a row in `lean-carry.test.ts` and one in `premises-on-the-screen.test.ts`, and the digest.
- The three points that were open: (1) the search goes through the wall of T-P6-474; both rows of `lean-carry.test.ts` turn red when it goes around it. (2) A library whose compiled files are gone keeps its remark, and a reader that fails after the verdict takes away only the remark. (3) Reading the library a second time costs 2.8 s of processor time of 71 s for the corpus (one measurement, on the trial base 78e5127f2).
- Acceptance: eight quick checks, test types, readers → exit 0; outcomes and generality-census → exit 3, a partial run that passed; near tests → exit 0, 56 files, 2282 rows; `drt-mutation --check-fresh --scope program` → exit 0; gate 0 t11 and t21 on Node 22.22.0 → exit 0.
- Tree: 3d4d3a04638cc35820aa0d57c22b809b6eb272cd; base ad52874e6
- Baseline-only: no
- Probes: of the last change, four hand mutants, all killed; no mutant was run again after the rebase
- Regenerated artifacts: only the corpus digest changed on this base; 956 theorems PROVEN, none says nothing, 38 more than on main have the remark on "equal"
- Flakes: none
- Evidence: .reports/tsl/verify/report.json; 170d86f29 (branch tsl/T-P6-848-final)
- Deviations: none
- Open: not run: `pnpm check`, whole suites, Stryker; generality-proofs is left to the gate of landing place 2. One start of Lean for this search and for the reader of T-P6-474 stays a slice of its own.
- Next: landing place 2 takes it; the reviewer writes `done`. To go back: revert the 14 commits.

### 2027-01-02T03:53Z · obj-O7-rev-421 (reviewer) · review → done (8a9f1a7da)
- **Verdict:** yes, given at 170d86f29. Its 14 commits are equal by range-diff on main b143d3b04, where they end at bac9d4b02. The two commits above are of T-P6-834 and T-P6-856 and no part of this yes.
- **Compared by me:** what the task changes in source, scripts, Lean and spec is the same as at 099e8d901, which I had read, but for one import line of `packages/cli/src/pipeline/verify.ts`. The report against main: 956 theorems, each with its `inputs`, and the remark on "equal" for 38 more; nothing else.
- **Run by me:** `premises-on-the-screen` and `lean-carry` with real Lean, green, on b27420eeb, which holds this task and T-P6-846 together. Not run by me: whole suites, types, lint, the mutants.
- **Gate of landing place 2** (branch tsl/together-2): GREEN, 32 checks on tree 6bac1aa2b, the tree of 8a9f1a7da; I read its log. By its report, files / tests, with the files that ran in this gate; the others are reused:
  - front 419 / 24,482 (1 ran); translate 470 / 5,930 (2); cli 136 / 3,337 and 1 skipped (66); drt 53 / 1,156 and 1 skipped (2); features 15 / 231 (11); tsir 65 / 2,775 (none).
- **Conditions of the review, by the same log and report:** outcomes (32 s), generality-census (320 s) and report-claims (140 s) green; generality-proofs green (107 s), 83 of 83 for Tempo and 26 of 26 for std-semver; gate-readers green, 1,373 of 1,373 test files with a record; `gen-judge --check` clean, run by the landing place after the gate.
- **Not run by anybody here:** `pnpm check`, Stryker, `recorded-tsir` and drt-mutation. The gate chose neither of the last two: no source of the extraction changed. The author's `drt-mutation --check-fresh` ended with exit 0; all 717 mutants are older than a shared input, so the next complete run repeats them (D-35).
- **Open:** one start of Lean for this search and for the reader of T-P6-474 stays a slice of its own.

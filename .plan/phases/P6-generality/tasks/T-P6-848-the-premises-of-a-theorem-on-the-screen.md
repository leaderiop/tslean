---
id: T-P6-848
title: "`verify` ends with an internal error when a hypothesis is printed over several lines, and its screen does not say under which premises a theorem is proven"
phase: P6
lane: front
status: review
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

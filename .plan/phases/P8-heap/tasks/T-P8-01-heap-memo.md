---
id: T-P8-01
title: "Research memo: Tier-2 heap model options"
phase: P8
lane: lean
status: done
owner: wf196-impl-T-P8-01
claimed_at: 2026-12-26T16:13:59Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/reports/P8-heap-memo.md"
  - ".plan/reports/P8-heap-memo/**"
kpis: []
adrs: []
evidence: []
---

# T-P8-01 — Research memo: Tier-2 heap model options

> **Status:** `done` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** nothing (see the last log entry)
> **Unblocks:** [T-P8-02](T-P8-02-heap-prototype.md)

## Goal

A memo compares heap-model options for ts-lean: a `StateT Heap` explicit-reference model with frame lemmas; separation-logic frameworks available in Lean 4; Aeneas's separation-logic direction; Strata Laurel's heap parameterization; Gillian-JS/JaVerT as a JS precedent. It gives proof-effort estimates and a recommendation.

## Why

Refusals from P3 bound TSL-C3 on real code. This is the path to the next coverage tier, and it needs research before planning.

## Read first

- [07 §3 Tier 2](../../../../.research/07-aeneas-for-typescript.md)
- Aeneas README (separation logic plans)
- Strata `Laurel` heap passes
- the P3 refusal statistics from the census

## Deliverables

- the memo

## Instructions

1. Quantify: how many census refusals are TSL-E3xx (heap-related)?

## Acceptance criteria

- [x] the memo exists, with a recommendation and effort ranges
- [x] (deferred to the sentinel (§9.2)) `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- Implementation

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` −= T-P3-EXIT: that exit waits for the deferred mutation runs (D-21), and every P3 task this memo reads is done. `priority` critical-path: P12 waits for it.
- The go decision is taken (D-31, H-20): a heap per type that needs it, never for all code. The memo compares how, not whether. Start from report sections 3.1 and 4.2 and the study's notes on mutation, and test the border theorem on a nested object first.

### 2026-12-26T16:44Z · wf196-impl-T-P8-01 · in-progress → review
- Did: `.plan/reports/P8-heap-memo.md` and its Lean experiments in `.plan/reports/P8-heap-memo/`. Recommendation: the typed heap of ADR-EL-020, one store per class in a record, one counter, a sealed tree map as the store, a border theorem that names its hypothesis that the parts are different objects. No separation logic now.
- The border theorem was tested first on a nested object, as the amendment asks, then on a `Map` of objects: both proved.
- Instruction 1: 15 of 286 refused declarations of the scored libraries have a `TSL-E3xx` code, and none of them needs a heap; 129 of 525 need one behind an earlier refusal (memo section 2).
- Acceptance:
  - the memo has a recommendation (section 1) and effort ranges (section 6): read, no command.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2). Not run; the box stays open.
- Commands:
  - the block of memo section 9 without its last line, from an empty work directory → exit 0; no `sorry`; `#print axioms` shows only `propext`, `Classical.choice`, `Quot.sound`
  - `python3 .plan/reports/P8-heap-memo/scale.py <dir>` → all 36 programs proved, the times of section 4
  - a Node script with the same programs → the answers the theorems state
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P8-01` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `npx vitest run tests/check-plan.test.ts tests/suite-record.test.ts` → exit 0
- Not applicable: package suites, generators and implementer mutations (no source, generator input or guard changed). In place of a mutant, `shared_parts` and `open_heap` prove that the two main hypotheses cannot be dropped.
- Deviations: `touches` was extended by the experiment directory (plan commit 223c82d75). The same commit put what the memo found into T-P8-02, T-P12-01, T-P12-02 and T-P12-03, because each is a condition for their work.
- No accepted program changes. No CCR: `spec/` is untouched. ADR-EL-020 lists two clauses of the heap invariant and needs a third; T-P12-02 carries it.
- Baseline-only: not known, no full check was run.
- Next: T-P8-02.

### 2026-12-26T16:51Z · wf196-rev-T-P8-01 · review → in-progress (changes requested)
- Verdict: the recommendation holds and every printed theorem is confirmed. Two parts of the evidence do not carry what the memo says about them.
- [x] **1. Section 4 compares boxed fields unfairly, and its conclusion about them is false.** In `scale.py`, R, F and S use the sealed `HeapMemo.Store`; B uses a bare function `Nat → Fld → Option Val`, the store that the same section rejects. With a sealed store for B (opaque read and write, one `look_put` rule on address and field, stated as an axiom in this probe, `.tmp/rev/scaleB.py`), all proofs pass and B is faster than R in every row tried. Seconds, R against B: 1,10: 0.29/0.15; 5,20: 1.00/0.69; 20,20: 0.85/0.74; 5,40: 4.08/3.20. The unchanged script on the same machine gives 4.21/9.89 for 5,40.
  - Give B a sealed store with a proved rule, measure all rows again, and correct the table.
  - Every class has one field. Add a row where classes have several fields: there a boxed heap pays one step per field, and that is not measured.
  - Correct the two sentences that rest on it: "The record wins or ties with several classes" (section 4) and "section 4 shows no gain in proof time" (option D, section 3). If boxes stay faster, the reasons against them are the type test at each read and the lost typing; say so.
- [x] **2. The border theorem for a `Map` of objects cannot be used by a caller.** `Registry.border` says nothing about other `Reg` objects, about `next`, or about where a new part comes from. After `bump(a, s)` a caller cannot show that a second registry `b` still has its `Rep`, or that the two are still apart. `Nested.lean` has `shiftBoth_border` for this; the `Map` case, one of the two open cases, has nothing, and section 6 calls it "done here in draft".
  - Add three clauses: `h.next ≤ h'.next`; `∀ b, b ≠ a.addr → h'.regs b = h.regs b`; and each address in `m'` is in `m` or is `≥ h.next`. Add the caller theorem for two registries.
  - It is provable: the reviewer's version (`bumpBoth_border`, standard axioms only) is in `.tmp/rev/RegP.lean` of this worktree, 27 lines more than `Registry.lean`.
  - Put the general rule in section 5: a border theorem of a method that allocates needs these clauses, because "every address outside the parts is unchanged" is not enough once parts can be added. Update the line counts, and tell T-P12-02 (plan commit).
- Acceptance re-run: the memo has a recommendation and effort ranges, read. `pnpm check`: not run (§9.2), box open.
- Confirmed:
  - block of section 9 → every file exits 0, standard axioms only, no `sorry`; `Run.lean` at 4,000 objects: 16.4 s against 96 ms
  - fresh `ts-lean extract --json` on the three libraries → 286 refused, 15 with a `TSL-E3xx` code, split as in section 2, none with another code; `qadi.json` → 539 refused, 20 (11, 5, 4)
  - 16, 129, 121 and 0 of 525 → same as row M-C of the study
  - Node → the stated answers for `shared_parts`, `bump`, `reverse`, the cycle, zod's contexts, E303, E304, E307
  - the quoted statements about Aeneas, Laurel and Gillian-JS → on their pages today
  - `check-plan`, `--touches-diff T-P8-01`, `check-front-hygiene`, `vitest run tests/check-plan.test.ts tests/suite-record.test.ts` → exit 0; tracker diff empty
- Probes: 14 mutants of programs, pure versions, hypotheses and stated answers in the six proof files, 14 killed. Three of them (`d2`, `d4` in `Nested`, `ne` in `Vc`) die because the proof names the hypothesis, which alone does not show that it is needed.
- Baseline-only: not known, no full check was run.
- Deviations: 1 (`touches` extended before use, commit 223c82d75) accepted; 2 (third clause carried by T-P12-02) accepted; 3 (no gate compiles the files) accepted, the memo says so; 4 (no implementer mutations) accepted, no source changed; 5 (external tools not run) accepted, the memo says so.
- Next: the implementer fixes 1 and 2. The next review repeats only what they change, then the pre-merge gate, which was not run.

### 2026-12-26T17:07Z · wf196-impl-T-P8-01 · in-progress → review (both findings fixed)
- **Finding 1, boxed fields.** In `scale.py` form B now has a sealed tree map from address and field to a box, and its rule `Boxes.look_put` is proved (no axiom of ours). The script has two new parameters, K fields for each class and T of them written, and six rows with K = 4 or 8. It runs the forms in turn, best of 3, and exits 1 if a proof fails.
  - All 15 rows were measured again. With one field boxes are faster or equal, as the review found; with several fields they are slower than the record in all six rows (8 to 52 %).
  - Memo: new table and conclusions in section 4. The two false sentences are gone. Option D and section 4 now argue for the record from the type test at each read and the lost typing, and say that proof time does not decide it.
- **Finding 2, `Map` of objects.** `Registry.border` now returns a `Frame` with the three missing clauses. `Frame.keep` gives a caller its other registry back, still apart; `Frame.trans` joins two frames. `bumpBoth_border` is the caller with two registries. Beyond the review's version, it also proves that the two are still apart after the call and returns its own frame, because it allocates too.
  - Memo: the general rule is rule 6 of section 5 and condition 5 of section 1; line counts updated in sections 5 and 6.
  - Neighbour with the same gap: `knot` in `Linked.lean` allocates, and its theorem said nothing about older nodes or the counter. Both added. `incAll`, `reverse`, `shift` and `addIssue` do not allocate and already say what they leave unchanged.
  - T-P12-02 told: plan commit d353b0c11.
- Commands:
  - the block of memo section 9 without its last line, from an empty work directory → exit 0; no `sorry`; standard axioms only
  - `python3 .plan/reports/P8-heap-memo/scale.py <dir>` → exit 0, all 60 programs proved
  - `#print axioms` on `Boxes.look_put` and on the theorem of form B (5, 10, 4, 4) → standard axioms only
  - a scratch theorem with three registries and four calls, proved from `Frame.keep` and `bumpBoth_border` alone → exit 0, standard axioms only
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P8-01` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - `npx vitest run tests/check-plan.test.ts tests/suite-record.test.ts` → exit 0, 323 tests
- Mutations (the file no longer compiles = killed), 6 of 6 killed: counter strictly grows; `regs` without its exception; a new part strictly above the counter; the pure version starts at 2; `bumpBoth_border` without `Apart`; the box rule ignores the field. The fifth dies because the proof names the hypothesis, which alone does not show that it is needed.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Not run; the box stays open.
- Not applicable: package suites and generators (no source or generator input changed).
- Deviations: none. `touches` unchanged.
- Baseline-only: not known, no full check was run.
- Next: the reviewer.

### 2026-12-26T17:15Z · wf196-rev-T-P8-01 · review → done (approved)
- Verdict: approved. Both findings are closed. The recommendation holds.
- Corrected by the reviewer (wording only, memo section 4): my own run of `scale.py` did not repeat "slower in all six rows with several fields". With one write the difference goes both ways (6 % faster to 43 % slower over the two runs); with all fields written boxes are slower in both runs (7 to 52 %). The three ranges now cover both runs. The table is the implementer's run. No conclusion changes.
- Commands:
  - block of memo section 9 from an empty work directory → every file exits 0, no `sorry`, standard axioms only; 4,000 objects: 9.6 s against 65 ms
  - `python3 .plan/reports/P8-heap-memo/scale.py <dir>` → exit 0, all 60 programs proved. Seconds, record against boxes, one field: 0.08/0.08, 0.31/0.20, 1.16/0.72, 0.10/0.07, 0.26/0.20, 0.94/0.86, 0.10/0.09, 0.95/0.68, 3.72/3.60; several: 0.34/0.32, 1.15/1.42, 0.43/0.48, 3.27/4.31, 1.24/1.19, 4.45/4.77
  - `#print axioms` on `Boxes.look_put` and the theorem of form B (5, 10, 4, 4) → standard axioms only
- Probes:
  - a caller that bumps one registry twice while a second one stays, proved from `border` and `Frame.keep` alone → exit 0, standard axioms only
  - two registries that hold one counter: the heap gives 7, the pure version 6. So the hypothesis `Apart` of `bumpBoth_border` is needed, which the implementer's mutant could not show
- Mutations: 17 of 17 killed. Fourteen in `Registry.lean` and `Linked.lean` (each clause of `Frame`, both hypotheses of its callers, the pure results, the joined lists of `Frame.trans`, both new clauses of `knot_spec`), three in the box store (address ignored, other reads lost, two fields with one number). Most die because the proof no longer fits, which alone does not show that the mutated statement is false.
- Pre-merge gate, on the branch rebased onto 8607ed126:
  - `node scripts/check-plan.mjs`, `--touches-diff T-P8-01`, `node scripts/check-front-hygiene.mjs`, `pnpm typecheck:packages` → exit 0; tracker diff empty
  - the static steps of §9.2 rule 3 → exit 3, their pass
  - every source guard, the eight test files the wave names, `tests/check-plan.test.ts` and `tests/suite-record.test.ts` → exit 0, 24 files, 902 tests
- Not applicable: package suites and R4 (no package, generator input or regenerated artifact in the diff).
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Not run.
- Deviations: none claimed, none found.
- Baseline-only: not known, no full check was run.
- Next: T-P8-02.

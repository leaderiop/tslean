---
id: T-P6-469
title: "A reader of the report sees what a PROVEN does not cover: a caller that passes other values than the declared types, a function that Node never confirmed, and an instance of the proof library that the statement does not show"
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2026-12-28T05:01Z
size: M
priority: normal
depends_on: [T-P6-465]
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/node-comparison.ts"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-496
---

# T-P6-469 — What a PROVEN does not cover

> **Filed 2026-12-28T04:08Z under PROTOCOL §16** by obj-O2, on the coordinator's order, from T-P6-465 (point 4 of its second list).

> **Taken over and widened 2026-12-28T05:01Z** by obj-O9, on the coordinator's order: parts A and B are new, part C is the task as it was filed.

## Goal
**A. The caller.** A theorem holds for callers that pass values of the declared types. The report says so by name, only where a function can be reached from outside. First a trial shows whether it is silent today.
**B. The evidence of "cannot stop".** Where no comparison with Node was made of a function, its row says so and why.
**C. The statement.** A reader of a PROVEN statement sees every meaning that the proof library, and not Lean or the translated program, gave to it.

**D. The names.** A name in a statement is what Lean's parser reads back from the printed text; any other name is a finding.

## Why
T-P6-465 prints a statement with Lean's own notation. Lean's notation leaves out instances and coercions. A library that declares `instance : LE Nat := ⟨fun _ _ => True⟩` proves `f n ≤ 5` for every `f`, and the report shows the text of the true claim. `OfNat`, `HAdd`, `BEq`, `Coe` and implicit arguments hide the same way.


The review of T-P6-465 found a definition of the name `False      »`, equal to `True`: `P.raw : False      »` was PROVEN (added by the coordinator, 2026-12-28; names that read back and still deceive are T-P6-473).

## Read first
- `packages/cli/src/lean/introspect.ts`; `spec/components/013-tsl-report.md` §3 *What a proof library can change*

## Instructions
0. No new wording weakens an entry that is there today. Built on T-P6-465 (37c416ab2).
1. The introspection lists, for each theorem, the constants declared in the proof library that its type contains and that the printed text does not have by name.
2. The report carries the list, and the text summary prints it under the theorem. A theorem with none has no new line.
3. Decide with the corpus proofs whether instances of `TsLean` belong there too, and say why.

## Acceptance criteria
- [ ] A: the trial (program, theorem, result in Node, report) is in the handoff; its rows are red before the change
- [ ] B: a row for a function that is not exported, one without a codec, and one that was compared
- [ ] Rows with a real `verify`: a library's `LE Nat`, `OfNat Nat 5`, `HAdd`, a coercion, an implicit argument; and a library with none of them
- [ ] D: the row of the review, a bound variable, a field and a namespace with such a name; honest names of every kind stay without a finding
- [ ] The paragraph of the spec that says it is not covered is replaced
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

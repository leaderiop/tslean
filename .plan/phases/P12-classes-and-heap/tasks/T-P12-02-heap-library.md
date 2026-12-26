---
id: T-P12-02
title: "A typed heap in Lean: one map per class, addresses as identity, and a border theorem to the pure version"
phase: P12
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P8-02, T-P10-01, T-P11-01]
human_gate: null
touches:
  - "lean/TsLean/Heap.lean"
  - "lean/TsLean/HeapBorder.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/Heap.lean"
  - "spec/components/003-lean-core-library.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-02 — A typed heap in Lean: one map per class, addresses as identity, and a border theorem to the pure version

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Heap functions have rules, and pure code never sees the heap.

## Why
A 65-line experiment connected a flat object with its pure version; a nested one was not tried.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step C
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Spec.lean`

## Instructions
1. New, read, write, and what a write does not change.
2. The border theorem for one nested class and one `Map` of objects, first: if it fails, stop and return to the memo of T-P8-01.
3. `===` is equality of addresses, and it replaces the unknown bit for these types. An address is unique in the whole heap, not only in the map of its class: one counter serves all maps (ADR-EL-020 section 2). Prove that allocation keeps this.

## Acceptance criteria
- [ ] both border theorems are proved with standard axioms
- [ ] the pure code of the corpus does not change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:39Z · wf196-impl-T-P8-01 · plan amendment (PROTOCOL §6.3)
- From the memo of T-P8-01 (`.plan/reports/P8-heap-memo.md`, on `main` when that task is done).
- The invariant of a reachable heap needs a third clause beside the two of ADR-EL-020: every address inside a held object is held. Without it a method that Node runs "leaves the model" on a heap no program reaches (memo experiment 1). Prove that allocation and a write keep it.
- The border theorem has a hypothesis that the parts of the tree are different objects; without it the statement is false. It is part of the printed claim, never a silent note.
- The store of a class is sealed over `Std.ExtTreeMap`, not a function: 4000 objects took 24 s against 0.1 s when run.

### 2026-12-26T16:58Z · wf196-impl-T-P8-01 · plan amendment (PROTOCOL §6.3)
- From the review of T-P8-01 (memo section 5, rule 6, and experiment 2).
- "What is outside the parts is unchanged" is not enough for a method that allocates, because its object can get new parts. Its border theorem also says: the counter does not go down; in every other store, only the objects it worked on changed; every part it has now is an old part or a new address.
- With these clauses a caller keeps a second object of the same class and knows that the two are still apart. `Frame`, `Frame.keep`, `Frame.trans` and `bumpBoth_border` in `.plan/reports/P8-heap-memo/Registry.lean` prove it for two registries. The library needs the same three pieces for any class.

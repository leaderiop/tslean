---
id: T-P6-327
title: "An interface with a string index signature, and a generic function that calls itself are refused"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T15:58Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/package-types.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/mutation-mono.test.ts"
  - "packages/front/test/fixtures/mono-defaults/input.ts"
  - "packages/front/test/fixtures/mutation-mono/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/fixtures/panic-visible-calls/overloads/**"
  - "packages/front/test/values-of-an-instance.test.ts"
  - "packages/front/test/nonnull-type-parameter.test.ts"
  - "packages/front/test/fixtures/nonnull-type-parameter/input.ts"
  - "vitest.config.ts"
  - "packages/front/test/fixtures/mono-faults/input.ts"
  - "packages/front/test/record-keys-and-index-signatures.test.ts"
  - "packages/front/test/fixtures/record-keys-and-index-signatures/**"
  - "packages/translate/test/record-keys-and-index-signatures.test.ts"
  - "packages/translate/test/fixtures/record-keys-and-index-signatures/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-789.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-789
---

# T-P6-327 — An interface with a string index signature, and a generic function that calls itself are refused

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The two forms extract like their accepted twins.

## Why
`Object.entries(r)` of the same value is accepted, `keys`, `values` and `hasOwn` are not (E305). `interface D { [k: string]: T }` gives "numeric index signature" while the same `type` works (E104). `size<T>(xs: T[])` that calls itself at the same `T` is ordinary recursion, not polymorphic recursion (E122).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/expr.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/types/collect.ts`
- `packages/front/src/mono.ts`

## Instructions
1. (`keys`, `values` and `hasOwn` of a dictionary are T-P6-786 since 2026-12-31.)
2. Map the interface form as the type form; keep the message for a real numeric signature.
3. E122 only when a recursive call changes the type arguments without end.

## Acceptance criteria
- [ ] the forms equal Node, also for a dictionary with integer-like keys
- [ ] `npx vitest run packages/front/test/record-keys-and-index-signatures.test.ts packages/translate/test/record-keys-and-index-signatures.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/member-sources.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T15:58Z · obj-O7 · claimed
- `touches` narrowed to the files of instructions 2 and 3, which nobody holds.
- Instruction 1 (`keys`, `values`, `hasOwn`) waits: it needs new forms in the hub `forms.ts`, which T-P6-328 and T-P6-766 hold (the cap of PROTOCOL §8.1), and `table.ts` and component 015, which T-P6-328 holds. Its files come in by an amendment when they are free.

### 2026-12-31T16:27Z · obj-O7 · plan amendment
- `touches` += three test files and two of their programs: they pin that a generic which calls itself at the same type arguments is refused.

### 2026-12-31T16:47Z · obj-O7 · plan amendment (allowed by the coordinator)
- Split: instruction 1 is T-P6-786, which depends on T-P6-328, and gate 1 (T-P6-332) depends on it. The two other forms do not wait for it.
- `touches` += `lower-panic-sweep.ts`, which T-P6-312, T-P6-537 and T-P6-785 hold too: a self-call asks the checker five questions that the sweep of `mono-defaults` did not list. They rebase over it.

### 2026-12-31T18:08Z · obj-O7 · plan amendment (allowed by the coordinator)
- `touches` has two more paths, `lower-panic.test.ts` and `fixtures/mono-faults/input.ts`: each new `certain` of `mono.ts` needs a named kill or an argued entry there. T-P6-785 has the first file too, and rebases over this.

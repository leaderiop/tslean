---
id: T-CHK-10
title: "Decode the binding kind of a `for…of` head: `var` is TSL-E231, a mutable `let` head is modelled or refused"
phase: CHK
lane: front
status: claimed
owner: claude-impl-chk10
claimed_at: 2026-10-04T07:16:51Z
size: S
priority: critical-path
depends_on: [T-CHK-09]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/for-of-head.test.ts"
  - "packages/front/test/fixtures/for-of-head/**"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-191
decision: [D-09]
findings: [C09.8]
fulfils: []
relates: [T-CHK-09, T-CHK-01]
---

# T-CHK-10 — Decode the binding kind of a `for…of` head

## Goal
`lowerForOf` decodes the head's binding kind through `bindingKind`, like `lowerDeclarationList`: `var` is refused as `var` (TSL-E231), and a `let` head is either proved faithful (the body's assignments to the binding agree with Node on the Lean oracle) or refused.

## Why
- **C09.8.** T-CHK-09 added the `using` / `await using` refusal to `lowerForOf` and found that the function reads `view.initializer.declarations` with no binding-kind decode. Probe on the T-CHK-09 branch: `for (var x of xs) { … } return x` is refused `TSL-E213` (the read of `x` after the loop does not resolve) — a refusal by accident, with the wrong code and a message about an identifier, not about `var`; `for (let x of xs) { x += 1; t += x }` is extracted. The IR's `forOf` carries a binding id and no mutability, so the translator's treatment of an assignment to the per-iteration binding decides whether that extraction is a silent wrong translation. Not decided by T-CHK-09 because it changes outputs for `let` heads (goldens, corpus).

## Findings addressed
- **C09.8:** closed in full.

## Decision
- **D-09 Rule 2:** the binding kind is read through `bindingKind` only.

## Read first
- `packages/front/src/lower/stmt.ts#lowerForOf`, `#refuseDisposal` (added by T-CHK-09).
- `packages/translate/src/` statement emission of `forOf`; how an `assign` to the loop binding is emitted.
- Spec 008 (`TSL-E231`), spec 016 (`ForOfStatement`).

## Deliverables
- `lowerForOf` refuses `var` with TSL-E231 (message names `var`), located at the loop.
- For a `let` head: write the differential case (Node vs the Lean oracle) for a body that assigns the binding, then either keep it modelled (the test stays as the regression guard) or refuse it with a registered code (spec 008 row, CCR reserved at claim).
- `packages/front/test/for-of-head.test.ts` at `extractProgram`, red first.

## Instructions
1. Probe, red test, fix. 2. Goldens/corpus `--check` identical, or each change justified in the handoff. 3. Census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `for-of-head.test.ts`. **Kept unchanged:** `lower-stmt.test.ts`, `await-using-refusal.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/front/test/for-of-head.test.ts` passes (red before the change).
- [ ] `gen-tsir-goldens --check` and `gen-corpus-lean --check` identical, or each change justified.
- [ ] `pnpm check` exits 0; `node .tasks/tracker.mjs` exits 0.

## Out of scope
- Destructuring heads (already TSL-E230). `for await`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

---
id: T-P6-321
title: "Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/fixtures/module-state-doubt/**"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-321 — Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Only a write that can reach a module's state makes that state doubtful.

## Why
```ts
class Cart { add(n: number) { … } }        // E244: mutating methods are recognised by name (module-init.ts:101, 439)
typeof window === "undefined"              // E244 or E217 in all files: any use of `window` "can write everything" (module-init.ts:903)
acc[x] = 1                                 // on an `any` value: E244 in another file
```

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/module-init.ts`

## Instructions
1. Decide by the declaration of the method, not by its name (ADR-EL-005).
2. `typeof window` and a plain read of a global write nothing.
3. A write that cannot be located doubts the objects its receiver can be, by type and by escape; only when that set is unknown does it doubt everything, and then the message names the write.
4. Show for each relaxed rule a program where the doubt is still right.

## Acceptance criteria
- [ ] the three programs of report section 2.3 extract, with values equal to Node
- [ ] a real write through each relaxed form is still refused
- [ ] `npx vitest run packages/front/test/module-state-doubt.test.ts` → exit 0, red before the change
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

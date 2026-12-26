---
id: T-P6-325
title: "Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name"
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
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/origin.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/front/test/small-declarations.test.ts"
  - "packages/front/test/fixtures/small-declarations/**"
  - "packages/translate/test/small-declarations.test.ts"
  - "packages/translate/test/fixtures/small-declarations/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-325 — Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each of the five extracts, with the value of Node.

## Why
```ts
constructor(n = 7) {}                   // E230: the type is not read from the default
export default function () { … }        // import f from: E213, named `<anonymous>`
function f() { type T = …; … }          // E230: no rule for a statement with no effect
let limit = 10                          // never written: E231
// a file named shapes.ts               // E510: a reserved Lean module name
```

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/module.ts`
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/origin.ts`
- `packages/translate/src/lean-names.ts`

## Instructions
1. One commit per form, each red first.
2. A `let` counts as constant only if no assignment to it exists in the project, nor an `export let` a module outside could see written.
3. The Lean module name is escaped as other names are; two files never get one name.

## Acceptance criteria
- [ ] five fixtures equal Node
- [ ] `npx vitest run packages/front/test/small-declarations.test.ts packages/translate/test/small-declarations.test.ts` → exit 0, red before the change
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

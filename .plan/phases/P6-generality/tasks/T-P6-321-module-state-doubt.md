---
id: T-P6-321
title: "Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-27T12:53Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/fixtures/module-state-doubt/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/test/module-state-doubt.test.ts"
  - "packages/translate/test/fixtures/module-state-doubt/**"
  - "packages/translate/test/recorded/**"
  - "packages/front/test/module-init-names.test.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/regex-match.test.ts"
  - "packages/front/test/regexp-constants.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-module-state/**"
  - "packages/translate/test/module-statements.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-440                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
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

### 2026-12-27T12:53Z · obj-O6 · todo → claimed
- Taken by O6 at the coordinator's request for the most common reason a module of `fixtures/generality` is still refused. Counted there: the three forms O6 named (a recursive function given to an optional parameter, in a record or a list; in an Effect callback; as a continuation) do not occur in the code of the libraries. TSL-E244 refuses 21 declarations, each for the sake of another one, and without the doubt 18 more of the scored ones extract (std-semver 2, tempo 3, zod 13), the most of the causes no later phase owns.
- The other side of the same rule, found by the first probe, a false result: a method that writes its argument is seen only when its name is one of the library's. `export const K = { x: 1 }`, a refused `w = (o) => { o.x = 2 }` and a refused `go = (f) => { …; f(K) }`: `go(w)` writes `K.x`, and `read = () => K.x` is extracted as 1. T-P6-302 is about code outside the program; here both are code of the program. It is repaired here.
- The branch stands on `tsl/O6-recursive-callbacks` (T-P6-358, in review) and shares no line with it but the lists of tests.

### 2026-12-27T19:51Z · obj-O6 · amend
- `touches`: two tests whose expected message or refusal names a reason of TSL-E244 that this task changes.

### 2026-12-27T20:39Z · obj-O6 · amend
- `touches`: two tests that expect a doubt which has no ground (`RE.test` read and not called on `RE`), and the sweep of checker panics with a fixture that reaches the new reads of the analysis.

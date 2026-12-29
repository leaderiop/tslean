---
id: T-P6-640
title: "A module whose loading throws or has not ended: its functions are proved as if every constant had its value, and no entry says so"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-29T16:35Z
size: M
priority: critical-path
depends_on: [T-P6-554]
human_gate: null
touches:
  - "packages/front/src/held-early.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/recorded/**"
  - "tests/record-tsir.test.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - ".plan/mutation-scope.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-640.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-640
---

# T-P6-640 — A module whose loading throws or has not ended

> **Filed 2026-12-29 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. It is instruction 5 of T-P6-311, taken out of it because the model on main says something else than Node.

## Goal
No statement about a function rests on the end of its module's loading without saying so.

## Why
```ts
// a.ts
import { keep } from "./b.js"
export const g = (n: number): number => n + limit
export const k = (n: number): number => keep + n
const boom = (n: number): number => { if (n > 0) throw new Error("x"); return n }
export const bad: number = boom(1)
export const limit: number = 2
```
In Lean `g 1 = pure 3` holds by `rfl`, with `propext` alone, and no entry of the module says anything about loading. In Node, once loading `a.ts` has failed and somebody has caught that, `limit` was never set:

| Who still has `g` | `g(1)` |
| --- | --- |
| CommonJS: `b.ts` imports `a.ts` back | `NaN` |
| ES modules: `a.ts` put `g` into a list of `b.ts` before the throw | a `ReferenceError` |
| the same, and the throw is in a statement (`check(1)`) | a `ReferenceError` |

The statement (`TSL-E242`) or the constant that throws is refused; `g` stays.

## Instructions
1. Red first: the three programs above, with Node's answer, and a throw in a constant, a statement, a static field and an imported module, also through an import cycle.
2. Run the first program once through `ts-lean verify` from start to end: does a user read PROVEN there?
3. The neighbour without any throw: a function that is called while its module still loads, by an import cycle or because it was handed out at module level above a constant that it reads. Where main already refuses or names that, a row shows it; where not, it belongs to this task.
4. Where the source shows that loading always throws, the declarations of the module are refused.
5. Where it can throw, the module has one entry that says where: the first such place, also when it stands in a module that this one imports, directly or not. Decide by what is known not to throw, not by a list of what does.
6. An imported package runs code that the program does not show. Count what it costs to name it.
7. The price on the 734 programs, the three libraries and qadi goes to the coordinator before the final form.

## Acceptance criteria
- [ ] The programs of instructions 1 and 3 are refused or have the entry; red before the change
- [ ] A module whose loading cannot throw, and whose functions nobody can call before it ends, has no entry
- [ ] A theorem about a function lists the entry of each module that it reaches
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The other assumption texts (T-P6-311) and what the summary shows (T-P6-312).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

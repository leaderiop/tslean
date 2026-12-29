---
id: T-P6-640
title: "A module whose loading throws or has not ended: its functions are proved as if every constant had its value, and no entry says so"
phase: P6
lane: front
status: review
owner: obj-O9
claimed_at: 2026-12-29T16:35Z
size: M
priority: critical-path
depends_on: []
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
  - "vitest.config.ts"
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

### 2026-12-29T19:11Z · obj-O9 · claimed → review
- Head: 6d6fc49d2 on `tsl/T-P6-640`, four commits on 1c0d0dd1b (place 1 included), without T-P6-554. CCR-EL-640.
- **Form.** On the coordinator's order instructions 5 and 6 are replaced: not each module that can throw has an entry, but each function that somebody can have before a value it reads is there: `a:held-early.<name>.1`, kind `external`. It names the first such value and the code that can have the function. A `throw` that stands bare at module level refuses the module and those that surely load it, `TSL-E242`. An imported package that throws gives no entry of its own: without one of the two ways nobody gets the function.
- **The false results**: six programs were proven on main against Node's answer; with the change each lists the entry. These six `ts-lean verify` runs were made before the rebase and not again after it. On this head `function-input-register.test.ts` has one of them in the report.
- **Rows**: 106 in `held-early.test.ts`, each with Node's answer, for both module kinds: a hoisted function, a method or accessor that is handed out, a function in a list or a returned closure, a default argument, a third file that exports it again, an `import()` that failed and was caught, a function reached through another.
- **The module kind** takes away one case only: a file of the same cycle that keeps the function after a throw. It counts only where the ending or the nearest `package.json` that was read says ES module; missing, unreadable or unknown is CommonJS. With `module: esnext` or `preserve` TypeScript does not read the `package.json`, so only the ending counts there (EL-COMP-007 §9). `record-tsir.test.ts` changes only `"type"`, in the program and above it, and the recording's name changes.
- **Limits.** `TSL-E249` and the older ordering rules do not look the module kind up; they go by the option. A function in `Effect.fnUntraced` gets the entry, for the source does not show when it runs.
- **Price**: 17 of 739 programs, 20 declarations when they were counted before the rebase; no outcome and no Lean text changes. 16 of the 17 are `constant-calls-function/*` and `constant-initialiser-16/*`, the other is `unsound-programs`. zod, std-semver, compare-versions, tempo and the 10 projects of qadi: none. luxon was not counted: as a project it is refused (`TSL-E007`).
- **Mistakes of mine, found by mutants and rows and repaired**: a value in a file beside the cycle had no entry when it was imported after another one (a gap in soundness); type keywords counted as running code; an `exports` that the program declares was not recognised.
- Mutants by hand: all killed in the end, before the rebase; the rules have not changed since.
- **Checks.** `compare-outputs` ran on 6e648c7dd; after it only a line of the panic sweep, one recording and a line of `vitest.config.ts` changed. Goldens `--check` 0, so the DRT record and the verify report stay. The four panic files: 542 of 543 on 6e648c7dd, the red one a missing pair; on f4b607254 it is listed, and the two files that sweep fixtures and queries pass. `source-rows`, `static-steps`, `guards`, `gate-readers` 0 on f4b607254. `affected-tests` there had two red files, a recording that was missing and the list of tests that start programs; both are repaired and pass on 6d6fc49d2, as do `source-readers` and the types of the tests. `affected-tests` as a whole was not run again. Not run: the complete suites of the front, the translator and the CLI, and a full check (§9.2). `record-tsir --check` on the last head was stopped to free the processor; every recording was made from this source.
- For the landing: T-P6-554 touches `extract.ts`, `verify.ts`, EL-COMP-007 §9 and the recordings too, and comes after this one.

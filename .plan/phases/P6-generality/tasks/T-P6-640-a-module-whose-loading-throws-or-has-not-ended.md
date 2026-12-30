---
id: T-P6-640
title: "A module whose loading throws or has not ended: its functions are proved as if every constant had its value, and no entry says so"
phase: P6
lane: front
status: done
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
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/same-node.test.ts"
  - "packages/front/src/lower/module.ts"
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
  - "tests/mutation-scope.test.ts"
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
- [x] The programs of instructions 1 and 3 are refused or have the entry; red before the change
- [x] A module whose loading cannot throw, and whose functions nobody can call before it ends, has no entry
- [x] A theorem about a function lists the entry of each module that it reaches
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

### 2026-12-29T19:53Z · obj-O9 · review → review, the points of a16a6959638695214
- New head: 85e231434 on `tsl/T-P6-640`, still on 1c0d0dd1b.
- **The rule is turned round** (coordinator's order). Everything at module level counts as code that can run something and can throw, except the kinds of `RUNS_NOTHING` in `held-early.ts` and what `running` asks of some of them. Each kind on the list has a line that Node runs without a call of `g`; a test goes over TypeScript's own kinds, and one that is neither on the list nor a type or a modifier counts. EL-COMP-007 §9 says the rule.
- **A member read** is harmless only when the program declares the member and no accessor of the program has its name, whatever a type says. One accessor with a computed name makes every member read count. An accessor that a call installs is no gap: that call runs, and it names what the accessor calls.
- **The six programs** were red and have the entry. Two more forms were found on the way and have rows: a value of an enum, which becomes a key, and a static field that is an assignment (`useDefineForClassFields: false`) and meets a setter of the class below it.
- **Nothing is dropped in silence**: a declaration is found by its place, a variable by its name, and a function that matches none and was not refused is an internal error. The long round showed one program where that error was wrong, `merged-declaration-outcome`: one refusal covers a function and a namespace of its name. Repaired, with a row.
- **Price**: 17 of 739 programs, 20 entries, as before, all by a call at module level; no outcome and no Lean text changes. zod, std-semver, compare-versions, tempo and the 10 projects of qadi: none.
- The six `ts-lean verify` runs were repeated at 01699a0d5: each lists the entry beside `P.g1`, where Node answers `NaN` or throws. After it only the condition of the internal error changed.
- Mutants by hand, 18 on the new lines: all killed, two of them after new rows.
- 177 rows in `held-early.test.ts`.
- **Checks at 85e231434**: `compare-outputs`, goldens `--check` 0, the four panic files 544 of 544, `source-readers`, `source-rows`, `static-steps`, `guards`, `gate-readers`, `touches` 0, `affected-tests --run` 0. The recordings were made again at 01699a0d5 and none changed. Not run: the complete suites of the front, the translator and the CLI, and a full check (§9.2).

### 2026-12-29T20:44Z · obj-O9 · review → review, the third review of a16a6959638695214
- New head: 1937f6b90 on `tsl/T-P6-640`, still on 1c0d0dd1b.
- **A, what is missing can be an import line**, whatever it brings: a `function`, a re-export, a name of a package. Unless the files are surely ES modules, it gives nothing before it has run. The lines that hand a name on in other files count too (`linesTo` in `load-order.ts`).
- **B, two questions**: "can call something" and "can throw". A name, a member read and an `extends` call nothing and can throw, so they count for the way of a file of the cycle that is kept after a throw. `import x = A.x` counts as well.
- **C, a decorator of a parameter** counts, and a decorated class counts as a whole.
- **A class without a member that runs** is a type alone and has no function to give an entry to. The internal error first fired on it.
- **The condition of the internal error** asks for the refusal of the statement that holds the function, and for a variable its name too. Its mutants had survived before; each half has a row now.
- **The seven programs** have the entry; each has a row that Node runs.
- **Price at 1937f6b90**: 17 of 739 programs, 20 entries, as before; no outcome and no Lean text changes. By form, at e18124915: all 20 by a call at module level. zod, std-semver, compare-versions, tempo and the 10 projects of qadi: none. luxon is refused as a project (TSL-E007) and shows nothing.
- **Mutants by hand**, 24 on the new lines: 20 killed, six of them only after new rows. One line that a mutant showed to be needless was removed, and so was an exception for `undefined`. Three survive: the members of a module imported as a whole, a file with `export =`, and a way to a name that cannot be told. The programs that would show them are refused today (four rows say "refused, or it has the entry"), so these lines are not shown to be right.
- 203 rows in `held-early.test.ts`, all green.
- **Checks**: at 1937f6b90 `compare-outputs`, `source-readers`, `static-steps` 0; at 91acd0e4c `source-rows`, `guards` 0; at bd9f4af60 goldens `--check` 0, the four panic files 544 of 544, `gate-readers`, `touches` 0, `affected-tests --run` 0. After bd9f4af60 only the function `linesTo` and rows changed.
- **Open before `done`** (the new rule for §9.2): front, cli, translate and drt whole, and `throw-free` in its whole mode, once on the last rebase. The six `ts-lean verify` runs were last made at 01699a0d5.

### 2026-12-30T00:43Z · obj-O9 · review → review, the loader rule on the big stack
- New head: c9c3d2dfe on `tsl/T-P6-640`, 27 commits on 00295a3c6 (the big stack with T-P6-657 and T-P6-609). The move from its earlier state ebea3caa8 left every commit unchanged (`range-diff`).
- **New since the last entry**: where the program asks the loader itself, or makes code out of a text, each function of a file that is not surely an ES module has the entry when it reads a value below it or in another file. Neither the order nor the imports are asked there.
- **What T-P6-609 changed**: in such a program it refuses each exported function of a CommonJS file that reads its module, and each exported constant (`TSL-E244`). That turned 26 rows red. No gap: the entry is needed, and given, for what such a function calls and does not export. The rows ask for that now, and Node still runs each. These refusals are T-P6-609's rule, not this task's.
- **Price at c9c3d2dfe against 00295a3c6**: 19 of 747 programs, 22 entries; no outcome and no Lean text changes. zod has one, `a:held-early.isValidIP.1`, from the loader rule (accepted by the coordinator). The other new one is `panic-exports-object`, a fixture that this base brings.
- **Mutants by hand on the loader rule**, made again on this base: two survive. "Only its own file": a value of another file is missing only when that file is a half-loaded CommonJS file, and T-P6-609 refuses its exports then, so no program shows the line; it stays as a second safeguard. "Export lines judged too": it can only add entries. The three older survivors stay as named above: the members of a module imported as a whole, a file with `export =`, a way to a name that cannot be told.
- **Known, one entry too many**: a type-only import that is read as `d.y` gives an entry that is not needed.
- **T-P6-657**: of the three rows for a class that is a type alone, one ("a field without a value") still needs the line for it; the other two pass without it on this base.
- **Correction of the entry above**: its counts of mutants belong to the head 1937f6b90, not to this one.
- **Checks at c9c3d2dfe**: `source-readers`, `source-rows`, `static-steps`, `guards` 0; `held-early.test.ts` 258 of 258. The touched test files with the panic sweep: 2,173 of 2,173, run on ebea3caa8; the base differs from it in one file of the front end, `trust.ts`.
- Whole suites: in the gate. `throw-free`: run by landing place 1. The six `ts-lean verify` runs were last made at 01699a0d5.

### 2026-12-30T00:48Z · obj-O1-rev-262 · review → done (head c9c3d2dfe, together with T-P6-554)
- **Condition: this task lands only together with T-P6-554** (a84ff84f1, coordinator's order). Its own commits do not bring the recordings that its entry changes. At c9c3d2dfe alone `function-input-register.test.ts` is red: "no recorded TSIR", 29 rows skipped. T-P6-554's last commit makes the recordings again.
- **Read:** the range-diff from 8019637b5, whose content I approved. The code differs in its surroundings only. Two commits fell away, and the base covers both: `resolveAll` stands in the sweep's row for `panic-module-state`, and the rule for an `eval` of a text in the source is T-P6-609's now, with its rows in `exports-object.test.ts`. New are the two test commits 3e759f5e0 and c9c3d2dfe.
- **The rows of the loader on T-P6-609:** they still show the fault. Node gives 0 because `own` throws in a file that is only half loaded, the model would give 2, and `own` has the entry. In the nine rows of what hands a loader on, `g` itself is asked too: it is refused or has the entry. The row "a value of a file that has not ended" lost Node's answer and asks for a refusal or the entry; that is enough, T-P6-609 refuses there.
- **Run by me at c9c3d2dfe:** `static-steps`, `guards` (511), `source-readers` (316), `source-rows` (74) green; `held-early` 258 of 258; `same-node`, `mutation-scope`, `record-tsir` 44 of 44.
- **Run by me at 1727f823e** (T-P6-554 on top): `function-input-register`, `written-export` and six files of `translate` that read recordings with this entry: 8 files, 143 tests, green.
- **Recordings:** 23 have `a:held-early.*` at that head. One has 5,000 of these entries, a chain of 5,000 functions of which the last reads a constant below the call. Each of them can reach that constant, so each entry is right.
- **Mutants:** none by me. Five by the author survive, each named above with its reason; I accept them, and leave criterion 4 unticked because it says "killed".
- **By the author, not repeated by me:** the price (19 of 747 programs, 22 entries), the panic sweep (on ebea3caa8).
- **Not run on this head by anybody:** the whole suites (in the gate), `throw-free` (landing place 1), the six `ts-lean verify` runs (last at 01699a0d5).
- **Valid for:** c9c3d2dfe below T-P6-554, and a move of both whose range-diff shows only "=" for these 27 commits.

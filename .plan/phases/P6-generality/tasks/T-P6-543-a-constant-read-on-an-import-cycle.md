---
id: T-P6-543
title: "A constant read on an import cycle has no value yet, and Lean gives it one"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-28T18:30Z
size: M
priority: critical-path
depends_on: [T-P6-539]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/src/funs.ts"
  - "spec/changes/CCR-EL-543.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-a.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/cycle-b.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-543
---

# T-P6-543 — A constant read on an import cycle has no value yet

> **Filed 2026-12-28T18:28Z under PROTOCOL §16** by obj-O1-rev-262, found with the option programs of T-P6-542.

## Goal
A constant whose initialiser reads another module's constant before that module gave it a value is refused, as within one module.

## Why
A false result on main, without a warning. With `"module": "commonjs"`:

```ts
// a.ts
import "./b"
export const a: number = 1
// b.ts
import { a } from "./a"
export const b: number = a
export const g = (): number => b
// m.ts
import { a } from "./a"
import { g } from "./b"
export const h = (): number => a - a + g()
```

Node gives `NaN` for `h()`: `b` is `undefined`, for `b.ts` runs before `a.ts` reaches its constant. All four declarations are translated, and Lean gives 1. As ES modules the same files do not load when `a.ts` is reached first (`ReferenceError: Cannot access 'a' before initialization`), and they are accepted as well.

`TSL-E502` refuses this within one module (T-OUT-18). `TSL-E511` refuses a cycle of the Lean imports, and the import of `a.ts` is not one: nothing of `a.ts` names `b.ts`. The comment at `packages/translate/src/funs.ts:263` says that a declaration of another module is never in a dead zone, which holds only without a cycle.

## Instructions
1. The cycle is one of the module graph as JavaScript loads it, side-effect imports, re-exports and refused declarations included; an import that is only of types is none, unless `verbatimModuleSyntax` keeps it.
2. Refuse a constant that reads a value of another module on such a cycle, directly or through a function that its initialiser calls. A read inside a function that runs later is no such read.
3. CommonJS and ES modules alike: the value is `undefined` in one, the load fails in the other.

## Acceptance criteria
- [x] The program above is refused, with both kinds of modules, a row each, red on main
- [x] A cycle whose constants read nothing of the other module is still accepted, a row
- [x] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:55Z · obj-O1 · claimed → review
- Did: `lower/load-order.ts` (new) finds, for each import cycle, what the code that runs at load reads of a module that can still be without its values, for every module as the entry. `lower/module-init.ts` refuses those declarations with the new code TSL-E249 and everything that names them with TSL-E217. A cycle is harmless as long as nothing at load reads such a value. EL-COMP-005 §2.1, EL-COMP-008, CCR-EL-542; the comment in `packages/translate/src/funs.ts`.
- Head: 198ee0e74 on branch `tsl/O1-import-cycles`, stacked on T-P6-539 and on e3b8025b2 of T-P6-522.
- Acceptance, on 198ee0e74: `static-steps`, `source-readers`, `source-rows`, `guards`, `spec-readers` of `scripts/gate.mjs` exit 0; 17 test files, 2644 passed: the rows of both tasks, the panic sweep, the module-state, diagnostics, hygiene and mutation scope tests and those that hold an import cycle.
- Acceptance, on bf00f3c46 (the one later commit adds rows and takes out a comparison that never decided): step 89 passes for both libraries, 27 and 82 theorems PROVEN.
- Rows: 135, a program with one kind of modules each, compiled by `tsc` and loaded in Node once from each of its files. Refused ones have an entry that gives another value or no program; free ones give one value from every entry. Each row also asks this rule alone, because another rule can refuse the same declaration first. One more test lets each call of the checker panic: no early read is hidden.
- Compared with main c89424e85, both tasks and T-P6-522 together. Of 703 programs one changed (on bf00f3c46): `packages/translate/test/fixtures/text-cast-to-a-tag`, where `first` in `cycle-a.ts` is `second` of `cycle-b.ts` and that is `first`. It loads from no entry. `first` and `second` were refused by the translator (TSL-E511) and are refused by the front end now (TSL-E249). Its tests are green. The 8 configurations of the libraries: 0 changed (on 198ee0e74). The census of qadi: the same file (on 1e971f9e0). No recording or golden changed.
- Price: nothing. Cycles at run time: luxon 17 modules, tempo 2, our own packages 73 in three cycles; qadi, zod, std-semver and compare-versions none. All our packages in one program: 730 of 6025 declarations extracted before and after, and no code changed (on 1e971f9e0, against T-P6-522).
- Probes: 74 mutants of `load-order.ts` by hand, 71 killed, one of them by never ending. Three stay: `declarations.length > 0` in `namesOnlyType` (a type-valid program has a declaration for each name it exports; without it the file would count as not loaded), `!this.cycle.has(file)` and `cycle.length < 2` (both only save work: what lies outside a cycle has run before, and a module alone has no other one to wait for).
- Flakes: none.
- Deviations: `pnpm check` is left to the sentinel (§9.2). `require` of a file goes by its path without the ending, every file that fits; T-P6-546 can make that exact.
- Open, for the rebase after gate 2: T-P6-538 admits checked JavaScript files, so cycles through `require` in them need rows; T-P6-523 speaks about the same circle of constants, and its row has to be looked at. The rule takes the file that the checker gives for an import; where Node loads another one, T-P6-546 refuses the program.

### 2026-12-28T20:05Z · obj-O1 · review
- Did: the change record is CCR-EL-543, for T-P6-545 had 542 first; one commit on top of 198ee0e74, nothing else in it.
- Next: main has a row of T-P6-303 in `callback-signatures.test.ts` for two constants of two modules that are each other's value, "extracted". They load from no entry and are TSL-E249 with this task; the row changes with the rebase after gate 2.

### 2026-12-29 obj-O1: joined with T-P6-461/497/498, 560 and 592, ready for review (a868d9042a7000864)

- One commit on T-P6-592. The single steps are the tag `obj-O1/543-steps`. Joined in `lower/module-init.ts`: the rules run up to four times now (with and without the keyed reads, with and without the belief in a type), so what is read too early is asked once and kept (`early`). It is not under a condition: the refusal is the same in each run. The message has the parts of T-P6-498 beside TSL-E249.
- **A fifth class**: under CommonJS a file of the cycle has run, and the file that reads it has no variable for it yet, because its `require` or import stands below the code. Node throws a ReferenceError, or another value arrives. Rows: "an import below the code", "without a cycle, a constant whose import stands below", and those next to them.
- **T-P6-303**: two constants of two modules that are each other's value load from no entry. The row in `callback-signatures.test.ts` says TSL-E249 in place of "extracted".
- **T-P6-523** speaks about the same circle of constants. This task refuses it before the translator sees it. **T-P6-538** (checked JavaScript) and **T-P6-546** (`require` by its exact path) are as the entry above says.
- `text-cast-to-a-tag`: `first` and `second` load from no entry. The front end refuses them, TSL-E249, where the translator did, TSL-E511. Its recording is made again on the last head.

### 2026-12-29 obj-O1: the gap that a868d9042a7000864 found, and three beside it; ready for review

- **The gap**: `export { x } from "./c.ts"` hands `x` on when that line has run. The rule asked only whether `c.ts` has run. Under CommonJS `r.ts` can stand at an import above that line, and Node gives NaN. The front end now goes the way of the name from the reader to its declaration and asks each file on it (`onTheWay`): `export { x } from`, an import that is exported again, `default as`, `export *`, `export * as`, a second file in between. A file that has not ended stands at its first import that leads into the cycle, so what it handed on above is free.
- **Found beside it, also under ES modules**: `export default x` with an imported `x` and `import x = A.x` take a value and keep it. (1) Taken too early, it stays wrong for every later read, also in a function: `read` was extracted, and is refused now. (2) Before the statement runs there is no copy, though `x` itself is there. (3) A file that imports itself is a cycle of one file, which the rule left out. A later constant of the same file is refused by the translator as before (TSL-E502), also through such an import.
- A `require` in a function runs wherever the function is called, not where it stands. A panic of the checker on the way refuses.
- Rows: 256 in `import-cycles.test.ts`. Random programs of four to seven files out of these ways of handing on, each compiled and loaded in Node once from each file, 660 with each kind of modules: of the 477 that go wrong in Node none is accepted; 517 of the 843 others are extracted. This generator found (2). It is not part of the tests, and ran on c73303686: after that only a check in `Loading.read` was taken out that no row could tell apart.
- Mutants by hand: 29 of the changed lines, 28 killed, most of them before the last rows were added. `at > stop` for `at >= stop` stays: there the import that a file stands at is the handing line itself, and the file it loads can be late and is refused.
- Price: nothing. No TSL-E249 in 729 programs (fixtures, all libraries, qadi) nor in our own packages (21468 declarations).
- EL-COMP-005 §2.1, EL-COMP-008 and CCR-EL-543 say it.

### 2026-12-29 obj-O1: checked JavaScript, the second finding of a868d9042a7000864, and the move onto f0772791c

- **Moved** onto T-P6-461/497/498 (f0772791c), T-P6-560 and T-P6-592. The state that the reviewer read, f24348868, is 5d9692e28 here. Conflicts: a list line of the panic sweep and the comment in `tests/mutation-scope.test.ts`. No line of the base is lost.
- **`export default A.x`** (his finding), `I.A.x` and a member of an object that has a name: followed like `import x = A.x`. His program for `at > stop` is a row: that mutant was not equivalent, as I had written above.
- **`import y = A.x` below the code that uses it**: `y` is undefined there, under ES modules too and without any cycle. Refused.
- **Checked JavaScript**: `module.exports = require(...)`, and `const c = require(...); exports.x = c.x`, were extracted on a cycle where Node has NaN. A file that names the variables `module` or `exports` is taken like one with `export =`: on a cycle nothing that it hands on is believed. Without a cycle `module.exports = require(...)` stays extracted.
- **Which kind of modules**: a `.cts` file is CommonJS under `module: esnext` too, so its presence takes the promises of ES modules from the program. A copy above an import counts as made only where all files are CommonJS: under `nodenext`, or with an `.mts` file, the imports may come first.
- **Not here**: code that writes the exports object of a file without a cycle (`Object.assign(r, { x: 7 })`), false on main too: T-P6-609. A later constant of the same file: the translator refuses it (TSL-E502); 29 shapes of one file were run on main, and none gets a definition in Lean.
- Rows: 291. Generated programs, now with `export default A.x` and aliases above and below their use, on d44ef3b89: 660 with each kind of modules; 527 go wrong in Node, none is accepted; 454 of the 793 others are extracted.
- Mutants by hand on d44ef3b89: 45 of 47 killed. The two others showed conditions that another line covers; they are taken out.
- Price: nothing. No TSL-E249 in 729 programs nor in our own packages (21723 declarations).
- Open: the recordings, the report and its digest, and the whole front suite, once on the head that lands.

### 2026-12-29 obj-O1: the third finding of a868d9042a7000864 (three shapes); ready for review

- **A default of a constant of its own file**, read above the statement: it is a copy like one of an imported name. `copies` kept only imported names.
- **Aliases in the wrong order** (`import y = B.x` above `import B = A`): an alias that finds no name yet is a copy of what its file declares below, and is refused as such. No repeated pass is needed: one that follows the aliases in any order changed no answer.
- **Exports written by way of `this` or of a `var`**: `this` outside of functions (an arrow function, the computed name of a method of an object and a decorator have it too) and a `var module` or `var exports` outside of functions count like the names themselves. A `let` in a block, a `var` in a function or a static block, and `this` in a class do not. Both are false without a cycle too: in the table of T-P6-609.
- Rows: 326. Of the new ones, two aliases of a whole namespace are refused by TSL-E213 first, in the right order as well; the rows ask this rule by itself.
- Generated programs on this code: 660 with each kind of modules, none of the 527 wrong ones accepted, 454 of the 793 others extracted, as before.
- Mutants by hand of the new lines: three showed code that nothing needs (following the aliases, the check for types, the check for a value without a name); it is taken out. One is alive: `at: by.pos` in place of `Math.max(from.at, by.pos)`. The two differ only for a copy above its own import; I found no program that shows it, since CommonJS throws there while it loads. The stricter place stays.
- Price: nothing, as before (729 programs, 21724 declarations of our own).
- Open: the recordings, the report and its digest, once on the head that lands.

### 2026-12-29 obj-O1: the joint head with T-P6-585, 560 and 592, on 4ff052348

- a868d9042a7000864 approved the code at f16a677f3; `done` waits for this head.
- The living mutant now rests on a run: four programs with a copy above its own import, as both kinds of modules, with the code and with the mutant. Under CommonJS none loads in Node and all are refused. As ES modules the three that are right in every order are extracted, and the one on a cycle, which loads in one order of three, is refused. The mutant gives the same eight answers.
- The move changed code in one place: `module-init.ts` hands `readUnderAKey` the new `visible` of T-P6-585 in the line that this task had changed. The list of the panic sweep is measured again: two pairs fewer.

### 2026-12-29T10:32Z · obj-O1-rev-430 · review → done (head b021363c5)

- **Did**: read the two commits that the move changed: the message for a read under a key takes the new `visible` of T-P6-585, and the lists of the sweep and of the mutation scope are joined. The rest is the code approved at f16a677f3.
- **Acceptance**: the program is refused with both kinds of modules, a cycle that reads nothing is accepted, nothing is newly refused in fixtures and libraries (counted by obj-O1).
- **Tree**: b021363c5 on 214a9c092. The code was read and run on 9b049df8f; from there 46 commits are "=" in range-diff, and no byte of `packages/front`, `packages/tsir`, `packages/translate` differs. Of main came T-P6-612 and T-P6-611, read.
- **Recordings**: compared with a script of mine, all 79 changed ones: only the content hash and new `a:predicate` / `a:unwritten` entries. One is replaced, its test program changed. In the TSIR goldens seven new `a:predicate`, nothing else. The digest has the hash and the size of the committed report, by my own count.
- **Probes**: my five scripts give the same answers as before, line by line. 100 random programs (seed 40417), with both kinds of modules: none accepted with another answer than Node's.
- **Mutants**: none by me on this head. The living one (`at: by.pos`) is accepted: four programs in both kinds of modules give the same eight answers with it.
- **Commands**, on 9b049df8f: `npx tsc -p packages/tsconfig.json` 0; types-that-lie, import-cycles and text-makers 762 passed.
- **Not run by me**: the whole front suite with the panic sweep (obj-O1: 18224 of 18224) and the translator's (5445 of 5445), both on 9b049df8f; `verify` (956 of 956 PROVEN in the report) and `drt` (227 of 227); the censuses; step 89, which the gate runs; `pnpm check` (deferred to the sentinel, §9.2).
- **Limits**: exports of a CommonJS file that are written later are T-P6-609.
- **Valid for**: this head, and one more move if range-diff shows only "=" and no recording, report or digest changes.
- **Baseline-only**: no
- **Regenerated artifacts**: recordings, TSIR goldens, DRT report, verify report and digest, by obj-O1
- **Flakes**: none

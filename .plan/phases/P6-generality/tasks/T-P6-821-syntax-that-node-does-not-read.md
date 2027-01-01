---
id: T-P6-821
title: "Syntax that Node does not read: a function beside a deferred import is accepted, and Node loads nothing of the file"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2027-01-01T11:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/declared-twice.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/node-syntax.test.ts"
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "packages/front/test/syntax-against-node.test.ts"
  - "packages/front/test/support/changed-built-in-project.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "spec/changes/CCR-EL-834.md"
  - "spec/changes/CCR-EL-838.md"
  - "spec/changes/CCR-EL-839.md"
  - "spec/changes/CCR-EL-842.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "vitest.config.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-834
---

# T-P6-821 — Syntax that Node does not read

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found while T-P6-505 compared two versions of TypeScript; repaired first on the coordinator's order.

## Goal
No result is about a file of which Node loads nothing because of its syntax.

## Why
```ts
import defer * as m from "./m.ts"
export const f = (n: number): number => n + 1
```
TypeScript reports nothing, and `f` is extracted. Node 26.13: `SyntaxError: Unexpected token '*'`.

## Instructions
1. Look for the whole class: one small program for each form of the syntax, compiled by TypeScript, run by Node, read by us.
2. One rule, a table in which a further form is one row. What counts is what the compiler makes of the source, as for an enum.
3. What Node 22 does not read is refused too: ts-lean supports it.
4. What is harmless stays: a declaration file, what `declare` says, a form that the compiler rewrites for the target.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/node-syntax.test.ts packages/front/test/silenced-errors.test.ts` → exit 0; each row compiles its program and runs it in Node
- [ ] Hand-applied mutants of the changed lines are killed
- [x] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module that throws while it loads (EL-COMP-007, T-P6-640; the count is in the handoff of T-P6-505).
- The JavaScript of a package, which nobody here reads.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T12:14Z · obj-O5 · handoff of the first part, and what it leaves open
- Did: TSL-E015, 653c168d3 on tsl/O5-import-phase. `record-tsir --check`: 626 recordings, none changes. The four lower-panic files are green (693 tests).
- **Open, found by the reviewer and accepted wrongly until the second part lands under this task:** (1) an import with the name `eval` or `arguments` (`import { m as eval } from "./m.ts"`, also default and `* as`); (2) an assignment through what disappears in the JavaScript, such as `(eval as any) = 1` or `[(arguments)] = …`, where TypeScript says nothing. Node loads nothing of such a file. The second part closes both as a class: each place that binds a name, and each place that writes to a target.
- Changed since the first report: the way out of `import.source(…)` reads "Use an import without a phase."

### 2027-01-01T12:35Z · obj-O5 · the second part: each place that binds a name, and each place that writes
- Did: a81089536 on tsl/O5-names-of-strict-code, on top of the first part (CCR-EL-838). One rule reads what is left of a target when the types are gone. Also a comma behind the rest of a pattern, a `delete` of a variable or of a private field under an assertion, and a class under an assertion at the start of a statement. `syntax-against-node.test.ts` compares some 20,000 generated programs with Node in both directions.
- Refused on purpose although Node reads it: `(class Q {} as any)[0]` at the start of a statement, which the compiler turns into another program.
- **Still accepted wrongly, T-P6-826:** a file that asks another, or itself, for a name that has no value in the JavaScript (`declare const w: number; export { w }`).
- Review, mutants and the check of the recordings are under way.

### 2027-01-01T13:12Z · obj-O5 · wrong values: what the compiler makes of an assertion in parentheses
- **Accepted with a wrong value until this lands:** `-(-x as number)` (the compiler writes `--x`, 4 for 5), `+(+x as number)`, and `return (/* two lines */ x as number)`, which returns `undefined`; `yield` and `throw` likewise, and a class at the start of a statement. TypeScript 7.0.2 and 7.1.2 both do it and report nothing. Node alone, which takes the types out itself, is right.
- Did: 79a1169f6 on tsl/O5-another-program (CCR-EL-839), before the second part, which goes on top. Compared by value: 39,336 programs without comments and 8,400 with them; the test in the repository has some 11,000.
- No hit in six packages of qadi (524 files) and the five outside projects (146 files).

### 2027-01-01T13:22Z · obj-O1-rev-430 · review → done, of the first part alone (code head bad157484, where it stands on main with others)
- **What this entry is about:** the six commits of the first part: 655613b6d, 247987ef3, 653c168d3, and the three that change tests alone, 1c65097f2, 7d76868af and a270bfa52. In the joined tree they have the same patch-ids (74525f064, 48e88fbaf, b5416147b, 86cbb77a4, 0728a2d58, bad157484). The second part and the wrong values land later under this task, each with a review of its own. The coordinator decided this order.
- **Read:** all of these commits, and the first version 48b0c5c7a. Its findings are repaired: names with an escape, `import eval = N.x`, the name of an export with half a pair of units, five programs on how Node reads the file, and one refusal too many (`export const { a: await }` in a namespace).
- **Run by me at 247987ef3:** 868 programs, and 62 with other options, against Node 26: none that Node does not read was accepted. 11 were refused although Node loads them and TypeScript says nothing; all are in the spec. Steps 60 and 61, the front hygiene, and four test files (340 tests), green. On the later commits: computed-key-of-a-class (255), node-syntax (83), getter-is-no-field (60), and step 61, green.
- **The exception in `tests/builtin-facts-guard.test.ts`** is right: one constant, and that strict code cannot bind `eval` and `arguments` is a rule of the syntax (ECMA-262 §13.1.1).
- **Mutants:** 37 of the author's 50 ran. Three lived: one is killed now by the row of 7d76868af, which I ran; `end` and `strictkinds` change no answer. The box of the mutants stays open for the other 13.
- **Gate of landing place 1 on 078552285, 12:25Z to 13:21Z, as the place reported it:** 26 checks green, one red, front-suite. front: 405 files green, 3 red, each repaired in its test alone: computed-key-of-a-class and getter-is-no-field of this task, module-state-package of T-P6-819. cli 129, translate 467 and drt 51 files green; script-tests, recorded-tsir, library, outcomes and both generality checks green. One row of `tests/kept-results.test.ts` was red once and green in the repeat. The place runs a short hold on bad157484 with the repaired files and merges only when it is green; it had not ended when this was written.
- **Not run by me:** the recordings (626, none changes) and the four lower-panic files (693 tests), which are the author's; the whole suites, which are the gate's. Nobody ran `pnpm check` on this head.
- **Open, accepted today and by this part:**
  1. An import with the name `eval` or `arguments` that the program uses, and a write such as `(eval as any) = 1`: Node does not read the file. My first yes missed both. The review of the second part found more of the kind (`for ((async as any) of b)`, `in` in the head of a `for`, `throw` before a comment with a line break, `import * as eval` in CommonJS).
  2. **Wrong values:** `-(-x as number)` and `return (/* two lines */ x as number)`. Their repair, 79a1169f6, has no yes yet: it still accepts such a program with `removeComments`, and with a target below es2017.
  3. The 13 mutants that have not run.
  4. An export of a name without a value is T-P6-826.

### 2027-01-01T13:55Z · obj-O5 · a wrong value without an assertion, and a search that rests on no list
- **Still accepted with a wrong value until its commit lands (CCR-EL-842, after fb223e8dc):** `(z) =>`, a comment on a line of its own, then `x + (z?.q ?? 0)`, compiled for es2019 or lower. The compiler writes `return`, a line break and the comment, so the function returns `undefined`. Likewise behind `await` below es2017, behind the `delete` of a `?.` below es2020, and before the name of a class with an `accessor` below esnext.
- **Local note for the owner, nothing was reported outside:** TypeScript 7.0.2 has all of these and the faults of an assertion in parentheses (`-(-x as number)` is `--x`). 7.1.2 has repaired the plain arrow function; it still has the one within another arrow function, `delete`, the class name and all the forms of an assertion.
- **The search:** a comment in every gap between two tokens of some 1,500 programs, about 160,000 programs for each target, and then every `return`, `throw`, `yield`, `break`, `continue` and `async` of the JavaScript that ends its line before its value. `delete` and the class name came from it. It sees no other kind of fault.
- **Counts:** 670 files of qadi and the five outside projects have 22 comments on a line of their own behind `=>`, and none with a cause: all compile for esnext. No refusal.

### 2027-01-01T14:55Z · obj-O1-rev-430 · review → done, of the wrong values, the comment without an assertion and the split test (judged head 95696693f)
- **What this entry is about:** the wrong values (CCR-EL-839, up to fb223e8dc), a comment that the compiler moves behind a `return` without any assertion (CCR-EL-842, up to 3617409c8), and the long tests of `another-program.test.ts` in parts (95696693f). On the merge branch they are b8b2917e2, 5c88fc16a, f867ad993, d50e7551d, ec6c409fd and 6115a049c. `git range-diff` shows each equal to what I read, and outside of `.plan` 6115a049c has the files of 95696693f. The second part (CCR-EL-838) is not in it and gets a review of its own.
- **Read:** all six commits, and the versions before them. Repaired on the way, each accepted before with another program: the signs under `removeComments`; `await` below es2017; a class alone in its statement; the body of an arrow function without a block, for every target; a private name; the computed name of a method in an object.
- **Run by me:** on fb223e8dc 388 tests in 5 files and the steps 60 and 61; on 3617409c8 406 tests in 5 files and the static steps with both type checks; on 95696693f `another-program.test.ts` (43 tests, 129 s at a load near 90). All green. My own programs compare the value as the compiler writes the program with the value as Node reads the source, or the JavaScript with and without the comment: on these heads none accepted with another value. Counting the heads before, they were some 22,000.
- **The split test:** the same programs as before, no limit raised. The number of programs that are another one is now exact (90 in the first group of places, 0 in each other), where it was "more than 50".
- **Gate of landing place 1, as the place reported it:** on b337c859f, which has the same source and the test before the split, green with 21 checks: front 399 files with 22,989 tests (11 files reused), the stress part 932 tests. One red on the way: `another-program.test.ts` by its time limit, 134 s against 120 s at a load near 100, green in the repeat; hence the split. A short hold on 95696693f, green with 21 checks, 8 of them kept: front 399 files with 22,994 tests, 394 files reused.
- **By the author, not by me:** the four lower-panic files on 3617409c8 (693 tests, green), and the recordings (627, none changes) on 11b69edc7, which has the same source of the front end.
- **Not run by anybody on this head:** the whole suites of translate, cli and drt, `pnpm check`, and the mutants of these changes. The box of the mutants stays open for them and for the 13 of the first part.
- **Refused though the value is the same, and named in the spec:** the body of an arrow function with such a comment also where the compiler needs no variable; a comment before a value for which the compiler sets new parentheses; `(class K {} as T)[0]` at the start of a statement.
- **Open, accepted today and by this part, for the second part:** an import named `eval` or `arguments` that is used; a write such as `(eval as any) = 1`; an `in` in the head of a `for`; `arguments` in a field of a class; an `await` in the computed name of a method below es2018; `export default class` without a name with a private member, an `accessor` or a parameter with a decorator; and an `await` or `yield` in a class with a decorator. Node loads nothing of such a file, except where the name of the method only becomes another one.

### 2027-01-01T15:23Z · obj-O5 · the second part, and what it leaves open
- **Head:** 24d33a606 (CCR-EL-838), on main's side aa578a542. The reviewer said yes. It refuses files of which Node loads nothing once the types are gone.
- **Two leftovers, both accepted only where an error of TypeScript is silenced:** `namespace N { await using q = x }` (TS2852), for most settings; and a decorator on a parameter without `experimentalDecorators` at target esnext (TS1206), which is older than this task.
- **Refused without need, also only with a silenced error:** a decorated parameter without `experimentalDecorators` beside `accessor [x] = 1` and a private method or `[x]() {}` (TS1206); `accessor [x] = 1` beside `#m() {}` (TS1166); a decorator on an abstract field at esnext; and for es2016 `@g class K extends g(class { [g(await x)]() {} }) {}` at the top of a module.
- **Counts:** 670 files of qadi and the five outside projects, no TSL-E015.
- **Open:** the hand-applied mutants of both parts have not run; they gave way to the landings.

### 2027-01-01T16:50Z · obj-O1-rev-430 · review → done, of the second part (judged head 8b3707f1a)
- **What this entry is about:** CCR-EL-838, 24d33a606. In the branch it is dd5f310ef, the same patch by `git range-diff`.
- **Read:** the commit, and two heads before it (8039b2a4e, 5f3df661d), which I did not accept. What I found in them is repaired.
- **Run by me on 24d33a606:** the static steps with both type checks, and 1,121 tests in 10 files, all green. My own programs, run in Node: none accepted that Node does not read, but for the two leftovers below. Two older programs with a `let` at the top throw when they run; they are not of this task.
- **By others, not by me:** `lower-panic-fixtures`, 359 of 359, by the author on 24d33a606; `outcomes`, by landing place 1, as the coordinator told me.
- **Gate of landing place 1 on fcb6efef2,** 16:50:06 to 17:41:19 local time: green, 33 checks. front 412 files, 24,087 tests; translate 468 files, 5,906 tests; cli 129 files, 3,169 tests and 1 skipped; drt 51 files, 1,114 tests and 1 skipped. 8b3707f1a is that head put on today's main; outside of `.plan` nothing differs.
- **Red first and green in the repeat alone, neither from this task:** `tests/heavy-queue.test.ts` (the time limit of a row; its repair a49ba44da follows in the next round) and `tests/pipe-11-lean-run.test.ts` (it waited for a real build in the same tree; its repair comes in a later round).
- **Two leftovers, both accepted only where an error of TypeScript is silenced:** `namespace N { await using q = x }` (TS2852), for most settings; and a decorator on a parameter without `experimentalDecorators` at target esnext (TS1206), which is older than this task.
- **Not run:** `pnpm check`; the mutants of both parts, so their box stays open. The numbers above do not hold the stress part of front.

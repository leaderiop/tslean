---
id: T-P6-740
title: "One silenced type error stops the Lean build of the whole project"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-30T23:09Z
size: M
priority: normal
depends_on: [T-P6-732, T-P6-739, T-P6-762]
human_gate: null
touches:
  - "packages/front/src/silenced-errors.ts"
  - "packages/translate/test/silenced-type-errors.test.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/test/absent-receivers.test.ts"
  - "packages/front/src/silenced-errors.ts"
  - "packages/front/test/generic-type-declarations.test.ts"
  - "packages/front/test/fixtures/generic-type-instances/**"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/supplied-function-hand-off.test.ts"
  - "packages/front/test/fixtures/supplied-function-hand-off/**"
  - "vitest.config.ts"
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/fixtures/silenced-type-errors/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P6-740 — A silenced type error stops the Lean build

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685.

## Goal
A declaration whose emitted text Lean would refuse, because a value under a silenced error does not have the type of its place, is refused at the declaration with a code. The rest of the project builds.

## Why
No theorem about such a program is false, but one line stops the build of every module that needs it. Each under `// @ts-ignore`, accepted today:
- `"3" === n`, `n !== "3"` (TS2367) and `case "1":` at a number (TS2678)
- `s.length` at `string | null`, `xs.length` at `xs?: number[]`, `a.v` at `{ v: number } | null` (TS18047, TS18048), `xs[0].v` with `noUncheckedIndexedAccess` (TS2532)
- `"a".split(1)` (TS2769), `xs.sort((a, b) => a > b)` (TS2345)

Without a silenced error: `a ?? 9` at a text or a boolean that has no nil (`Type mismatch JsNum.int 9`), found by the census of T-P6-732.

The ten programs are examples. The cause is general: an operand, an argument or a receiver is emitted at the type of its place, and nothing asks whether its own type fits.

## What is left since T-P6-762
T-P6-762 refuses a declaration with a silenced error, but for a list of harmless kinds. So the reads through an absent value, the wrong arguments and the dictionary as a `Map` are refused there (TSL-E254). Left for this task are the comparisons (TS2367 and TS2678 are on that list), a record for each instance of a generic function, `undefined` in the place of a function, and the refusals of the translator, which judges TSIR and not its source.

## Instructions
1. Find the places where the translator emits an expression at a type that is not its own without a conversion. A rule at that step is better than a list of errors.
2. A census of the operators, the calls and the receivers with a value of each other type, under a silenced error, with what Lean and Node say. An accepted program has the value of Node.
3. If a rule needs the number of the silenced error, T-P6-685 has it in the front end (`silencedErrors` in `packages/front/src/project.ts`).
4. The price on the programs of `compare-outputs`. zod and tempo silence TS2322, TS2345 and TS2769, so a refusal of the whole project is too much.
5. Amend `touches` once the place of the rule is known.

## Acceptance criteria
- [x] The programs above are refused at their declaration, or have the value of Node; the rest of their project builds
- [x] No program of the census stops Lean
- [x] The price is written down
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:58Z · obj-O9 · filed
- Taken after T-P6-739, by obj-O9.

### 2026-12-30T23:09Z · obj-O9 · todo → claimed
- Branch `tsl/T-P6-740`, on the head of T-P6-739.

### 2026-12-31T01:11Z · obj-O9 · claimed → review
- Head: f3995a15e on `tsl/T-P6-740`, on ea661168d (T-P6-739). First commit 7a8beaa12.
- **The general cause** has two halves. A read through a value that may be absent was emitted as if the value were there; and an operand, an argument or a source was taken at the type of its place because Lean has one type for both. Both are asked now where the value is used, so the declaration is refused and the rest of the project builds.
- **False results on main that this closes** (each accepted under a silenced error, with another value in Node):
  1. an element, a field or a call read through a value that is absent, where the read is itself optional or `unknown`: `undefined` in the model, a `TypeError` in Node; also after `a?.b` where `b` itself is absent
  2. a loop over a dictionary, and a spread of one: Node throws
  3. a `Record<string, V>` as a `Map<string, V>` and the other way: `m.size` was 1, `undefined` in Node
  4. a `Set<number>` as a `Set<string>`, and the keys of a `Map` in the same way: a loop left the keys out
- **The rules**
  1. `refuseAbsentRead` (front, `lower/expr/field.ts`), TSL-E214: a read or a call through a value that may be `null` or `undefined`, outside of the cut of its own chain (`absentAtRead`, `resultMayBeUndefined` in `narrowing.ts`)
  2. `eq.ts`, TSL-E500: `===` of two values that have no Lean type in common; a `case` label has the type of its own value
  3. `forms.ts`: the separator of `split` is a text and its limit a number; the comparator of `sort` and `toSorted` gives a number
  4. `iteration.ts`, TSL-E500: the iteration of a dictionary
  5. `same-calls.ts`, TSL-E512: a dictionary, a `Map` and the kind of the keys of a `Map` or a `Set` are part of the question whether two types are one
  6. `types/context.ts`, `instanceHandle`: the table that finds the record of an instantiation again is kept by the checker's type and the arguments in force. The checker has one type for the `Box<T>` that a generic function returns, so every instance had the record of the first one. Rule 5 made this visible (`t442boxOfMap` of `unsound-programs` was refused); it is older: a box of a number beside a box of a text, with no silenced error, did not build in Lean. No false result by it was found. Row in `generic-type-declarations.test.ts`, and `boxes` compared with Node
  7. `ownership/external.ts`: what is no function is not called, so `xs.map(text)` no longer stops the extraction with an internal error
- **Refused before already:** a write through an absent value (TSL-E314), destructuring (E230), the spread of an absent list (E100) and object (E216), `in` (E201), a type parameter with a bound that may be absent (E214, E217). `!` and `as` fail in the model, with their assumption. A project without `strictNullChecks` is refused as a whole (TSL-E002, `strictOptionErrors` in `project.ts`).
- **Pairs of types with one Lean type** (`leanType`, `packages/translate/src/types.ts`), the coordinator's list:

  | Pair | Now |
  |---|---|
  | `Map` and dictionary | told apart (rule 5), rows `dictionaryAsMap`, `dictionaryInRecord`, `mapAsDictionary` |
  | `Set` or `Map` with keys of another kind | told apart (rule 5), rows `numbersAsTexts`, `numberKeysAsTexts` |
  | `null` and `undefined`; `T \| null` and `T \| undefined`; also in a field and behind `as` | told apart before (TSL-E305, front end) |
  | function with a rest parameter and one with a list | told apart before (T-P6-255) |
  | a text and a literal type or a union of texts | the value stays the value. A `switch` that covers all cases fails in the model where Node goes on |
  | `T` and `readonly T` | one value in Node too |
  | `Set` and list, tuple and record, `void` and `undefined` | not one Lean type |
  | a function of one `null` or `undefined` and one of no parameter | **open, T-P6-751**: `(x: null) => …` as `() => …`, called with nothing, gets `null` in the model and `undefined` in Node; six other calls of it do not build in Lean |
  | string enums, records and classes with the same fields, records with another tag, tuples in tuples, two library values, an empty tuple and a nil | no difference shown |
- **Census:** operators, calls, receivers and places, each with a value of about 30 types under a silenced error. Three parts, 18,092 programs: 0 declarations that Lean refuses. The values of those that need no external equal Node's, but for `-0` (the model has one zero, by convention). Part 1 and 2 ran before the front rule, part 3 with it; part 3 found the third false result.
- **Census of the pairs:** 17,162 programs over 114 types, on 0652cc649 (before the kinds of keys). 1,406 of them can be run and were compared with Node, the rest is refused or needs an external. Two pairs differ: the sets, closed by 4369725b5, and the function above. 18 declarations stop Lean, all of that function.
- **Results on f3995a15e:** all 582 recordings are what the front end gives; `static-steps` and `source-readers` 0. By the reviewer: 462 of 462 tests in 11 files, with `unsound-programs`, 41 generic forms, keys and dictionaries. On 8dcd77770 (one table and one row less): `source-rows` and `guards` 0, 415 of 415 touched tests, 418 of 418 front tests of generics and instances.
- **Still running on f3995a15e:** `source-rows`, `guards`, the price, and the suites that the price names. They are added here when they end.
- **Price on 4369725b5** (against ea661168d): 9 of 773 recorded programs changed: kept-functions, supplied-function-hand-off, false-theorems, literal-at-a-record, no-prototype-record, tested-claimed-nil, unsound-programs and its part `outside`, variant-in-map. All are the word `Record<…>` in a refusal, or new rows, but one form of unsound-programs, `t442boxOfMap`, which was refused too much and which f3995a15e repairs. Since then two recordings changed, unsound-programs and name-capture.
- **Mutants by hand:** 49 on the rules, 39 killed, six of them only by rows that were added for them. Ten live:
  - four can only make a check stricter: in `mayBeCalled` the answers for an alias and for a type without a declaration; in `resultMayBeUndefined` one of the two numbers by which the overload is known
  - a `case null` label typed as a number: a `null` operand is asked by its value first
  - in `absentAtRead`, whether the type admits `undefined`: no row shows a difference, as the caller has asked the model's type before
  - three in `structural.ts` that keep or look up a record by the type's number alone, with the other side unchanged: nothing is found again, so the type is mapped once more to the same record
  - in `#keyOf`, a key type that is an alias: no row shows it here; T-P6-751 has one that kills it
- Whole suites: in the gate. Flakes: none.

### 2026-12-31T01:11Z · obj-O1-rev-262 · review → done
- Reviewed: f3995a15e on `tsl/T-P6-740`, which stands on ea661168d (T-P6-739). **Approved.** No code of mine is on the branch.
- **Tried against Node 26.13.0 at 0, 1 and 2,** the Lean built and evaluated: 168 forms whose type error a comment silences (reads, calls, writes, destructuring and spread on a value that may be absent, `null`, type parameters, `!` and `as`), silenced calls inside a chain, valid chains, 34 comparisons, and a dictionary beside a `Map`. No wrong value and no error of Lean. With `strictNullChecks` off the project is refused (`TSL-E002`).
- **Found in the review and repaired in this task:** `a?.b.c` where `b` itself may be absent; a call of a library function on an absent receiver (`at`, `get`); and a dictionary taken for a `Map` or the other way round, 8 forms wrong before.
- **The kinds of keys** (4369725b5): 24 forms of mine on this head and on the one before it. The 5 silenced ones whose keys are of another kind were wrong before and are refused with `TSL-E512`. The 12 valid ones that were accepted before are accepted and right, among them `"a" | "b"` as `string` and `1 | 2` as `number`. The front end refuses the other 7 on both heads.
- **The record of an instance** (8dcd77770): the author's price found that every instance of a generic function shared the record of the first one; none of my trials had shown it, as no type parameter was filled with a `Map`. 41 forms of mine after that, on ea661168d, 4369725b5 and 8dcd77770: boxes, pairs, lists, generic unions, trees, anonymous records, and generics of another module, each with maps, dictionaries, sets and numbers side by side. No wrong value and no error of Lean on any of the three; 8dcd77770 accepts every one that the base accepted, and more. f3995a15e takes away a counter that outlived an extraction (`src-memo-order` was red for it) and gives the same in all of them.
- **Ran on f3995a15e:** the touched test files with `unsound-programs`, `src-memo-order` and three that read `name-capture`, 11 files, 462 of 462 green; the 41 generic forms, the 24 of the keys and the dictionaries beside a `Map` again. `static-steps` and `source-readers` exit 0. `guards` and `source-rows` were 0 on 8dcd77770, and the earlier trials (168 silenced forms, chains, comparisons) ran there last.
- **Taken from the author, not run by me:** the 582 recordings, both census parts and the mutants. Of the ten that live I read the reasons; none of them takes a refusal away that a row or another question does not hold, and the one for a key type that is an alias has its row in T-P6-751.
- **Open when this was written,** and running at the author on f3995a15e: `source-rows`, `guards`, the price and the suites that the price names. On 4369725b5 the price was 9 of 773 programs, and it is what found the shared record. A fault in one of them reopens the task.
- **Not closed here:** a function of one `null` or `undefined` that is taken for one of no parameter still gives another value than Node under a silenced error, and some calls of it do not build in Lean. So the criterion "no program of the census stops Lean" holds but for this one function, which has its own task, T-P6-751.
- Whole suites: in the gate.

### 2026-12-31T01:22Z · obj-O9 · note
- **The join** with T-P6-683, T-P6-722 and T-P6-745: branch `tsl/T-P6-740-R7-6` on e54449eec.
  - `eq.ts` (T-P6-683, -0): the question whether both sides have one type comes first, and only then the label 0, which -0 matches too. So a `case 0` at a text is refused, and at a number it is asked as T-P6-683 asks it. New row `zeroCaseOfText`.
  - `stmt.ts` (T-P6-722): the two sides do not touch the same statements. T-P6-722 took names out of the imports, and this task needs none of them: it changes the type of a `case` label only.
  - The test takes `numberTerm` from `support/scalar-terms.ts` (T-P6-745). Every recording was made again: one moved, unsound-programs.
  - 1,096 of 1,096 tests in 33 files, with the rows of the three tasks that read `eq.ts` and `stmt.ts`; `static-steps` and `source-readers` 0.
- **On f3995a15e**, open in the handoff: `source-rows` and `guards` 0. Price against ea661168d: 10 of 774 recorded programs changed. Nine are those named above, with the word `Record<…>` or new rows. The tenth is constants-of-a-type: the instance of `id` at a text had the record of `T<"a" | "b">`, the first one, and has `T<string>` now; its suite is green.

### 2026-12-31T01:51Z · obj-O9 · note
- **Found after the handoff.** The wide list of tests on f3995a15e ended with 3,177 of 3,179 green. The two red rows are real: `lower-panic.test.ts` and `lower-panic-fixtures.test.ts` name `resultMayBeUndefined` (`narrowing.ts`, 766d1c9b8), whose reads of the parts of a signature stood outside of `certain` and were reached by no fixture. PROTOCOL §7 names these files for a front change, and they had not been run on that code before the handoff.
- **Repaired in d3dd45ce3:** the parts are read inside of `certain`; new fixture `panic-chain-results` with its target and eight pairs in the sweep. The rule is the same.
- **On d3dd45ce3:** the four `lower-panic` files whole, `deep-types-cost`, `construct-coverage` and the touched tests, 760 of 760 in 12 files; 578 recordings are what the front end gives; `static-steps`, `source-readers`, `source-rows`, `guards` 0; `check-gate-readers` ok.
- **Open:** one run of all affected suites on the head that stands on the repaired T-P6-683.
- **The label 0 and -0, on the join with T-P6-683 and T-P6-748,** read by the reviewer and now run: rows `zeroLabel` (a `switch`), `zeroTag` (`e.tag === 0`) and `zeroTagLabel` (a `switch` on `e.tag`), each with -0, 0 and other numbers, compared with Node in the real Lean compiler. Without `== negZero` in `eq.ts` the test is red. Before, only `label` of `two-numbers.test.ts` (T-P6-683) ran a `switch` with -0, and no row asked a tag. 14 forms by hand agree with Node in 56 of 56 answers. A union told apart by a number is refused (TSL-E103), so its tag never reaches Lean.
- **Three old rows were red** in `mutation-expr-s02.test.ts` and `mutation-expr-s08.test.ts`, found by obj-O6 in the whole translate suite of T-P6-731's join. The source stays; the rows had expectations from before this task. Two asked for a term that Lean refuses, tried with each: `g == ()` for a library value of an unknown type, and `==` of a `JsNum` and a `JsString`. The third asked for the reason of a tuple where a tuple meets a number; the refusal now names the two types. Two tuples, one of them optional or not, keep the reason of a tuple, and have a row now.
- **No program without a silenced error is lost by this:** 23 comparisons by hand, translated by main and by this task. The one that differs is an optional number against a nullable text under a comment.
- **Open, found by the reviewer:** the refusal of `===` says "no value is of both types", which is false for `twoAbsent(a: number | undefined, b: string | undefined) { return a === b }`. TypeScript accepts it without a comment, and Node gives `true` for two `undefined`. The refusal is right, as Lean has no `==` of the two types and main's term does not build; its reason is not. A small commit after the landing gives a reason that is always true, corrects the comment in `eq.ts`, and adds this program as a row.

### 2026-12-31T05:56Z · obj-O9 · done → review (smaller, on T-P6-762)
- **Head:** 75be8a3e9 on `tsl/T-P6-740-R11`, on fc498c697 (T-P6-762). This entry is a commit of the task file alone. The approvals above are for the earlier content; the whole difference is read again.
- **Out,** since TSL-E254 refuses each such program: rule 1 above (`refuseAbsentRead`, `absentAtRead`, `resultMayBeUndefined`, `isChainLink`), the function `mayBeCalled` of rule 7, the fixture `panic-chain-results`, and the rows for accepted reads that guarded rule 1.
- **Shown by a run,** not by reading alone: both functions noted their hits on 47b17afc6 and refused nothing, over the recorded programs and five corpora (438 answered) and 111 programs that tests write. `refuseAbsentRead`: 6 hits, each in a declaration that TSL-E254 refuses. `mayBeCalled`: 3 hits in accepted ones, `sort(undefined)` and `toSorted(undefined)`. 34 programs ended with a refusal of the project and were not looked at.
- **Kept of rule 7:** a value of the type `undefined` in the place of a function is called by nobody (`ownership/external.ts`). Main refuses `xs.toSorted(undefined)` over lists, maps, sets or dates with the false reason that the function's body is not in the program. Row `noComparator`; for 14 element types the condition answers as the function did.
- **Kept:** rules 2 to 6. TypeScript cannot reach the iteration of a dictionary, or a dictionary as a `Map`, without an error that TSL-E254 refuses, so their rows are built by hand (`silenced-type-errors.test.ts`, `convert.test.ts`).
- **New rows:** `splitUpToAbsent`, a limit of `split` that is `undefined`: TypeScript allows it, and the call is an external, of which nothing is known. `absent-receivers.test.ts` holds the code of each refused read, so a nil read put on the list of harmless errors turns a row red; a sentence at `HARMLESS` says so.
- **Price** against fc498c697: 10 of 776 programs changed, 2 new. No declaration of the ten has another status. Changed are the word `Record<…>` in refusals, the records of generic instances (constants-of-a-type, unsound-programs) and the row `noComparator`.
- **Green on 75be8a3e9:** guards, static-steps, source-readers, source-rows; `check-gate-readers.mjs --any --since 0`; `record-tsir --check`; 10 test files with 482 rows, the touched ones with unsound-programs and overloaded-functions; `lower-panic*`, deep-types-cost and construct-coverage, 591 rows.
- **Not run by me:** the whole suites of front, translate, drt and cli, and throw-free. The mutants above were not run again; those of the removed functions are void.
- **For others:** T-P6-767 changes `convert.ts` and `type-relations.ts` too, and should stand on this.

### 2026-12-31T07:53Z · obj-O1-rev-262 · review → done
- **Approved:** 75be8a3e9 with the handoff 48331e454. The `done` of 01:11Z was for the earlier content and too early; this entry takes its place. I read the whole difference to T-P6-762 again.
- **Kind of change:** wide (PROTOCOL §9.2). The wide run is two holds of landing place 1, on code that differs in three files of T-P6-757 in `packages/cli` only. Head 3abd5d903 on main fd022f430, files run / reused, all green: front 367 / 5, translate 431 / 4, drt 51 / 0, tsir 41 / 21, smt 20 / 3, script-tests 118 / 66, features 12 / 3; among them `lower-panic*`, `deep-types-cost`, `construct-coverage` and `lean-of-recordings.test.ts`. Head ba79ebde0 on main fa4ace8a7: cli 52 / 60 and the other suites green, five of the six throw-free shares green. The sixth was red in `literal-of-many-elements/refused.ts#joinedList` alone, a row of T-P6-256 at Lean's limit of heartbeats, which T-P6-768 repairs. The entry stands on b6c66097f, which has these commits unchanged. **Open when I write this:** throw-free whole together with T-P6-768, and the gate readers. The landing merges only when both are green.
- **What went out:** the front end's own rule for a read of an absent value. None of it was on main. The author's run over the recorded programs and five corpora shows that it acted only where TSL-E254 refuses. The same run found that `mayBeCalled` was still needed for `toSorted(undefined)`; one condition does that now.
- **What holds in its place:** `absent-receivers.test.ts` has the code of each of its 40 refused reads, so a nil read put on the list of harmless errors turns a row red.
- **What stays:** the refusal of a comparison of two types, a record for each instance of a generic function, and the translator's refusals for a dictionary. The source cannot reach the last ones any more, so their rows are built by hand.
- **Open, my finding, filed as T-P6-761:** the refusal says "no value is of both types" for `number | undefined` against `string | undefined`. `undefined` is of both. The refusal is right, because Lean has no `==` of the two; the reason is false. No verdict is wrong.
- **By the author, green on 75be8a3e9:** guards, static-steps, source-readers, source-rows, the gate readers, the recordings, 10 test files (482 rows), and `lower-panic*` with deep-types-cost and construct-coverage (591 rows).
- **Mistakes by hand:** by the author on the earlier content, each killed; not run again. None by me.
- **What my first review missed:** the row `mapByText` in `silenced-type-errors.test.ts`. Node throws there, the TSIR said `effects.throws: false`, and no assumption covered it. T-P6-762 refuses the program now. The next reader looks at this: where a row says that Node throws, what do the TSIR and Lean say, and which named assumption covers the difference?
- **On the landing base:** T-P6-659 and T-P6-514 (`tsir/0.21`). All commits are equal in the range-diff; one new commit makes the recordings again. I compared the 580 common recordings field by field: only the tenth assumption, the version, the content hash and `noConstruction` on 20 records differ.

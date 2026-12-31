---
id: T-P6-751
title: "Two types with one Lean type are asked for what Lean does not say"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-31T00:18Z
size: M
priority: normal
depends_on: [T-P6-740]
human_gate: null
touches:
  - "packages/translate/src/same-calls.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/silenced-type-errors.test.ts"
  - "packages/translate/test/lean-types-that-say-less.test.ts"
  - "packages/translate/test/fixtures/silenced-type-errors/**"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-751 — Two types with one Lean type

> **Filed 2026-12-31T00:18Z under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order, from T-P6-740.

## Goal
Where the Lean type of a TypeScript type does not say all that Node can see of a value, the two source types are compared. A value under a silenced error is then refused, or has the value of Node.

## Why
The translator takes a value at the type of its place when both have one Lean type. A comment can silence the error that TypeScript reports there. T-P6-740 closed two pairs that gave a wrong value: a dictionary as a `Map`, and a `Set<number>` as a `Set<string>`. Each was found by a program that showed it, and each has a repair of its own.

## Instructions
1. Finish the census of the pairs (17,162 programs, started in T-P6-740): string enums, records and classes with the same fields, records with another tag, `[a, [b, c]]` and `[a, b, c]`, a function of no parameter and one of an `undefined`, two library values, an empty tuple and a nil, literals of numbers and booleans.
2. The cause instead of the pairs: a list of the Lean types that do not say everything, each with what is missing (`JsMap`: plain or not, the kind of the keys; `JsSet`: the kind of the keys; `Unit`; `Option`; `TslValue`; a function: rest). A rule that compares the source types there.
3. A row that fails when `leanType` gets a new Lean type that is not on the list.
4. For each pair: told apart, or one line why Node cannot tell them apart.
5. A key type that is an alias (`setKey(unaliased(…))` in `same-calls.ts`): a row, or the call goes.
6. The price on the programs of `compare-outputs`.

## Acceptance criteria
- [x] No program of the census has another value than Node
- [x] A row fails for a Lean type that is not on the list
- [x] Each pair of T-P6-740's table that is "not shown yet" has its answer
- [x] The price is written down
- [x] Hand-applied mutants of the rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T00:18Z · obj-O9 · filed and claimed
- Branch `tsl/T-P6-751`, on the head of T-P6-740.

### 2026-12-31T03:26Z · obj-O9 · claimed → review
- Head: d13fabf92 on `tsl/T-P6-751-R8-2`, two commits on T-P6-740 (a53fbee82), on T-P6-748 and place 2's ef4c660ca. In the gate of place 1 it stands on b02c038ec as part of b0101aa1e, all commits equal.
- **False result on main that this closes:** a function that reads a `null` or an `undefined`, taken for one of no parameter under a silenced error. `const f: () => number = (x: null) => …` got `null` in the model and `undefined` in Node. Some calls of it did not build in Lean at all (18 declarations of the census).
- **The rule** (`same-calls.ts`): a function of no parameter is another type than one that reads a nil, so this is refused (TSL-E512). The other way stays valid: a function that reads nothing is handed the nil and drops it. An `Option` of Effect, an object in JavaScript, is told apart from a value that may be absent.
- **The cause instead of the pairs:** `lean-types-that-say-less.test.ts` has a sample of every kind of type and of declaration, with the constants that the Lean type of a record leaves out and with a function that says what it throws, and compares each pair that has one Lean type with a list of those that may pass for one another, each with its reason. A new kind of type or declaration does not compile there until it has a sample; a new pair is red until it is told apart or explained. A second row asks the same inside of a list, a tuple, an option, a parameter and a `Map`.
- **The pairs that were "not shown yet" in T-P6-740,** each with its answer on that list: string enums and texts, numbers and booleans with their literals, records and classes with the same fields, records with another tag, tuples in tuples, two library values, an empty tuple and a nil. None gives a program another value than Node. A tag that the value has not is refused where it lands or is read (TSL-E500): rows `tagAsOtherTag`, `noTagAsTag`, `tagsInAList`; 28 more forms by hand, no wrong value.
- **Key types that are an alias:** rows `Map<Id, number>` and `Set<Id>`, and `idKeys` compared with Node. They kill the mutant that T-P6-740 left live.
- **Dropped:** a rule in `convert.ts` that kept a function of no parameter as it is at such a place. Without it the value is the same and no recorded program changes.
- **Mutants by hand:** 6 on the rule, all killed: a function of no parameter, an `Option`, a key type that is an alias, a dictionary, the kind of the keys of a set, a rest parameter.
- **Price** against T-P6-740 (2b6828d3e), measured on e681990ff, which has the same translator; the front end differs only by T-P6-748, which moved no recording: 1 of 777 recorded programs changed, silenced-type-errors, by its own new rows.
- **What the list proves:** that no new pair goes unseen. That each listed pair does no harm rests on the reason beside it, which that test does not run. For `throws`: no annotation says what a function throws, and whether it throws is asked where the function is named (`refineThrowEffects`), not of its type.
- **A wide change:** `same-calls.ts` judges most programs.
- **Files of PROTOCOL §7:** no front source is changed, so I ran `lower-panic*`, `deep-types-cost` and `construct-coverage` for T-P6-740 only (green on d3dd45ce3). T-P6-748 has changed the front end below since then, and the gate named below runs the front suite whole.
- **Forms by hand:** 28, no wrong value.
- **Census of the pairs,** 17,162 programs, whole on this head: 1,341 modules had a value to compare, which gives 5,364 answers. 5,080 are those of Node; in 284 the model stops; none differs. No emitted declaration has an error in Lean.
- **Green on this head:** `record-tsir --all` wrote and dropped nothing; the four gate parts (static-steps, source-readers, source-rows, guards) exit 0; `check-gate-readers.mjs --any --since 0` ok; silenced-type-errors and lean-types-that-say-less, 6 of 6.
- **Whole suites and `features/`:** open. The gate of landing place 1 on b0101aa1e, started 04:04:55, is the wide run of this task; its result decides.

### 2026-12-31T05:56Z · obj-O9 · review (on T-P6-762)
- **Head:** 2c920293f on `tsl/T-P6-751-R11`, on 75be8a3e9 (the smaller T-P6-740). This entry is a commit of the task file alone. The rule and the list are as the entry above says.
- **Changed since T-P6-762:** the false result of the entry above is now refused in the front end (TSL-E254), since each program that showed it has a silenced error. The rule of the translator stays, because it judges TSIR and not its source. The rows `calledWithNothing`, `tagAsOtherTag`, `noTagAsTag` and `tagsInAList` ask for the front end's refusal.
- **Price:** the one recording that differs from T-P6-740 is silenced-type-errors, by its own rows.
- **Green on 2c920293f:** tsc, guards, static-steps, source-readers, source-rows; `check-gate-readers.mjs --any --since 0`; `record-tsir --check`; 11 test files with 484 rows.
- **Not run again on this head:** the census of 17,162 programs, the mutants, the whole suites. `lower-panic*`, deep-types-cost and construct-coverage are green on 75be8a3e9; no front source differs here.

### 2026-12-31T07:53Z · obj-O1-rev-262 · review → done
- **Approved:** 2c920293f with the handoff of f7ecf1b2d (before: d13fabf92; the range-diff shows the same rule and list).
- **Kind of change:** wide (PROTOCOL §9.2). The whole run is one hold for T-P6-740, T-P6-751 and T-P6-761 together: two holds of landing place 1, on code that differs in three files of T-P6-757 in `packages/cli` only. Head 3abd5d903 on main fd022f430, files run / reused, all green: front 367 / 5, translate 431 / 4, drt 51 / 0, tsir 41 / 21, smt 20 / 3, script-tests 118 / 66, features 12 / 3; among them `lower-panic*`, `deep-types-cost`, `construct-coverage` and `lean-of-recordings.test.ts`. Head ba79ebde0 on main fa4ace8a7: cli 52 / 60 and the other suites green, five of the six throw-free shares green. The sixth was red in `literal-of-many-elements/refused.ts#joinedList` alone, a row of T-P6-256 at Lean's limit of heartbeats, which T-P6-768 repairs. The entry stands on b6c66097f, which has these commits unchanged. **Open when I write this:** throw-free whole together with T-P6-768, and the gate readers. The landing merges only when both are green.
- **Read:** the rule in `same-calls.ts`, the list of the pairs with one Lean type, and the join with the new rows of T-P6-740, where lines of both sides were kept.
- **What the list proves, and what not:** that no NEW pair goes unseen. That a listed pair does no harm rests on the reason beside it.
- **Census by the author on d13fabf92:** 17,162 programs, 5,364 answers: 5,080 are those of Node, in 284 the model stops, none differs, and no emitted declaration has an error in Lean.
- **By the author, green on d13fabf92:** recordings, the four gate parts, the gate readers, `silenced-type-errors` and `lean-types-that-say-less`. Six mistakes in the rule, each killed; none by me.
- **`lower-panic*`, `deep-types-cost`, `construct-coverage`:** run by the author before T-P6-748 changed the front end below. On the present base they are in the gate.
- **Since T-P6-762:** no program from source reaches the function rule in the translator any more; the front end refuses each (TSL-E254). The rule stays, because the translator judges TSIR. Rows from hand-made TSIR and the list of pairs hold it.
- **Not run again on the new head:** the census and the mutants.
- **On the landing base:** T-P6-659 and T-P6-514 (`tsir/0.21`). All commits are equal in the range-diff; one new commit makes the recordings again. I compared the 580 common recordings field by field: only the tenth assumption, the version, the content hash and `noConstruction` on 20 records differ.

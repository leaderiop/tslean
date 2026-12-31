---
id: T-P6-659
title: "The TSIR says why a class has no constructor function"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-31T03:21Z
size: M
priority: normal
depends_on: [T-P6-657, T-P6-456, T-P6-680, T-P6-694]
human_gate: null
ccr: CCR-EL-648
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/**"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-648.md"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-659 — why a class has no constructor function

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, from T-P6-657.

## Goal
The record of a class in the TSIR says when no code gives its fields a value, and `drt` runs the members of such a class.

## Why
A class without the function `C.constructor` in the TSIR is one of two things: nothing in the class or its bases gives the fields a value (`readonly x!: number`), or there is such code and the front end does not model it. Only of the first may a comparison make an object by filling the fields with drawn values. T-P6-657 has `throw-free` read the source for that. `drt` cannot, since it works from the TSIR, and runs no such member.

## Instructions
1. The marker stands on the record, optional, and is refused in a document of an older version. It is written when neither the class nor a base has a constructor, an initialiser, a private name or an accessor named like a field.
2. It is a new schema version, and every recording holds the version: b4ee95bf6, the last one read for this, changed 469 files. So land it together with the next schema version that comes for another reason, not alone.
3. `throw-free` takes the marker in place of its reading of the source, which goes away.
4. The oracle and the runner of `drt` get the filled object: `Object.create` on the prototype, then the own fields in the order of their declaration. The report counts it as a kind of its own, "fields filled", never as made by `new`.

## Design (written before the code, 2026-12-31)
**The field.** `noConstruction?: true` on a `record` declaration, from `tsir/0.21` on. It says: `new C` runs no code that gives a field a value, since neither the class nor a class that it extends has a constructor or an initialiser. Any other value than `true` is refused.

**When the front end writes it.** Only for a class that it admits as a record, and only when all of this holds for the class and for each class that it extends, read from the shape of the class (`RecordClassShape`), not from the text again:
1. no constructor, also not one that the front end refuses;
2. no field with an initialiser, also not one that it refuses;
3. no field with `declare`, which says that other code gives the value;
4. no interface that merges with the class, so that the fields are not all in its body;
5. no accessor with the name of a field;
6. there is at least one field, own or inherited.

What refuses the class as a whole (a decorator, a private name, a set accessor, a static field or block, a base that is not of the program) leaves no record, so nothing is said. A class of the adapter (`Data`, `Schema`), an interface and an alias never have the field.

**What its absence means:** not known. There is no value for "some code gives them", so that no reader can take one for the other.

| Document | Reads as |
|---|---|
| up to `tsir/0.20`, without the field | not known. It is never read as "no code gives a value" |
| up to `tsir/0.20`, with the field | refused, as with each new key |
| `tsir/0.21`, without the field | not known: there is such code, or the front end does not say |
| `tsir/0.21`, `noConstruction: true` | `new C` runs no code that gives a field a value |

The decoder also refuses `noConstruction` on a record without a field, and beside a function `C.constructor` of the same class: the two contradict each other.

**What `drt` does with a method or a get accessor of an exported class:**

| The TSIR has | `drt` |
|---|---|
| the function `C.constructor` | as today: the constructor makes the object |
| no such function, `noConstruction: true` | draws a record of the class. In Node the object is `Object.create(C.prototype)` with the fields defined on it as own properties, writable and enumerable (nothing of the prototype runs), in the order of their declaration; an optional field that is absent has no key. Lean gets the record. Counted apart, as "fields filled" |
| neither | runs no such member. The reason: the model has no constructor of `C`, and the TSIR does not say that `new C` gives its fields no value |

Everything that refuses an entry today still does: a member that writes an object, an Effect, a type without a codec. Statics and `C.constructor` do not change.

**What an agreement on a filled object says.** The model claims the member for each record of the type, so a difference on a drawn one is a difference of that claim. Other code can still give the fields values that belong together: a static method, an instance method, a cast and a write, a decoder. Then `drt` runs also on objects that no program makes. That goes into the blind spots of the report. A difference says beside itself that the fields were filled and `new` did not make the object, and no sum that a gate or a verdict reads takes such an object for one that `new` made.

**`throw-free`** takes the field in place of its reading of the source (`throw-free-classes.ts`, which goes away). It has two reasons for "no object" today, "the constructor is refused" and "the class is not read". They become one, since the TSIR does not tell them apart. The functions that are filled have to be the same as before; one that is not is named in the handoff.

**Kind of change:** wide (PROTOCOL §9.2). A new schema version changes every recording and what `drt` runs, so it needs one run of all affected suites on the last head.

Read by obj-O1-rev-262 on 2026-12-31. A first text counted a class with a static method as "not known"; he found that this does not make the sentence true, because an instance method can do the same, so the field speaks of `new` alone.

## Acceptance criteria
- [x] The marker is on each class of the first kind and on none of the second; a row for each cause of the second.
- [x] The reading of the source in `throw-free` is gone, and the same functions are filled as before.
- [x] `drt` runs the members of `Point`, `Entity` and `Tag`, and a fault planted in one is found.
- [x] The report of `drt` counts "fields filled" apart, and its reason that names this task is gone.
- [x] A value that differs from Node goes to the coordinator at once.
- [x] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30 · obj-O6 · plan amendment, by the coordinator's order
- Neither T-P6-680 nor T-P6-683 plans a new schema version (their author, 2026-12-30). So this task goes behind T-P6-456 as the last change of the recordings, on top of T-P6-694 and T-P6-680, which make recordings again. If another task takes a new version after all, the two share one number and land in one round.

### 2026-12-31T03:48Z · obj-O5 · claimed → claimed (the code is written; the wide round is open)
- Did: the field `noConstruction` and `tsir/0.21` (`schema.ts`, `version.ts`); the front end writes it (`constructsNothing` in `class-shape.ts`, `collect.ts`); the entry of a member takes a record of the class where the field stands (`oracle.ts`), and `drt` fills the object and counts it as "fields filled" (`as-called.ts`, `run.ts`, `drt-corpus.ts`); `throw-free` reads the field, and its reading of the source is gone (`throw-free-classes.ts` and its test); specs 005 and 009, CCR-EL-648.
- Kind of change: wide (PROTOCOL §9.2). It needs one run of all affected suites on the last head.
- Acceptance: `npx tsc -p packages/tsconfig.json` exit 0. The gate's parts static-steps, guards, source-rows, test-lists and documents exit 0 on 90fa95cc6, and `check-gate-readers.mjs --any --since 0` exit 0. source-readers exit 1 there: the new test starts Lean and was not in `SPAWNING_TESTS`; it is added in the commit of this entry, after which that part has to run again. `drt-filled-objects.test.ts` 4 passed with the real Lean, a fault planted in `Tag.m` among them.
- Red until the recordings are made again: three rows of `packages/tsir/test` that compare with the version in the manifest of the goldens (`tsir/0.20`).
- Probes: 13 hand mutants, 13 killed. In the first run the six of `class-shape.ts` survived, because the list ran by the name of the task and the front-end test did not carry it; it does now, and the six were run again.
- Regenerated artifacts: one new recording, for `drt-filled-objects.test.ts`. The goldens and all other recordings are not made again yet.
- The list `not-compared.json`: 13 functions with "the constructor of its class, or an initialiser, is refused" and one with "its class is not read from the source" are now 14 with one reason. The other 68 entries are as before. The list was changed by hand, and the comparison has not run on it.
- Deviations: none.
- Open: whether the same functions are filled as before (18 were, by value) is not shown yet; that comparison needs the new recordings.
- Next: onto main after T-P6-456; then the goldens and recordings, the comparison of the filled functions, the six shares of `throw-free` and the affected suites; then the review by obj-O1-rev-262. T-P6-514 goes on top, so that the recordings are made once.

### 2026-12-31T04:05Z · obj-O5 · claimed → claimed (after the reading of the code)
- Correction of the entry before: `drt-filled-objects.test.ts` has 2 tests, not 4. The 4 were those of `class-no-construction.test.ts`, read from the same log. Both of the 2 pass on the content of this commit, with the real Lean; the planted fault in `Tag.m` is one of them.
- obj-O1-rev-262 read the code at d2639d018: yes to the content, no `done`. Two changes from it: the decoder refuses the mark beside `constants`, which are not among the fields that a reader fills; `Twice` and `Reads` of the fixture stand in a file of their own, `accessor.ts`, because T-P6-762 will refuse the declarations of a file with a silenced error.
- Acceptance: `no-construction.test.ts` and `class-no-construction.test.ts` 33 passed; the recording of the fixture made again.
- Next: when T-P6-762 is below, `Twice` is refused, so its place in `class-no-construction.test.ts` changes, and the rule about accessors needs another row or goes. The rest as in the entry before.

### 2026-12-31T04:40Z · obj-O5 · claimed → claimed (on T-P6-762, the row of the accessor)
- On fd52a85a1, the first judged head of T-P6-762, without a conflict; every earlier commit is the same in the range-diff. The branch moves again when T-P6-762 has its last head.
- `Twice` had an error of TypeScript that a comment silenced, and T-P6-762 refuses such a declaration. It is now a field in the place of an abstract getter of its base, which TypeScript accepts, so a program still reaches the rule in `constructsNothing`. Without that rule the test is red.
- The row is no proof that the mark would be false for `Twice`: in Node `readonly t!: number` makes an own field there, and the mark would be true. Leaving it out only loses a filled object. The rule stays for a getter that has code.
- The functions that throw-free fills by value are the same 18 by name: the old rule on the 452 recorded programs of main, against the new front end on the six projects with members of a class without a constructor function. That says which are filled, not what Node and Lean give; the six shares of throw-free are still to run.
- The goldens are on the branch of T-P6-514, which lands with this task. Open: the recordings, the DRT pin, the verify report and its digest, the six shares, and the wide run on the last head.

### 2026-12-31T05:55Z · obj-O5 · claimed → review (on the last base)
- On the join of T-P6-762 (7e63f0287) and T-P6-764 with T-P6-747, T-P6-267 and T-P6-304 (db3262f52), without a conflict in the code; the commits of the code are the same in the range-diff.
- The generated files are in the branch of T-P6-514, and its handoff says what moved. Open: the wide run, which is the landing gate of both.

### 2026-12-31T06:47Z · obj-O1-rev-262 · review → done
- **Approved:** b42fd02a6, with the generated files and the handoffs in 04d6f1629 of T-P6-514, which lands with it.
- **Kind of change:** wide (PROTOCOL §9.2): a new field of the TSIR, `tsir/0.21`. The wide run is one hold for T-P6-659 and T-P6-514 together: green, 29 checks, no red, on 7f540d438, which is this branch on main 45b3246a9 (all 21 commits equal in the range-diff). Whole suites there, files run / reused: front 366 / 5, tsir 41 / 21, drt 51 / 0, translate 427 / 3, cli 104 / 7, script-tests 63 / 0, features 15 / 0. Also `drt-pr`, `qadi-e2e`, the six shares of throw-free and `record-tsir --check` (580 recordings). `lean-build` is kept from before. The gate does not ask for `smt` when `packages/tsir` changes, so I ran it on 7f540d438: 23 files, 427 tests, green.
- **Read:** the design, the rule in `constructsNothing`, the decoder, drt and throw-free. The mark speaks of construction alone: `new` gives the fields no value. Two changes asked, both made: the decoder refuses the mark beside `constants`, and the class with a silenced error had to go.
- **One row is careful and no proof:** for `Twice` in `accessor.ts` the mark would be true in Node. Not marking it only loses a filled object. The rule stays for a getter that has code.
- **By me:** all ten commits are equal in the range-diff from the head that I had read to this one. I read the classes of the three functions that throw-free does not compare, and the reason in the list is true for each.
- **By the author:** the same 18 functions are filled as before, by name, and 12 of the new fixture; the six shares green on 7e6215b36.

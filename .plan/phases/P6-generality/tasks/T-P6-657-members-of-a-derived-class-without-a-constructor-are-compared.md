---
id: T-P6-657
title: "No comparison runs a member of a class that writes no constructor"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T20:33Z
size: M
priority: normal
depends_on: [T-P6-610]
human_gate: null
ccr: CCR-EL-647
touches:
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/not-compared.json"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/**"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/**"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr/class-members.ts"
  - "packages/front/test/derived-class-constructor.test.ts"
  - "packages/front/test/fixtures/derived-class-constructor/**"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/fixtures/panic-module-state/**"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/*/test/recorded/**"
  - "scripts/throw-free.mjs"
  - "packages/front/src/types.ts"
  - "packages/front/test/augmented-class.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
  - "packages/translate/test/support/throw-free-classes.ts"
  - "packages/translate/test/throw-free-classes.test.ts"
  - "packages/translate/test/oracle-class-members.test.ts"
  - "packages/cli/test/derived-class-constructor.test.ts"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-647.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P6-657 — members of a class that writes no constructor

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order, who ranks it high: first among the normal ones. Found in the repair of `throw-free` for the landing of T-P6-610. Obj-O6 takes it after T-P6-647 and T-P6-256.

## Goal
The members of `class P { … }` and of `class D extends B { … }` that write no `constructor` run on an object that Node and Lean both make, in `drt` and in `throw-free`.

## Why
Neither compares them today: the TSIR has no constructor of such a class, so Lean has none to call. On the list `not-compared.json` 27 functions have the reason "no object: Lean has no constructor of its class": 5 of `Longer` (`drt-blind-spots`), 3 of `Wider` (`throw-free-compared`) and 19 old ones, which had "Node: not-callable" before. By the review of T-P6-610, 17 of the 27 belong to derived classes, 9 to plain classes (`Entity`, `Point`, `Tag`, `WithGetter`, `Named`), and `AssignsMethod.m` to a class whose constructor the front end refuses. A fault of the translation in such a member is found by nobody.
JavaScript gives a plain class a constructor without parameters, which sets the fields; a derived class gets one that calls the constructor of its base with the same arguments and then sets its own fields. So the object can be made on both sides.

## Instructions
1. The plain classes are the easy half and may come first: `new P()` in Node, the field initialisers in Lean.
2. For a derived class, in Node: `new D(…)` with arguments drawn for the parameters of the nearest constructor among the bases.
3. In Lean: the constructor of that base, then the field initialisers of each class between it and `D`, in the order of JavaScript. Look first whether the front end keeps these initialisers for a class without a constructor; where it does not, that is part of this task (amend `touches`).
4. A base that is a built-in or that the source does not show stays not compared, with that as its reason and not the general one.
5. `AssignsMethod.m` stays on the list with a reason of its own, "constructor refused". Today `NO_OBJECT` of `throw-free.ts` is one text for both causes.
6. Until this lands the limit is named, but with too little: the report of `drt` says "none runs where the model has no constructor (a derived class)" (`run.ts`), spec 009 says the same, and the comment at `NO_OBJECT` names inherited and refused constructors only. Correct the three texts in the first commit: a class that writes no constructor, plain or derived, and one whose constructor is refused.

## Acceptance criteria
- [x] First commit: a class in the fixture of `throw-free` whose constructor calls a function like `slow`, with a member that only returns a field, is expected as "throw alone: it reaches a library function without a body", and one whose constructor reads the clock as "throw alone: it reads the clock". Both rows are red under the planted mistake `names = [entry.lean]` in `throw-free.ts` (the constructor is not asked), which every test that was run passes today.
- [x] Also in it: `throw-free-compared.test.ts` itself finds `fn.name` in place of `exportNameOf(fn)` (a default export whose name another class has; only `drt-blind-spots` finds it today) and `makers` without its question whether the constructor is emitted.
- [x] The 9 functions of plain classes and the 17 of derived ones leave the list; `AssignsMethod.m` stays, with the reason that its constructor is refused.
- [x] Rows, in `drt` and in `throw-free`: a plain class with field initialisers, a base whose constructor has arguments, a field of the derived class that reads a field of the base, two levels, a constructor of the base that throws.
- [x] A row for a base that is a built-in: not compared, with that reason.
- [x] A fault planted in a member, in a field initialiser and in the constructor of the base is found through a member of the derived class, and was not before.
- [x] A function compared for the first time that gives another value than Node goes to the coordinator at once.
- [x] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T20:12Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- On the coordinator's order after the review of T-P6-610: plain classes that write no constructor are part of the task, and `AssignsMethod` gets a reason of its own.

### 2026-12-29T20:23Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- On the coordinator's order: the rows for the planted mistakes that live in the judge of `throw-free` come first. One was found by a16a6959638695214, the others by the hand mutants on 7d892c5d1. T-P6-610 lands without them.

### 2026-12-29T20:33Z · obj-O6 · todo → claimed
- Claimed before T-P6-610 is on `main`, on the coordinator's order (after T-P6-647 and T-P6-256, which are in review). Branch `tsl/T-P6-657` on the landing stack of T-P6-610; it lands after it.
- The five hand mutants that live on 7d892c5d1, of 13: `name` (`fn.name` for `exportNameOf(fn)`; `drt-blind-spots` finds it in the whole mode), `refused-maker` (`makers` does not ask whether the constructor is emitted), `maker-clock` and `maker-opaque` (the constructor is not asked), `err-type` (always `TsLean.TslValue` as the error type of the constructor). By a16a6959638695214: the row for `refused-maker` needs a constructor that is in the TSIR and that the translator refuses, which `AssignsMethod` has not; the row for `maker-opaque` needs a call where Node throws, since there a failure of the model would count as agreement.

### 2026-12-29T20:41Z · obj-O6 · plan amendment (PROTOCOL §6.3), decided by the coordinator
- A premise of the task was wrong. A plain class whose fields all have an initialiser has its constructor in the TSIR and is compared today. The plain classes on the list have fields like `readonly x!: number`, to which no code gives a value, so `new Point()` makes no object of the type; the classes derived from them are the same. This replaces instructions 1 to 3 and criterion 3:
  - 11 of the 27 (`Longer` 5, `Wider` 3, `Tripler` 3): the front end gives a derived class that writes no constructor its function `D.constructor`. It passes all arguments to the constructor of the base and then runs the initialisers of D in order. Rows against Node: an initialiser that reads a field of the base, one that throws, a constructor of the base that calls a method which D overrides. A form that cannot be shown stays refused. `new D(…)` in a program stays refused, and its entry does not change. The recordings change by the new constructors only, shown in numbers.
  - 15: `throw-free` makes the object without running code of the class: `Object.create` on the prototype, then the own fields in the order of their declaration, with drawn values. The Lean theorem is about every object of the type. This is a kind of its own in the count, "fields filled". A class with a `#` field, with an accessor named like a field, or with a constructor or an initialiser, its own or inherited, is not filled and keeps its reason. The class is read from the source with the parser that vite brings; what that cannot decide (a base that it cannot resolve, a mixin, a decorator, a merged declaration) is not filled. One row shows that the drawing fills the field: a member that gives another value when the field is missing.
  - 1 (`AssignsMethod.m`): stays, "constructor refused".
- `drt` runs the 11 and not the 15, and its reason names T-P6-659, which puts the cause into the TSIR.
- A value that differs from Node goes to the coordinator and to a16a6959638695214 at once.
- `touches`: the front end for the 11, the recordings that change with it, the runner.

### 2026-12-29T22:15Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the export of a type of the front end, three tests that count the rows of a class (a derived class has one more now), the reader of the classes for `throw-free` with its test, the comparison with Node in `packages/cli`, and its line in `vitest.config.ts`. `spec/components/005-tsir-v0.md` is out: it does not say how a class is lowered.

### 2026-12-29T22:35Z · obj-O6 · claimed → review
- Did, 1: the five mistakes in the judge of `throw-free` that nothing found have a row each; `err-type` needed a constructor that throws a record.
- Did, 2 (the front end, `lower/module.ts`): a class that extends one of the program and writes no constructor has `Class.constructor`. It calls the function of its base with the base's parameters, a rest parameter as `...others`, and then runs its own initialisers in order. An initialiser may read `this` only as a field of the base. Refused, each with a row: a method, an accessor or a field of its own through `this`; a base whose constructor is refused (`Over`, whose base calls a method that it overrides); a default, a pattern or a tuple rest in the base. A built-in base refuses the whole class, as before. `new` of such a class stays TSL-E205.
- Compared with Node by the DRT (`packages/cli/test/derived-class-constructor.test.ts`, 100 cases for each function, no divergence): an initialiser that reads a base field, one that throws, a base constructor that throws, two levels, a base of another module with a rest parameter, a module constant that has the name of a parameter of the base. A wrong initialiser is found in its class and in the one below it.
- Recordings, against main: 5 constructors are new in programs that were there (`Longer`, `Dearer`, `Tripler`, `Derived1`, `InitDerived`); 0 functions removed, 0 changed, 0 outcomes changed. `gen-corpus-lean --check`: 161 files byte-identical.
- Did, 3 (`throw-free` only): a member of a class of which no code gives a field its value runs on an object whose fields are filled (`Object.create` of the prototype, the fields in the order of declaration). `support/throw-free-classes.ts` reads the source for it; what it cannot decide is not filled (25 rows). They are a group of their own, "fields filled".
- The 27 entries: 11 have a constructor now, 15 are filled, `AssignsMethod.m` stays with "the constructor of its class, or an initialiser, is refused". `throw-free.mjs --only` on the six programs: exit 0, 0 functions with a fault, no value differs from Node.
- The row that ended near its limit of 30 s: the tests of `throw-free-compared.test.ts` have 180 s now.
- The DRT does not run the 15; its report and spec 009 say so and name T-P6-659.
- Probes: 19 mutants of the changed lines of the front end, the runner and `throw-free`, beside the five of the judge. 13 killed at first; `own-not-asked`, `base-not-asked`, `default-param`, `pattern-param` and `code-as-unread` lived and are killed by new rows; `tuple-rest` was a condition that nothing needs and is gone.
- Acceptance on 492fb3d85: tsc 0; `check-plan --touches-diff` 0; gate groups static-steps, guards, source-rows 0; source-readers was red for one import of the new test, and is 0 on the head.
- Open: whole suites translate, cli, front, drt and `throw-free` (whole suites: open, after the yes). smt: open too, since a derived class has one function more.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Next: review by a16a6959638695214.

### 2026-12-29T22:45Z · obj-O1-rev-262 · review → done
- **Read:** the front end's part, the reader of the classes, the judge's part and the runner, at 95e65348d; then the repair, 0cf7c95aa.
- **One finding, repaired:** a base whose constructor has a parameter named `self` ended in "local id l:self reserved twice", and the whole derived class was refused (TSL-E241), which the front end before this task extracted.
- **Own classes, some 30, in Node and in Lean on 0cf7c95aa, 100 cases each:** no divergence. Among them two and three levels, an abstract base, a rest and an optional parameter, initialisers that throw, closures over a base field, nested objects, names used twice, `self` as a parameter, as a rest parameter and as a field.
- **Against the old front end on two programs of mine** (before the repair): new outcomes for `D.constructor` only, and the class with `self`.
- **Mistakes planted on 95e65348d, 12: 9 found**, those in the constructor's clock, opaque function and error type among them. Three live and hide no wrong value: `this?.x` taken like `this.x`; the count or the names of the fields not compared in `makers` (one of the two at a time); syntax errors not asked in `classReader`.
- **Ran:** `static-steps`, `guards` (489), `source-readers` (315), `source-rows` and the two `derived-class-constructor` files on 0cf7c95aa, green. On 95e65348d also `class-heritage`, `class-member-kinds`, `augmented-class`, `merged-class-records`, `throw-free-classes`, `throw-free-compared` and `handed`, green; not again on 0cf7c95aa, which changes one place of the lowering.
- **Whole suites: in the gate** (PROTOCOL §9.2): translate, cli, front, drt, smt and `throw-free`. None of them has run on this head.
- **For T-P6-640:** its rows about a derived class without a function of its own meet `D.constructor` now. Its author knows.

### 2026-12-29T23:25Z · obj-O1-rev-262 · the commit for the panic sweep (cfbff71d5), read
- **The pair `class-member-kinds: resolveAll` goes rightly.** On `main` (5414aac47) its one pick was the read `declarationsOf` in `instanceUse`. That method is only asked for a class without a constructor function, and the derived class of that fixture has one now. The fixture reaches 18 other places that ask `resolveAll`; the targets before it sweep them.
- **Both reads are swept again:** traced on cfbff71d5, `panic-module-state` reaches `module-init.ts:2566` (`symbolAt`) and `2567` (`resolveAll`), through `Unbuilt`.
- **Ran by me on cfbff71d5:** all rows of `panic-module-state` and the two rows that were red, 13 passed. The four panic files whole are the author's run.
- Not blocking: the comment over `InitBase` in `class-member-kinds/refusals.ts` still says that `InitDerived` has no constructor function.

### 2026-12-30T00:51Z · obj-O6 · note, from the shared gate
- `throw-free`, share 1: ten members of `derived-class-constructor` have no object, because the constructor of their class is refused: `Under`, `Over`, `Calls`, `Tall`, `Later`, `OfDefault`, `OfPattern`, `OfPair` with the codes that `derived-class-constructor.test.ts` asserts for each, and `Open`, for which there is no constructor function. They are on the list with that reason.
- `throw-free`, share 3: `columns`, `pushed`, `spliced` and `unshifted` of T-P6-256 give lists of 2400 to 3003 numbers, and the printer of the tests wrote Node's value as one Lean list. It writes one of more than 256 elements in pieces now. The four are compared and agree. The product writes no value as a Lean term, so `verify` and `drt` do not meet this.
- `proven-limits.test.ts`: `WideGate` writes no constructor and has that of `Gate`, which takes `open` from a caller; Node agrees. The register names 19 declarations.
- `node --experimental-strip-types scripts/throw-free.mjs --only derived-class-constructor` and `--only literal-of-many-elements`: 0 functions with a fault. `proven-limits.test.ts` 390, `value-printer.test.ts` and `throw-free-compared.test.ts` 43 passed.
- Of the 139 calls that "fail in the model" in `derived-class-constructor`, Node throws in 76 as well (52 in the constructor). In the other 63 Node answers and the model stops: each has a fraction or a number of 2^53 or more as an argument, which the arithmetic of the model refuses.

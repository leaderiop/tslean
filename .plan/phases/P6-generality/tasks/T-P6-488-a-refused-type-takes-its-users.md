---
id: T-P6-488
title: "A refused generic type on a ring leaves the other types of the ring in the program, which name it (`Unknown identifier Record_A__num`): Lean rejects the whole module"
phase: P6
lane: front
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-28T09:07Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/test/generic-held-through-a-union.test.ts"
  - "packages/translate/test/fixtures/generic-held-through-a-union/**"
  - "packages/translate/test/recorded/**"
  - "packages/front/src/types.ts"
  - "packages/front/src/tsir-scope.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-503.md"
  - "packages/front/test/refused-type-takes-its-users.test.ts"
  - "packages/front/test/fixtures/refused-type-takes-its-users/**"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/fixtures/refused-type-takes-its-users-rows/**"
  - "packages/front/test/fixtures/refused-type-takes-its-users-two-modules/**"
kpis: [TSL-C3]
adrs: []
ccr: CCR-EL-503
evidence: []
---

# T-P6-488 — What names a refused type is refused with it

> **Filed 2026-12-28T09:06Z under PROTOCOL §16** by obj-O7, a slice of O6 (Lean accepts what we accept), on the coordinator's order. Found while T-P6-484 was tested; the fault is older (seen at 850e74bb5 too).

## Goal
When a type is refused, everything that names it is refused with it, and says which type is the cause. No program we emit names a type that is not in it.

## Why
One such type makes Lean unable to build the module, so everything else in it loses its proof. The smallest program found:

```ts
interface A<T> { readonly b: B<T> | undefined }
interface B<T> { readonly m: ReadonlyMap<string, A<T>> }
export const f = (x: A<number>): number => 1
export const g = (n: number): number => n
```

`f` is refused (TSL-E109, `A__num`). `B__num` and `g` are emitted, and `B__num` names `A__num`. Lean 4.34.0 says:

```
error(lean.unknownIdentifier): Unknown identifier `TsLeanCorpus.A.Record_A__num`
```

## A first sweep
Ten small programs, each with one refused type and a function `g` that has nothing to do with it. "left" means that a type of the program names one that is not in it.

| program | refused for | |
| --- | --- | --- |
| two generics in a ring, through a `Map` value | TSL-E109 | left |
| two generics in a ring, through a function type | TSL-E109 | left |
| two generics in a ring, the first has a `symbol` field | TSL-E102 | left |
| the same, but the second has it | TSL-E102 | right |
| a third generic with an `any` field, named by the first after the ring | TSL-E100 | left |
| a generic that grows (`A<readonly T[]>`), beside one that names it | TSL-E118 | left |
| a generic union in a ring with a generic that has a `symbol` field | TSL-E102 | left |
| two plain interfaces in a ring, through a `Map` value | TSL-E109 | right |
| two plain interfaces in a ring, one with an `any` field | TSL-E100 | right |
| a class and an interface in a ring, the class with a `symbol` field | TSL-E102 | right |

So the code of the refusal does not matter. In all six the refused type is an instance of a generic type, and a type mapped while it was still open refers to it.

## The likely place (read, not tried)
`closeOverRefusedDependencies` in `packages/front/src/lower/module.ts` refuses what names a lost type, but it begins `lost` with the declarations that have an outcome. An instance of a generic type (`A__num`) has none, so nobody looks for it. It also gives the reason from the outcome of the lost type, which an instance does not have: the cause has to come from somewhere else (the generic declaration and its refusal).

`genericInstanceDeclaration` in `types/structural.ts` takes the refused instance back (`retractType`), and leaves those that were mapped inside it.

## Instructions
1. Rows first: the six programs, red.
2. Refuse what names the lost type, across modules too. The message names the type and why it was refused.
3. Sweep the other refusals of types: each place that takes a type back or refuses it after another one was mapped, with an instance of a generic type, a variant of a union, an anonymous record, a tuple and a function type as the one that is lost.
4. A check over every program that is emitted, that each type it names is in it.

## Acceptance criteria
- [x] No program of the sweep names a type that is not in it, and `g` stays emitted in each
- [x] Lean builds the module of the smallest program
- [x] The message for each type refused with another names that one and its cause
- [x] The check of instruction 4 runs over the recorded programs, and is red for the smallest program on the code before
- [x] What changes in the recorded programs is listed

- [x] A generic that holds itself through a union (a list, a tree) is accepted, by Lean too, and agrees with Node
- [x] No message about a declaration that is gone lacks a cause; a row holds it over the recordings
- [x] What comes back in the recorded programs and in qadi is counted

## Handoff notes

### 2026-12-28T09:07Z · obj-O1-rev-262 · todo → claimed
- Branch `tsl/T-P6-488-named-with-it`, worktree `../tsl-T-P6-488`, on `tsl/train-second-final` (10eefad43), which changes `mentionedType` in lower/module.ts and structural.ts. Reviewer: a868d9042a7000864.

### 2026-12-28T09:18Z · obj-O1-rev-262 · built, open: rebase, qadi, suites, review
- Commit 97de40109 on `tsl/T-P6-488-named-with-it`, one commit on 10eefad43. When the second train has its last head: `git rebase --onto <head> 10eefad43 tsl/T-P6-488-named-with-it`.
- The rule: each type that a type, a function, a constant or a called external names, and that its own module does not declare, is lost, with or without an outcome row (`missingTypes`, tsir-scope.ts; `closeOverRefusedDependencies`). The mapper keeps why it refused a type others may refer to (`noteRefusedType`, `retractType`).
- The check is part of `scopeViolations`, so each extraction ends with it and fails on a miss. With the old closure it names nine types of the new fixture.
- Commands, each exit 0: the sweep of ten, all right, `g` in each; 63 programs (9 forms that hold the open type x 7 refusals, two modules), none with a missing type; the new test, 12 rows; 14 of the 50 test files of packages/front that mention TSL-E217 or T-P6-102; `tsc -p packages/tsconfig.json`; `spec-changes.mjs --check`.
- Lean on the smallest program: before `Unknown identifier TsLeanCorpus.A.Record_A__num`, exit 1; after exit 0.
- Recorded programs: 437, none names a missing type, so none loses a declaration; none of their 456 TSL-E217 messages is about a type, so no wording changes. Read from the recordings, `record-tsir --check` not run.
- Deviations: 1. a refused instantiation has no outcome row of its own but a recorded cause: a row would count it as a declaration in the census and the reports, where an accepted instantiation has none. 2. a type without a row (an instantiation, an anonymous record) that goes with another one goes without a message; each declaration of the source that goes has one.
- Not run: qadi, the whole suites, `record-tsir --check`. They wait for landing 3.

### 2026-12-28T09:20Z · obj-O1-rev-262 · every run over a whole project judges the types of all modules
- Head c7c668f92, two commits on 10eefad43. The coordinator confirmed both deviations and asked that only a census worker leaves the types of other modules out.
- `missingTypes`, `scopeViolations` and `assertWellScoped` are told what was lowered: `"project"` (the default) judges every type, `"one module"` only its own. The extraction says `"one module"` only when it was given `onlyModule`. The closure after the late refusals says it too: no type leaves there, and the check at the end judges all again.
- Three new rows on two modules. The one on the real extraction is red when the check at the end always asks for one module.
- Again, each exit 0: the new test (14 rows, the recordings under the stricter check too), the ten and the 63 programs, `tsc`.
- Order of landing: after the second train, before T-P6-350, 351 and 353.

### 2026-12-28T09:30Z · obj-O1-rev-262 · a union met inside its own mapping (found by a868d9042a7000864)
- Why: `U<number>` maps `A<number>`, which maps `U<number>` again. The inner mapping finds `A` open, finishes and declares the union. The outer one recognises that declaration (`namedUnionOf`) and took back all that was registered since its own start, the declaration that it returns included. Taking back is right for a union declared before: then only what the second mapping of its members left goes. So `mapDiscriminatedUnion` asks `declaredSince` first.
- The fault hid itself when a body read the value: that mapped the type again and declared the union.
- Rows: six forms, each refused without the repair, accepted with it and by Lean; a list and two walks of a tree agree with Node (`generic-held-through-a-union.test.ts`).
- "it is not extracted" is gone. If nothing refused what is missing, the message says that this is a defect of ts-lean; no recorded program has that message, and none of the 63 programs of the sweep.
- Not run yet: `record-tsir --check`, qadi, the whole suites.

### 2026-12-28T09:58Z · obj-O1-rev-262 · an accepted declaration is in the program (8916bf650)
- On the coordinator's order inside this task: a union that is lost only because it names a refused type had the row `typeOnly` and no message. collect.ts looked up only interfaces as declarations of the source. It is refused now and names the type of the source that is the cause.
- The general check: an accepted type row is declared, or stands for a type whose parts are all in the program; an accepted function or constant is in the program. Otherwise the row becomes a refusal, and where nothing explains the loss the message says that it is a defect. Generics are left out, and aliases without a reading of their own: each use maps them.
- From accepted to refused: recordings 0 of 455, qadi 0 of 986 declarations (its census is the same to the byte; a run over the whole of its core gives the same rows as 10eefad43), generality corpora 1: `ZodIssueOptionalMessage` in zod (TSL-E107, its member class `ZodError`). TSL-C3 stays 26.48 %.
- What comes back through the repair of a623eb4e5: nothing in these programs. No module of qadi can be built that could not be before: none named a missing type.
- a868d9042a7000864 approved the code. Open: the suites (running), the last rebase, the entry.

### 2026-12-28T11:56Z · obj-O1-rev-262 · rebased onto main, the runs are done; ready for the entry and the gate
- Head 9811df7c8, four commits on dbf0002e1 (the second train is on main). `git range-diff` shows them equal to the approved 97de40109, c7c668f92, a623eb4e5, 8916bf650.
- On this head, each exit 0: `tsc -p packages/tsconfig.json`; seven test files, 295 tests (the two of this task, `lean-probe-cache`, `program-config`, `callback-signatures`, `nested-tuples-written-out`, `blocking-calls-guard`); `record-tsir --check`, 456 recordings; `tsl-census --corpus generality --check`.
- The package suites ran one commit base earlier, on 53597f831 (train head d4aba9791; no source under a `src/` differs from dbf0002e1). tsir 2587, cli 1450 and drt 792 tests, all passed. front: 15221 of 15222, red in `program-config`. translate: 5176 of 5207, the 31 red all in `lean-probe-cache`. Both files came red from the train, were repaired on main, and pass on this head.
- Not run: the front and translate suites as a whole on this head, and nothing on the later main, which changes cli and drt.

### 2026-12-28T11:58Z · obj-O1-rev-430 · claimed → done
- Did: independent review of the four commits, each read whole at 97de40109, c7c668f92, a623eb4e5 and 8916bf650; `git range-diff` shows them equal on 75010221f. The fifth, 7d6a98947, changes one line of a test and is right.
- Acceptance, by the reviewer on 7d6a98947: the two test files of the task → 29 passed, the Lean run included. By the author on 9811df7c8 (four commits, base dbf0002e1): `tsc`, 7 files with 295 tests, `record-tsir --check`, the generality census; on 53597f831 the package suites, with two files red that came from the train and are repaired on main. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 30279369e06d40733ec664ba74ee08fe81409dc2
- Baseline-only: no
- Probes, on the heads before the rebase:
  - 2,800 random programs of two modules at a623eb4e5 against 10eefad43, and again at 8916bf650: no type is missing, no complete declaration is lost, the unrelated function `g` stays in every module, and no message says "defect of ts-lean".
  - 100 modules of odd declarations: no row differs between a623eb4e5 and 8916bf650.
  - `onlyModule` against the whole run, 62 modules, 507 rows: the same status and codes.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: the review found the union met inside its own mapping and the accepted row of a type that is not in the program; both were repaired in this task.
- Open: the whole front and translate suites have not run on this head.
- Next: a joint gate; the reviewer compares the head after its rebase.

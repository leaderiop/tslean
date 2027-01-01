---
id: T-P6-342
title: "The value given to a row of `Effect` is at no flow site: a conversion that fills an optional field, or lands in a channel, is refused"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2027-01-01T06:23Z
size: S
priority: normal
depends_on: [T-P6-243, T-P6-258, T-P6-806, T-P6-812]
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/effect-row-flows.test.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/test/effect-row-flows.test.ts"
  - "packages/translate/test/fixtures/effect-row-flows/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/effect-row-flows.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-callback-body.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-824.md"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/test/fixtures/effect-gen-emission/**"
  - "packages/translate/test/fixtures/effect-callback-body/**"
  - "packages/translate/test/fixtures/effect-callback-parameter/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/*effect-row-flows*"
  - "vitest.config.ts"
  - "scripts/effect-releases.mjs"
  - "scripts/effect-releases-programs.mjs"
  - "tests/effect-releases.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-824
---

# T-P6-342 — flow sites of an Effect row

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-258. A refusal, never a wrong value.

## Goal
What a program gives to a row of `Effect` lands at a declared type through the one enumeration of flow sites, so that the front end checks it for an excess own key and the translator converts it.

## Why
```ts
interface N { readonly n: number }
interface O { readonly n: number; readonly z?: number }
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "C"; readonly v: number }
export const gains = (): Effect.Effect<number> => Effect.map(Effect.succeed({ n: 1 }), (x: O) => x.z ?? 7)   // TSL-E512
export const channel = (v: number): Effect.Effect<never, U> => Effect.fail<U>({ _tag: "A", v })              // TSL-E500
```
T-P6-258 converts the value a row hands to its callback, but refuses a conversion that fills a field with `none` (`gains`): the value may have a `z` of another type, and `missingOnWidening` is asked only at a flow site. The argument of `succeed` and `fail` is refused where its type is not the one of the channel (`channel`), for the same reason (EL-COMP-011 §10, v0).

## Read first
- `packages/translate/src/effect.ts`: `parameterOf`, the `Effect#succeed` branch
- `packages/tsir/src/flows.ts`: `operationParameter` (T-P6-240 gave the arguments of a port operation their flow site)
- `packages/front/src/ownership/exact.ts`: `lambdaResultGap`, the reader of the sites on the front side

## Instructions
1. Red first: the two functions above, an exact value and one that is not, each row that takes a callback, a list, an option.
2. The sites are enumerated in `flows.ts`, for every row, by what the row hands over or stores. No second enumeration in the translator.
3. A value that may hold an excess key stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/tsir/test/effect-row-flows.test.ts packages/translate/test/effect-row-flows.test.ts` → exit 0, red before the change; each function gives Node's value in real Lean, or is refused
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The injection of an error channel into a wider union (EL-COMP-011 §4).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T07:32Z · obj-O9 · claimed → review
- Did: what a row of `Effect` is given, and the function that it calls, are at flow sites. One table in `flows.ts` (`ROWS`) says for `succeed`, `fail`, `sync`, `map`, `flatMap`, `catch` and `catchTag` what is stored, what is handed on and what is on each channel; the front and the translator read it. `exact.ts` admits a widening of what a row hands over only where each value on that channel is exact (`channelExact`); else TSL-E305. `effect.ts` converts at these sites. Spec: EL-COMP-005 §6.1, 007, 011 §10 (CCR-EL-824).
- Acceptance:
  - `npx vitest run packages/tsir/test/effect-row-flows.test.ts packages/translate/test/effect-row-flows.test.ts` exit 0, with the front test of the same name: 20 tests. With the sources of 4fe9e79c0, 12 of them are red.
  - 33 functions run in Node and in real Lean with two arguments each, with a control that fails; 30 that may hold a further key give it in Node and are refused TSL-E305.
  - `gen-corpus-lean.mjs --check` exit 0, 161 files as before.
- Tree: fcd91cee26f3742ed3f1b4613e592adbd3779de8; base 1b7e2c916 (T-P6-806 on T-P6-802)
- Baseline-only: no
- Generated programs: 1,860 functions in ten seeds, 701 accepted. Each of these gives in Lean what Node gives, and both releases of Effect (4.0.0-rc.117, 4.1.2) agree; none of them gives another value when its argument has a further key. The last 800 (291 accepted, 582 guards) ran on the final rules.
- `scripts/effect-releases.mjs` knows 14 new rows with 5 objects each: both releases hand on the very object that they were given, with its hidden keys and its getter.
- Probes: 27 mutants by hand. 21 were caught at once and four by rows that were added for them. Two live: `functionGap` answering "no gap" where neither the parameter nor the result has one (I found no program that comes there), and the type written around a plain `sync`, which Lean finds by itself (kept, so that the corpus stays as it is).
- Behaviour that changes: a callback whose parameter names a further optional key was refused TSL-E512 by the translator; where the value may have that key it is now TSL-E305 in the front (`gains…` in two older fixtures). `Effect.fail<Union>({ … })` of one variant is translated.
- Regenerated artifacts: recordings of four fixture programs that this task edits or adds; `record-tsir --check`: 617 of 617 as the front gives them, on 4fe9e79c0 with this change. Not repeated on the new base, where 63933a53… is stale from T-P6-802 alone
- Also ran: 47 files of older neighbours, 5,254 tests; check-test-types, front hygiene, fixture provenance.
- Not run: the whole front, translate, cli and drt suites, `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: 82eac19eb, c2f8b30a8
- Deviations: the success of the computation that the callback of `flatMap`, `catch` or `catchTag` answers is at no flow site of the row; a conversion there that fills a field stays refused TSL-E512.
- Open: an Effect is converted to an Effect of another success type nowhere (`e` of `Effect<N>` returned as an `Effect<O>`: TSL-E512), as before.
- Next: review, then the gate.

### 2027-01-01T09:01Z · obj-O9 · changes requested → review
- Did: moved on T-P6-812 and T-P6-806, and repaired what the review of ae7abec53ee039d37 found.
  - An object of a class went through the rows with a wrong value: `Effect.map(Effect.succeed<N>(new K()), (x: O) => x.z ?? 7)`, with a get accessor `z` in `K`, gave 7 in Lean and 99 in Node. What a row hands over is now followed to the classes that can have built it (`classesOfExact` takes a channel), and each is asked at the type of the parameter with the rule of T-P6-812. The plain defect outside the rows is T-P6-812 (CCR-EL-829); the rows of `Effect` are this task (CCR-EL-824).
  - The two missing rows are in: a conditional whose second arm has the key (`gainsChosenElse`), and a function with two returns of which the first has it (`gainsReturned`).
- Acceptance: the two `effect-row-flows` tests of front and translate, `exact-prototype-keys` and `instance-with-to-json`, 36 tests, exit 0. `refused.ts` has 52 programs: each gives 99 in Node and is refused TSL-E305; 20 of them hold an object of a class. `classes.ts` is new: 3 programs with an object of a class without that name are accepted and give Node's value in real Lean.
- Tree: 63eb870a48e84bd5cbf7b6685bd07787e3199389; base d79eee793 (T-P6-806 on T-P6-812)
- Baseline-only: no
- Generated programs: the generator of this task now makes objects of two classes, one with the get accessor and one without. Five seeds, 1,249 programs: 506 accepted, 1,012 guards hold in Lean, both releases of Effect agree, and no accepted program gives another value when its argument has a further key. Two of the seeds ran again on the final source with the same counts. 27 programs by hand: 26 with the accessor in reach are refused; a spread of the object is accepted and right.
- Probes: 21 mutants by hand on the repair and on the two missing rows, in two rounds. In the first round 13 of 16 were killed; the three that lived showed that the follower need not carry the channel along, so that code is gone. In the second round, on the simpler code, 5 of 5 were killed.
- One row was added after the yes of the reviewer, by his order: `classReturnedFirst`, where only the first return builds the object of the class. His mutant that keeps the last return alone had lived.
- Panic sweep: the four `lower-panic` files and `tests/random-numbers.test.ts` on this source: 683 tests green, 958 s.
- Recordings: `record-tsir --check` on this source: all 618 are what the front gives. On the joined tree with T-P6-804 the recordings b5064ba2…, e06ab16e… and fdf96d78… conflict: this task deletes them, and deleting them is right; those of this task are then to be made again.
- Regenerated artifacts: the recording of `effect-row-flows`.
- Not run: the whole suites, `pnpm check`; they come from the gate.
- Flakes: none
- Evidence: 1c15d49bc
- Deviations: none
- Open: a file that has a class makes a constant of an interface type count as unknown, so `Effect.succeed(KN)` is refused there. It errs on the safe side and is older than this task.
- Next: review, then the gate. Not before T-P6-812 and T-P6-806 are on main.

### 2027-01-01T09:53Z · obj-O5 (reviewer) · review → done (f90ab1ed6)
- **Read:** the whole difference of source, tests, fixtures and specification, and the repair after my first answer. No finding is left.
- **The false result that the first version had:** `Effect.map(Effect.succeed<N>(new K()), (x: O) => x.z ?? 7)` with a get accessor `z` in `K` gave 7 in Lean and 99 in Node. It is refused TSL-E305 now; the same outside the rows is T-P6-812.
- **Own programs:** about 85, in Node beside the verdict of the front and of the translator. None is accepted with a wrong value. A whole computation given to a wider name passes the front and is refused by the translator, on main too.
- **Own mutants:** eight, seven killed. The eighth (only the last return counts) lived and led to the row `classReturnedFirst`; that it is red now is the report of the author, I did not run it again.
- **Suites: run by landing place 1, not by me,** on 222685c96 (main 3e4e825bb with T-P6-809, 810, this task and the slice on the sweep): 28 checks, none red. Front 401 files run and 4 taken over from green runs; translate 458 and 4; cli 117 and 11; drt 51 run; `recorded-tsir` green. Source, tests and fixtures of this task are there as on f90ab1ed6; the three files of `effect-releases` differ from it by T-P6-810 alone.
- **Recordings:** landing place 1 made four again on the joined tree, for the entry of T-P6-804, and deleted b5064ba2…, e06ab16e… and fdf96d78…, as the handoff says. I did not read these four; the check `recorded-tsir` of the gate compares them with what the front gives.
- **Not run:** `pnpm check` and the files that the gate leaves to the check of main (the sentinel, §9.2); mutation tests.

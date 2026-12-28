---
id: T-P6-484
title: "Each read of a value of a large union fetches all members of the union again, and the generator of test values needs a stack as deep as a chain of records"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-28T08:04Z
size: S
priority: normal
depends_on: [T-P6-476]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/test/fixtures/generic-ring/**"
  - "packages/front/test/generic-recursive-interfaces.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/test/recursive-function-given-to-another.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-484 — A union of many members is read once

> **Filed 2026-12-28T08:04Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order after T-P6-476.

## Goal
1. The time of an extraction grows about in line with the members of a union, as far as the compiler of TypeScript itself does.
2. The generator of test values needs no stack as deep as a chain of records is long.

## Why
Measured at 850e74bb5 on a busy machine: one union of n records, one function that tells them apart.

| members | `switch`: `tsc` | `switch`: extraction | `if` for each: `tsc` | `if` for each: extraction |
| --- | --- | --- | --- | --- |
| 100 | 0.6 s | 1.2 s | 0.5 s | 1.9 s |
| 200 | 0.7 s | 2.3 s | 1.6 s | 9.5 s |
| 400 | 1.0 s | 4.4 s | 8.2 s | 38 s |
| 800 | 0.7 s | 16 s | 81 s | |
| 1,600 | 0.9 s | 45 s | | |

- **`switch`: the growth is ours.** At 800 members the parts of a union are fetched 7,213 times, 7,211 of them for a type that was asked before, and each answer lists all members. At 1,600 that is 2.1 GB of answers and 23 of the 45 s.
- **`if` for each member: the growth is TypeScript's.** To know the type of a value below i guards it goes through all of them, for each read, and it keeps the answer for one expression only. `tsc` alone needs ten times as long for twice the members. We ask about five such expressions for each guard (`u`, `u._tag`, the comparison, `u` and `u.v` after it), so we need four to five times what `tsc` needs. Below that floor nothing can be repaired here.
- `drt/src/arbitrary.ts` `visit`: 2,000 records that each require the next pass, 3,200 end in a stack overflow.

## Read first
- `unionParts` and `typeAt` in `packages/front/src/tsapi.ts`; T-P6-481 (what is fetched when a project is opened, and its warning on answers that differ); `walked`, `deeper` in `packages/tsir/src/graph.ts`

## Instructions
1. The members of a type are fetched once for a checker. A contained panic is not kept.
2. Do not ask for the type of an expression that needs none, where the answer is known without it (the comparison).
3. The generator as in T-P6-476.

## Acceptance criteria
- [x] `switch` over 1,600 members takes about four times as long as over 400: 3.7 s against 1.8 s (45 s against 4.4 s before)
- [x] `if` for each member: the ratio to `tsc` before and after: at 400 members 4.6 (38 s to 8.2 s) and 4.2 (43 s to 10 s), so not repaired
- [x] A row that counts the requests, red before: `tsapi.test.ts`, 4 instead of 2; the steps are counted in `long-programs.test.ts`
- [x] Our part of the generator needs no stack as deep as a chain: 10,000 records pass through a list or an optional field, and a generator for 10,000 that each require the next is built. The same seed gives the same values. (Amended after the review; it said: the generator passes 3,200 records)
- [x] No outcome, TSIR or Lean text of a recorded program changes: 0 of 671

## Out of scope
- How long TypeScript itself takes for a chain of guards.
- fast-check itself overflows when it draws a value of about 3,200 records that each require the next; the exact length depends on the stack. The function is then listed as not run.

## Handoff notes

### 2026-12-28T09:32Z · obj-O7 · claimed → review, 4003ef45b on `tsl/O7-many-guards`
Two commits on T-P6-476 (850e74bb5). The second is the coordinator's addition of today: chains of classes and of generic boxes, found by the review of T-P6-476. All times below are from a busy machine; the counts are not.

**A large union.** The members of a union are fetched once for a checker. A contained panic is not kept.

| `switch` over n members | before | now |
| --- | --- | --- |
| 400 | 4.4 s | 1.8 s |
| 800 | 16 s | 2.3 s |
| 1,600 | 45 s | 3.7 s |
| 3,200 | | 7.4 s |

**One `if` for each member is not repaired.** Extraction takes about four times what `tsc` takes, before and after: at 400 members 38 s to 8.2 s before, 43 s to 10 s now. TypeScript goes through all guards above for each expression it is asked about. Instruction 2 (do not ask for the type of a comparison) was tried and taken out: with it, 200 guards were no faster in three pairs of runs, because the next read pays instead.

**Chains of classes and generic boxes.** The cause was not the type checker but walks of ours over all declarations, or all statements of the file, for each class or instance:
- the cycles of all types, for each instance of a generic type; now only what leads to the new one is looked at (`cycleOf`)
- the top level of the file, for each type that is a class, for each class shape and for each merged class (three places)
- whether a type holds a function (`dead-functions.ts`), an `unknown` value (`unknown-holders.ts`) or an object without a prototype (`no-prototype.ts`), for each parameter and local

| extraction | 800 | 1,600 | 3,200 |
| --- | --- | --- | --- |
| classes that hold the next one: before | 3.7 s | | (2,400: 15 s) |
| now | 2.5 s | 5.2 s | 12 s |
| instances of a generic type: before | 2.0 s | 7.2 s | |
| now | 1.1 s | 1.7 s | 3.0 s |

In steps, four times as many classes take 3.9 times as many (5.7 before), and the generic row was 6.5 before.

**The generator of test values.** A chain of 10,000 records through a list or an optional field passes; 3,200 overflowed. **3,200 records that each require the next still overflow**, inside fast-check, which builds the value on the stack; 2,000 pass. So the criterion of 3,200 is met for the first two kinds only. The same values for the same seed: 201 types of the recorded programs, 5 values each, equal before and after.

**Checks.**
- `compare-outputs` against 850e74bb5: 0 of 671 programs changed; one is new, the fixture `generic-ring`.
- Before the second commit: 1,009 targeted tests passed. After it: the files of the changed parts, 422 passed, and the new rows.
- The review (a1633c41cdf09db76) approved the code at this head: 2,400 random small programs and six long ones are the same byte for byte.
- **Not run yet, because landing 3 has the machine:** the wide tests on this head, and the quick checks. Those of the first commit were red only for the change record CCR-EL-500 of T-P6-476, which needs T-P6-453 in the base.
- To land it is rebased with or after T-P6-410, T-P6-435 and T-P6-476.

**Mutants.** 23 by hand, 20 killed, six of them only after a row was added. Three live: one widens `cycleOf` to all that `id` leads to, which `nonPositiveDeclarations` then sorts out again; one leaves an old entry in the index of who mentions a declaration, which no row sees; one does not count the removal of a declaration as a change, which can make no other type hold an `unknown` value.

**Found on the way.**
- A refused instance of a generic type leaves the types of its ring in the program: T-P6-488.
- A chain of n classes that each extend the one before costs n × n, because each has all fields of those above: 100 take 3 s, 200 take 11 s.

### 2026-12-28T09:34Z · obj-O7 · amended after the review, afef73b56
- The fourth criterion said "the generator passes 3,200 records". That is not met where each record requires the next, and it is not ours to meet: our part builds such a generator for 10,000, and fast-check overflows when it draws the value. On the reviewer's advice it says now what holds.
- **A fault of my own, repaired at afef73b56.** When the generator could no longer overflow while it is built, the overflow moved to where a value is drawn, and there nothing caught it: one function with such a parameter ended the comparison of all functions. The run draws one value of each generator first now, and such a function is listed as not run ("no generator: Maximum call stack size exceeded"), as before this task. A row in `run.test.ts`, red before.
- The commit at afef73b56 is new since the approval of 4003ef45b and has not been reviewed.

### 2026-12-28T10:04Z · obj-O7 · second repair after the review, 772249fa8
- The repair of afef73b56 was not enough, found by the reviewer: the one value that it draws beforehand can be an empty list or a missing optional, and a later, deep one then still ended the run. That first draw is gone. The failure is now caught where the cases of a function are drawn, before a worker or the oracle is asked. Only this function is left out, and the report names it with the reason: "no generator: no value could be drawn, a parameter's type is too deep (Maximum call stack size exceeded)".
- **Two more places, found while repairing.** Shrinking a divergence needs more stack than drawing it: with 1,000 records it ended the run; the divergence now stands without a smaller input. And a sample too deep for the codec was reported as a defect of the generator; it now counts as too deep.
- Rows in `run.test.ts`: the chain, an optional chain and a list of chains, the last two red before, each also as two shards that merge to the same report; the shrinking, with the failure given and not provoked; the codec. One mutant, no catch at the shrinking: killed. 133 tests of `run`, `effect-gate` and `arbitrary` pass, and the packages type-check.
- **What stays.** One value too deep leaves the whole function out, also when its other cases could run. Where the limit lies (about 2,000 to 2,500 records) depends on the state of the engine, so near it the same function can be compared in one run and left out in another.
- a051b9a4f (the wording of the reason) and 772249fa8 are new since the approval of 4003ef45b and have not been reviewed. The wide tests and the quick checks run on 772249fa8 next.

### 2026-12-28T10:30Z · obj-O7 · the wide tests and the quick checks, 81b18722e
- The review approved the code at 772249fa8 with no open finding.
- Wide tests at 772249fa8: 2,340 of 2,341 passed. The red row was of my making: it injects a panic into the reading of a union's members after a first lowering, and the members are kept since this task, so the panic was not reached. It injects the panic into a request that is still made now. Only tests changed.
- Quick checks at 772249fa8, three red. The list of bounded spreads named an old form of two calls of the generator: corrected. Two come from the base 850e74bb5: CCR-EL-500 is not in the register, and `memo-in-tests` names two files that 3ddddf424 repaired on main.
- At 81b18722e the corrected list, `lower-expr` and all front and translate test files that deal with a panic pass. Wide tests and quick checks run once more after the rebase.

### 2026-12-28T13:40Z · obj-O7 · on the joint head, c8681b554
- Seven commits. Since d61ad1c05, which a1633c41cdf09db76 approved, only an import line of `lower/module.ts` differs (a conflict with T-P6-488).

**Runs of the four tasks together** (T-P6-410, 435, 476, 484: 25 commits, branch `tsl/O7-gate-1-on-main`). On 8a6f5ce17, over 56b120b04, the join of T-P6-467, 468, 464 and 434:
- `compare-outputs --base 56b120b04`: 0 of 703 programs changed (outcome 0, TSIR 0, Lean 0), 1 new; 2 have no end on both sides.
- Step 89, before and after: 27 of 27 properties PROVEN for semver, 82 of 82 for tempo. No declaration lost.
- 3,074 recorded solver scripts: no answer changed, at most 272 MB.
- Wide tests of the front end: 1,795 of 1,796. The red one, a row of `lower-panic-fixtures`, is red on 56b120b04 without these commits; its repair comes with that join.
- Tests of the translator, `drt`, `smt` and the five files of PROTOCOL §9.2: 2,184 passed.
On c8681b554, over 23a828521 (the same packages): `record-tsir --all` wrote one recording again (f66f3196…, a new sentence of T-P6-467 in the note of an assumption), and the quick checks are green.

### 2026-12-28T13:44Z · obj-O7 · a correction to the entry above
- Found by a1633c41cdf09db76: 908820777 differs from the approved commit in more than an import line. It also holds a change that belongs to T-P6-410: in `closeOverRefusedDependencies` (`lower/module.ts`) the map with several rows for one id, and `refusable`, became a map with one row for each id. A late edit slid into the wrong commit during a rebase.
- The result is the same: `assertUniqueOutcomeIds` runs directly before the closure. a4acaf9379d5cf3d7 (T-P6-410) and a868d9042a7000864 (T-P6-488) have read it. The commits stay as they are.

### 2026-12-28T14:57Z · obj-O7 · on main cd8dcff73, be236f7a1, ready for `done`
- The seven commits (6fff68f10 to 5b8de49bf) are unchanged against 70a95eb51..da175763b.

- Quick checks green. `lower-panic-fixtures`, `long-programs`, `refusal-closure`, `declaration-order`, `type-map-checkpoint`, `ownership-params`, `constant-depth`, `function-uses-skipped`, `initialiser-reach`, `open-function-locals`, `graph`: 1,116 of 1,116 passed. The red row of `lower-panic-fixtures` is gone with the repair on main.
- `check-gate-readers --any` green: no new test is missing in `DATA_READERS`.
- Step 89, be236f7a1 against cd8dcff73: 27 of 27 properties PROVEN for semver and 82 of 82 for tempo, before and after.
- After T-P6-493 with 506 is on main, one more short rebase, then the gate.

### 2026-12-28T15:11Z · obj-O3-rev-409 · review → done

Approved at be236f7a1. The rebased head f03bf5ef1 over main 663e73570 has the same 26 commits, each with the same change (`git range-diff`), the seven of this task among them. No test was run again for this entry; the gate judges the joined tree.

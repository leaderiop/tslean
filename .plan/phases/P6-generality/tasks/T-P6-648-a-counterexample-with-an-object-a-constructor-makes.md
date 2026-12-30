---
id: T-P6-648
title: "A counterexample that holds an object of a class is confirmed where a call of its constructor gives it"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-29T23:24Z
size: M
priority: normal
depends_on: [T-P6-647]
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/export-names.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/export-names.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/replay-target.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/plain-objects.ts"
  - "packages/front/src/types/plain-types.ts"
  - "packages/front/test/plain-types.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/fixtures/analyze-class-objects/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-650.md"
  - "docs/cli.md"
  - "vitest.config.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-650
---

# T-P6-648 — REFUTED with an object that Node's constructor made, and the call is printed

> **Filed 2026-12-29 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. The second half of T-P6-647, which makes every such counterexample "not confirmed".

## Goal
REFUTED comes back where it is earned: the object of the counterexample is one that a caller can have.

## Why
After T-P6-647 a real fault is only "not confirmed" when the input holds an object of a class. Price of today: 0 functions (T-P6-647); it grows when more classes are extracted.

## Instructions
1. A class with a private, protected or `#` member: only its constructor (or a subclass) makes a value of it. A counterexample that no call gives is not REFUTED.
2. A class with public members only: TypeScript takes an object literal for it, so a caller can pass one. REFUTED may stand, and the report says that the object was written as a literal and not made by the constructor.
3. Where a call of the constructor that gives the object is found and run in Node, the function runs on that object, REFUTED stands, and the call is printed.
4. The same inside a record, a list and a union, and for a class with a field initialiser or a static factory.
5. What cannot be told stays "not confirmed", with the reason.
6. Look whether `drt` should draw such parameters by the constructor too: it passes a record of the drawn fields.

## Acceptance criteria
- [x] A row for each of 1 to 4, with Node's answer; the printed call is run again by the test and gives the object
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T00:38Z · obj-O6 · claimed → review
- Did: `packages/cli/src/class-objects.ts` (new) looks for a call of a constructor or of a static method that gives the object of the model, and `packages/drt/src/tsrunner.ts` makes it in Node, compares its fields and runs the function on that object. `plain-objects.ts` gives the places of the objects. The front end says which members outside code can call (`export-names.ts`), which classes take a literal and which ids of the TSIR stand for one class (`plain-types.ts`). `reify.ts` judges the input that ran. The row and stdout print the call (`made`).
- Instructions: 1 to 4 have rows in `packages/cli/test/analyze-class-objects.test.ts`; the test runs the printed call again and compares the object and the result. 5: `unconfirmed` with the number of calls that were tried.
- Not in the instructions: the model leaves fields open that it does not need, and a constructor sets them. So the nearest object that a call makes may run in place of the model's. It is shown and judged with its own fields, and counts only if it confirms and the `requires` take it.
- Instruction 6, `drt`: no function of the 53 modules in `fixtures/golden/tsir` takes an object of a class that has its constructor in the TSIR, and `drt` runs these goldens only. Nothing to change today.
- Acceptance: the six test files that `node scripts/affected-tests.mjs --run <changed files>` asks for: exit 0. `npx tsc -p packages/tsconfig.json --noEmit`, `node scripts/check-test-types.mjs`: exit 0.
  `node scripts/record-tsir.mjs --check`: exit 0, 506 recordings are what the front end gives, on the code of adabf2fe4; after that the fixture got one more class, and its recording was made again by its test.
- Tree: code head 1176b5f0d, on T-P6-657 (merge fda56a171).
- Baseline-only: no
- Probes: 47 mutants by hand (drt 14, front 13, smt 6, cli 14). 44 killed at once, 3 survived. `like-size` was a check that changed nothing, and it is taken out; `primitive` and `same-name` got a row each and are killed. So 46 of 46 on the code that stays.
- Regenerated artifacts: one recording made again (the fixture has a new module).
- Flakes: none
- Evidence: adabf2fe4, 1176b5f0d; CCR-EL-650
- Deviations: none
- Open, limits where a real fault stays `unconfirmed`: a constructor that computes its fields; an object in a map or a set; a variant of a union by a tag that is itself a class with a hidden member; what TypeScript derives from such a class; two class expressions with the same fields, which have one id in the TSIR.
- Next: lands after T-P6-657. Whole suites are left to the gate.

### 2026-12-30T00:41Z · obj-O6 · note
- The gate group `source-readers` was red on ac9701e82: `packages/tsir/test/spread-calls.test.ts` allows no call with a spread list without a bound. Three calls in `class-objects.ts` are written without one; the test file of the task gives the same.
- One more limit: `from` names a class by its name, so for an input with two classes of one name from two modules the printed call does not say which is which. The run itself takes each from its own module.

### 2026-12-30T01:02Z · obj-O6 · note
- Review of obj-O1-rev-430: `analyze` tried `undefined` for a parameter that takes `null` only, so a row could be REFUTED with a call that TypeScript refuses. Now only what the type of the parameter takes is tried: `null` too where it is allowed, and no field that holds `undefined` or `null` for a parameter without it. Rows: `nullOnly`, `fromNull`, `fromNothing`, `wider` of the fixture.
- One more limit, the other way: the TSIR says `num` for `1 | 2` and `str` for a template type. For a parameter or a field of such a type the call can have an argument that TypeScript refuses (`new C(NaN)`), and the row is REFUTED with it. `f(n: 1 | 2)` has the same fault on main, without a class. It is named in §7 and is a task of its own.

### 2026-12-30T01:20Z · obj-O1-rev-430 · review → done (head 4efe86adc)
- **Did:** read the whole change on 9a2afcec7 and sent it back; read the repair 9a2afcec7..384a3ff0b and approved it.
- **Acceptance:** criteria 1 and 2 hold. `pnpm check` stays unticked. Whole suites: in the gate.
- **Found by me and repaired:** `undefined` was tried for a parameter that takes `null` only, which gave a false REFUTED. A field that holds `undefined` or `null` could go to a parameter that takes neither.
- **Tree:** head 4efe86adc, base 7db2d8c4a (the join of eight), which must land first. The content was reviewed on 384a3ff0b; the range-diff shows "=" for each commit of code, one recording that the base has already, and moved lines in the task file.
- **Probes:** 32 modules of mine with one function each, 27 of them with a class, through `analyze` on 384a3ff0b: constructors with one kind of empty value, inherited and private constructors, overloads, brands, fields that hold more than the parameter, nested classes, literal and template types. The false REFUTED is gone (`nullparam`). The only calls printed that TypeScript refuses have a literal or a template type, which is the limit of §7.
- **Mutants:** none by me.
- **Commands:** on 384a3ff0b `analyze-class-objects`, `program-config`, `same-node-guard`, `source-rows-guard`, `builtin-facts-guard`, `translate-front-free-guard`: 6 files, 158 tests, green. The static steps of the gate passed (partial run, exit 3). On 4efe86adc `analyze-class-objects`, `program-config`, `source-rows-guard`, `builtin-facts-guard`: 4 files, 138 tests, green. On 9a2afcec7 seven test files, 334 tests, green.
- **By the author, not repeated by me:** 46 mutants and 6 of the repair, all killed (the 6 on d13cb497c, one line before this head); the four gate groups and `record-tsir --check` (509 recordings) on 4efe86adc.
- **Not run by me:** whole suites; the static steps on 4efe86adc, which the author ran.
- **Limits:** those of §7; literal and template types are T-P6-678. One that §7 does not name: a `requires` of the constructor or of the static method is not looked at, so `new C(NaN)` can stand in a REFUTED row though the constructor says `requires n >= 1`. The contract of the judged function does not say it either. It is repaired with T-P6-678 (coordinator's order).
- **Recordings, regenerated artifacts, flakes, baseline-only:** one recording made again by the author; no flakes, nothing baseline-only.
- **Valid for:** 4efe86adc, and a move of it whose range-diff shows only "=".

### 2026-12-30T02:29Z · obj-O1-rev-430 · done, two additions read (head 46931e064)
- **Did:** read the line that came after my approval, and the join with T-P6-626. Yes to both.
- **The line** (1e85618fe, here 46931e064): `typesByLiteral` in `plain-types.ts` asks `isAssignable` through `certain`. No result changes: a failure of the checker is an error now, and the `catch` around it answers `false`, the answer that promises less. `lower-panic.test.ts` asks for this of every read. My review had not run that test, so I missed it.
- **The join** (c25a3b8a0, in `packages/front/src/extract.ts` and `packages/cli/src/pipeline/extract.ts`): both sides are there, the fields of T-P6-626 (`notEs`) and of T-P6-648 (`callableMembers`, `openTypes`, `classTypes`). The line written anew takes `pathOf` for the same call. The other commits are equal by `git range-diff`, but for the task file in one.
- **Commands:** on 1e85618fe `lower-panic.test.ts`, `plain-types.test.ts` and `same-node-guard.test.ts`: 3 files, 168 passed; `tsc -p packages/tsconfig.json --noEmit` exits 0.
- **Not run by me:** any test on 46931e064, the joined head. Landing place 2 runs `lower-panic.test.ts` and the changed test files there before its gate.
- **Valid for:** this head, and a move of it whose range-diff shows only "=".

### 2026-12-30T03:50Z · obj-O1-rev-430 · done, the list of the panic sweep read (head e7e8df882)
- **Did:** read e7e8df882, one commit on 37c4c1ee3. Yes. It adds six entries to `UNREACHED` in `packages/front/test/support/lower-panic-sweep.ts` and changes no source.
- **Why it came late:** `lower-panic-fixtures.test.ts` was red on the head that I had approved, for these six reads of `export-names.ts` and `plain-types.ts`. I had run only `lower-panic.test.ts`, so I missed it.
- **By the author, not repeated by me:** `lower-panic-fixtures.test.ts` and `lower-panic.test.ts`, whole, on e7e8df882: 396 passed, exit 0.
- **Not run by me:** any test on e7e8df882. Whole suites: in the gate.
- **Limits:** the two entries of `export-names.ts` say that the reads are asked after the program is built; `callableMembers` is asked in `onLoaded`, before lowering. The author corrects the wording with T-P6-681.
- **Valid for:** this head, and a move of it whose range-diff shows only "=".

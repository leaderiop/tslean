---
id: T-P6-678
title: "`analyze` says REFUTED only with values that the declared type has: `1 | 2`, a template type"
phase: P6
lane: drt
status: done
owner: obj-O6
claimed_at: 2026-12-30T01:04Z
size: M
priority: critical-path
depends_on: [T-P6-648]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/tsir/src/declared-values.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/declared-values.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/src/types/declared-values.ts"
  - "packages/front/test/declared-values.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/test/declared-values.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/declared-values.test.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-667.md"
  - "docs/cli.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/module.ts"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: CCR-EL-667
---

# T-P6-678 — No REFUTED with a value that the type does not have

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found by obj-O1-rev-430 in the review of T-P6-648.

## Goal
Each value of a confirmed counterexample is one that TypeScript takes at its place. Where that cannot be read, the row is not decided and says why.

## Why
On main (6254d8b0f) `analyze` says REFUTED for

```ts
//@ ensures __result >= 1
export function f(n: 1 | 2): number { return n }
```

with `n: NaN`. The function is right: no caller can pass `NaN`. The same in a record field and in a list, and with `s: ""` for a parameter of the type `x${string}`. The TSIR says `num` and `str` for these types (T-P6-21, T-P0-74), and the analyzer does not know the narrower type. There is no false PROVEN: a theorem over all numbers holds for `1` and `2`.

## Instructions
1. Red first: a parameter, a record field, an element, a type argument, a parameter of a constructor (T-P6-648).
2. The front end says which values the type has where the TSIR drops it. The TSIR stays as it is.
3. The search is inside the type first, so that a real counterexample is found and not lost.
4. Where the type cannot be read, the answer is "not confirmed" with the reason, never REFUTED.
5. The same in `drt`: the values that it draws for such a parameter, and those of the inputs that the solver makes.
6. An object that a call makes counts only if the call keeps what the constructor or the static method requires. One whose `requires` was not read (`TSL-E261`; T-P6-681 reads it) is not called, and the report says so.
7. Say how many REFUTED rows of the recorded programs become something else.

## Acceptance criteria
- [x] A row for each place of 1: a right function is not REFUTED, and a wrong one is, with a value of the type
- [x] No row is REFUTED by a call that breaks a `requires` of a block directly above the function or the member, also inside another call and for the nearest object (any other place: T-P6-681)
- [x] `drt` draws only values of the type, each of a small union
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T03:10Z · obj-O6 · claimed → review
- Did: the front end says beside the TSIR what a type has where the TSIR is wider (`declaredValues`: numbers, a template, unread with the reason, several), and which functions have a `requires` that was not read (`unreadRequires`). The solver gets the values as facts of the input; replay (`reify.ts`) and the calls that make objects (`class-objects.ts`) use only values of the type; the drawn inputs of the comparison with Node too. The TSIR is as it was. EL-COMP-010 §6 and §7, EL-COMP-009 §8.8, `docs/cli.md`, CCR-EL-667.
- Acceptance: the five new test files exit 0 (`packages/{tsir,front,smt,drt}/test/declared-values.test.ts`, `packages/cli/test/analyze-declared-values.test.ts`: 6, 7, 7, 2 and 6 rows); `replay-target`, `analyze-class-objects`, `missing-answers`, `tsapi`, `reify`, `precision`, drt `run` and `compare`: green, 459 of 460 with `lower-panic`, whose one red row (four reads without `certain`) is repaired and was run again alone, green; `lean-comparison` 23 passed; `node scripts/record-tsir.mjs --check` 509 recordings as before. No whole suite was run. The gate groups are named in the message to the reviewer.
- Tree: beb7a1958a8056514fb0116c33fd6a0138ab7554; on 1e85618fe (T-P6-648 and its last commit)
- Baseline-only: no
- Probes: 46 mutants of the first commit, 45 killed (they ran on earlier commits of the branch), and 13 of the lines of the review, 12 killed; the one that lives would need numbers and an unread type at one place of one TSIR type, which do not meet. One lives: the place of a field of an options object in `valuesFor`; the object is made one of its type as a whole right after, so the answer is the same.
- Regenerated artifacts: one recording, of the new fixture
- Flakes: none
- Evidence: 748 programs of the repository (every tsconfig below `packages/*/test/fixtures` and `fixtures`; 77 are refused as a whole). 31 besides the new fixture have such a type or an unread `requires`; `analyze` was run on them before (4efe86adc) and after: 1706 rows, 12 REFUTED before, 9 after. `rankOf` (-Infinity) and `total` ([Infinity]) of `number-literal-unions` are BOUNDED, `specWithCall` of `specs` is unconfirmed, since its `requires` was refused. No other REFUTED row changed, and after the repair of the review the counts of the 31 are the same. The other 717 have neither fact, and then the code does what it did; they were not run.
- Deviations: (1) No task of its own for the walk that did not end: the count found that a type which repeats a part at every level (T-P6-382) was walked once for each path. Each part is asked once now, and a type with more than 1000 narrower parts is unread as a whole, with a row. (2) From the review by a868d9042a7000864: all calls that share an instance of a generic function count (`big<1 | 2>` beside `big<number>`), whichever comes last; the variant records of a union that is met again are noted; a list, a `Date` and a record in one union are told apart. (3) The rule for a `requires` that was not read holds for a block directly above the function or the member; T-P6-681 has the rest. (4) A brand, a hole of another type and a place where the TSIR has one type for several are "not decided", also for the wide one of the several.
- Open: T-P6-681 reads the contracts of constructors and methods, and then such a member can be called again. In the comparison with Node the replies of an Effect port and the types that nobody can read keep the drawn values, and so does the corpus of the repository, whose goldens do not hold these facts (three such places, all brands of Effect).
- Next: whoever makes up a value for a parameter asks `fitted` and `misfitOf` of `@ts-lean/tsir` with the place of the parameter.

### 2026-12-30T03:56Z · obj-O1-rev-430 · review → done (head 9390e0e16)
- **Did:** read the whole change on 8fd0a0286, and after it 60ec72fad and 9390e0e16, which only add nine entries to `UNREACHED` of the panic sweep. Approved.
- **Acceptance:** the first four criteria are met. Whole suites: in the gate. `pnpm check` stays open (PROTOCOL §9.2).
- **Tree:** the tests below ran on 8fd0a0286; no source changed after it.
- **Probes:** programs of my own through `analyze`. A wrong generic function that is called with `1 | 2` and with `number` is REFUTED in both orders of the calls. A parameter of a record type stays unconfirmed, as the specification says. A generic function that calls a generic one is refused with TSL-E217. A union that is met again is `several`.
- **Found in the review, repaired by the author:** on 81853ca6e a REFUTED row was lost, depending on the order in which a generic function is used.
- **Commands:** 20 test files on 8fd0a0286: 844 of 845 passed. The red one was the list of the panic sweep, repaired by the two commits above. The static steps passed (partial run).
- **By the author, not repeated by me:** `lower-panic-fixtures.test.ts` and `lower-panic.test.ts`, whole, on 9390e0e16: 398 passed, exit 0. `node scripts/record-tsir.mjs --check` on 8fd0a0286: 510 recordings as before. The mutants (46, 45 killed; 13, 12 killed) and the comparison of 31 programs (1706 rows, REFUTED 12 before and 9 after).
- **Not run by me:** any test on 9390e0e16, whole suites, mutants.
- **Limits:** a `requires` is not read where a `/** */` stands between it and the member, above a class or the first signature of an overload, or behind code on its line. There a call can still break it. T-P6-681 repairs this. The entries of `export-names.ts` in the sweep's list say "after the program is built", but `callableMembers` is asked in `onLoaded`, before lowering; the wording is corrected with T-P6-681.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one new recording by the author; no flakes, nothing baseline-only.
- **Valid for:** 9390e0e16, and a move of it whose range-diff shows only "=". 60ec72fad falls away on a main that has T-P6-648.

### 2026-12-30T11:25Z · obj-O6 · after done: the join with T-P6-654 and T-P6-492 (code ccc0dae62, rows 03d036692)
- **Did:** three commits on cb79e8962, the last one only two rows. ae4f9c9bc: T-P6-654 replaced the lines of an annotation block, so a `requires` that nobody read is found by what the syntax tree has below the block (a statement, a member of a class, all signatures of an overload up to the body), and by the line after it. ccc0dae62, both found by a868d9042a7000864: a field of an intersection has the values that every member allows (`{ n: number } & { n: 1 | 2 }`), and each registration of an anonymous record counts, so that two intersections of one shape are told apart.
- **Acceptance:** on ccc0dae62: 22 test files, 1410 passed, exit 0, `lower-panic` and `lower-panic-fixtures` whole among them; the gate groups `static-steps`, `guards` and `source-rows` green, `source-readers` red by two rows of T-P6-521 alone (`module-init.ts`, `visible-calls.ts`), which stands below in cb79e8962 and is out of the round. So the commits up to ccc0dae62 were also put on 4f463b4af, the round without T-P6-521 (425f3cc5a, no conflict): the type check and all four groups are green there. `node scripts/record-tsir.mjs --check` names three recordings on 425f3cc5a (one unused; `container-of-a-claimed-record`; `unsound-programs`), and the same three on 4f463b4af without this task: the generated files of the round.
- **Tree:** 40e3426994edb6f7962182e02d1519c6da482b87
- **Baseline-only:** no
- **Probes:** 12 mutants of the new lines: 11 killed, two of them by the last commit; the one that lives drops a shortcut for a field that one member has (`types.length < 2`), and the answer is the same. Nine programs through `analyze`: the three of the review, each alone and right, are BOUNDED; two wrong ones are REFUTED with a value of the type; two intersections of one shape in one program are `unconfirmed` with the reason.
- **Regenerated artifacts:** none
- **Flakes:** none
- **Open:** the records of an Effect requirement set (`Services`) and of Effect data classes are noted in the same way (`registerAnonymousRecord`, `registerDeclaration`), and no row covers these two. In front of T-P6-681 the limit of a contract behind code or in `/*@ … */` stays; one below a `/** */`, above a class or above the first signature is found now, where the review above says it is not.
- **Next:** T-P6-681 replaces `placeBelow` in `specs.ts` by `annotation-places.ts`.

### 2026-12-30T11:31Z · obj-O1-rev-430 · done, the repairs after the first approval read (head 0cf157f57)
- **Did:** read ae4f9c9bc, ccc0dae62, 03d036692 and the handoff. Approved. My first approval (9390e0e16) was too early and I withdrew it: two intersections of one shape shared a record of which only the first use was noted, so a wrong function could be BOUNDED and a right one REFUTED; and a field took the values of the first member alone.
- **Acceptance:** the first four criteria are met, also for a field of an intersection. Whole suites: in the gate. `pnpm check` stays open (PROTOCOL §9.2).
- **Tree:** my programs ran on ccc0dae62, the recording check on 0cf157f57, which only adds two rows and the handoff.
- **Probes:** 25 programs through `analyze`. Seven intersections alone, in both orders: the right ones BOUNDED, the wrong one REFUTED with a value of the type. Pairs with one shared record: `unconfirmed` with the reason, in both orders. Three members, a template text beside `string`, `undefined` in one member: right. A record that both members nest: `unconfirmed`, on the safe side. Six came out `unknown` for another reason (lists, `??`, generic functions, `typeof`) and three were refused, so they say nothing.
- **Commands:** `tsc -p packages/tsconfig.json --noEmit` on ae4f9c9bc: exit 0. `node scripts/record-tsir.mjs --check` on 0cf157f57: exit 1 with one problem, the unused recording ce6683f3, which T-P6-521 left in the round below; its commit 6269b6dc6 removes it. No recording differs.
- **By the author, not repeated by me:** 22 test files on ccc0dae62, 1410 passed, the panic sweep whole among them; the gate groups; 12 mutants, 11 killed. `source-readers` is red on ccc0dae62 by two rows of T-P6-521 and green on the round without it (425f3cc5a).
- **Read of the move to 4f463b4af** (425f3cc5a, range-diff): only an import line around the change differs. That holds too.
- **Not run by me:** the test files, whole suites, mutants.
- **Limits:** a contract behind code on its line or in `/*@ … */` is not read; T-P6-681. The records of an Effect requirement set and of Effect data classes are noted the same way, without a row.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** 0cf157f57 and 425f3cc5a with 03d036692 and the handoff on it, and a move of them whose range-diff shows only "=" or changed context.

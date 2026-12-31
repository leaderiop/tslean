---
id: T-P6-790
title: "A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: \"t\" }), n }`) is accepted, and Lean rejects the module"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-31T19:31Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/test/spread-behind-a-test.test.ts"
  - "packages/translate/test/fixtures/spread-behind-a-test/**"
  - "packages/translate/test/fixtures/conditional-spread-of-literals/refused.ts"
  - "packages/front/test/conditional-spread-of-literals.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/changes/CCR-EL-793.md"
  - "spec/components/016-construct-coverage.md"
  - "docs/unsupported-features.md"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "packages/front/test/fixtures/construct-coverage/codes/translator.ts"
  - "packages/front/test/support/unsupported-page.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-793
---

# T-P6-790 — A literal that begins with the spread of a value that may be `false` (`{ ...(c && { s: "t" }), n }`) is accepted, and Lean rejects the module

> **Filed 2026-12-31T19:31Z under PROTOCOL §16** (O5) by obj-O5, from the comparison of spread programs with Node that the coordinator asked for before the next slice.

## Goal
`...(a && b)` in an object literal has the value of Node in every position, and no accepted spread gives Lean that does not compile.

## Why
```ts
export const f = (k: number): string => { const o = { ...(k > 1 && { s: "t" }), n: k }; return `${o.n}/${o.s ?? "-"}` }
```
Lean: "`Shapes.Sum_boolean_record_…` is not a structure". The front end gives a `spreadUpdate` whose base is `boolean | record`, and `emitSpreadUpdate` writes a structure update of it. It refuses the spread of a tuple and of a tagged union, but not this one. After another property the front end refuses the same spread (TSL-E216). It is no wrong value: the build stops.

## Measured on main b87e53c69
- Two rounds of spread programs against Node: generic records, explicit `undefined` and `null`, order of evaluation with two errors, variants. No accepted function had another value than Node, nor another first error.
- Of 28 further programs with other values in that place (nil, text, list, tuple, map, set, function, error, instance, dictionary, union of records), only a base that may be `false` has the fault.
- The scan of `.plan/reports/P6-open-task-uses` has no row for it; a scan by syntax found no such spread in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`.

## Instructions
1. `...(a && b)` has the sources of `...(a ? b : {})` (`spreadSources`): a falsy value has no own properties.
2. `emitSpreadUpdate` refuses each other base that is no record, by one rule.

## Acceptance criteria
- [x] a row for each position (first, last, between, alone, over an earlier field, under a later one, nested, twice), equal to Node and red on main
- [x] a row for a condition that is `false`, `undefined`, `null`, 0, NaN and "", and for which error is thrown first
- [x] a base that may be no record and is not written as `a && b` is refused by its code
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:31Z · obj-O5 · filed and claimed
- Branch `tsl/T-P6-790`, from main.

### 2026-12-31T19:36Z · obj-O5 · modelled, not refused; touches
- By word of the coordinator the form is modelled. The rule is in the front end, which has the source of a conditional already.
- `packages/front/src/lower/expr/object.ts` is shared with T-P6-330, which changes one import and one message in `collectSources`; this task changes `spreadSources`. a868d9042a7000864 knows it; the second one to land rebases.
- `conditional-spread-of-literals` keeps the form as refused (`andThen`); the row moves. Reviewer: a4acaf9379d5cf3d7.
- `spread-merge.ts`: the review found that the checker takes `t && b` for a `b` where `t` is of a type parameter. A key that the literal must have and that a falsy `t` leaves out is refused there; it was an internal error.

### 2026-12-31T20:14Z · obj-O5 · handoff
- **Rule.** `...(a && b)` has the sources of `...(a ? b : {})` (`spreadSources`), in every position. Where the type of `a` has no falsy value it is the spread of `b`; an `a` that may fail or has an effect is refused there (TSL-E214), since it would be thrown away.
- **Guard.** `emitSpreadUpdate` refuses each other base that is no record (TSL-E500). Lean rejected it before. It is reached by `((c && x) satisfies false | S)`.
- **Rows.** 43 functions, each at 4 arguments, equal to Node in Lean with the error that is thrown first; a control; 3 refused functions. Conditions: `false`, `undefined`, `null`, 0, NaN, "".
- **Moved.** `andThen` of `conditional-spread-of-literals` was refused TSL-E216 and is accepted now. Spec 005 has the rule (CCR-EL-793).
- **Mutants by hand.** 8 of 8 red, each front one on a fresh extraction. Without the front rule the rows are red.
- **No users found.** The form has 0 uses in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`; the censuses do not change.
- **Not run.** `pnpm check`.
- **Shared file.** `object.ts` with T-P6-330 (local lines).
- **Checks green.** Types, test types, front hygiene, spec changes, goldens, corpus, gate readers, recordings, the three censuses, the Lean scenarios, the related tests and guards. Measured on the base before T-P6-323; the merge with main has no conflict.
- **Open when this was written.** The panic files and the construct coverage were still running.

### 2026-12-31T20:32Z · obj-O5 · touches after review: the coverage of the constructs
- The reviewer asks for `...(a && b)` in the row `ObjectLiteralExpression` of spec 016 and for its way out in `docs/unsupported-features.md`, which is made from the samples and `unsupported-page.ts`.
- T-P6-325 (samples `front.ts`, `declarations.ts`) and T-P6-786 change other rows of spec 016; the page is made again by whoever lands second.

### 2026-12-31T20:57Z · obj-O5 · handoff after review
- **Rule.** `...(a && b)` has the sources of `...(a ? b : {})`. This replaces what the entry before says of an `a` without a falsy value: whether `a` can be falsy is read from its lowered type and not from the checker's type of `a && b`, which leaves the falsy part of a type parameter, of `{}` and of a template type out. The first version gave a wrong value there; the reviewer found it.
- **Limit.** Not in every position: where the type of the literal requires a key that a falsy `a` leaves out, which TypeScript says for an `a` of a type parameter, it is refused (TSL-E500). The way out is `...(a ? { k } : {})`. An `a` that is never falsy and may fail is TSL-E214.
- **Rows.** 48 functions at 4 arguments, equal to Node in Lean with the error that is thrown first; 11 `falsy…` functions refused, each shown in Node to lack the key. `falsyUnion` kills the mutant `decl !== undefined`.
- **Texts.** Spec 005 and 016, `docs/unsupported-features.md` with a refused example, CCR-EL-793, the provenance of the fixture.
- **Mutants by hand.** 9 of 9 red, each front one on a recording that was deleted and made again under the mutant.
- **No users found.** The form has 0 uses in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`.
- **Checks green.** On 018c1374b: types, test types, front hygiene, spec changes, goldens, corpus, guards, gate readers, recordings, the related tests and the construct coverage, the generality and the translate census. On 472a2a026, which changes tests and provenance only: its test, the printer guard, spec changes and touches.
- **Open when this was written.** The qadi census, the Lean scenarios and the panic files were still running on 018c1374b; they were green on b65d93905, before the repair of the rule. The result goes to the reviewer and to the landing place.
- **Not run.** `pnpm check`.
- **Shared file.** `object.ts` with T-P6-330 (local lines).

### 2026-12-31T20:58Z · obj-O1 · review → done
- **Verdict.** Accepted: code at 018c1374b, tests and provenance at 472a2a026, handoff at 3dc361408. The first version (b65d93905) was returned: with `t: T` it kept a key that Node leaves out.
- **Own comparison with Node, on 199063a26.** 450 functions made by a program, `t && b` for each kind of `T` and each position: 108 equal in 4,320 cases, 0 different, the others refused. The 33 programs that showed the fault: 20 equal, 13 refused, each of the 13 lacks the key in Node. 018c1374b changes no code of the front end or the translator after that.
- **Read.** The rule, the guard of `spreadUpdate`, spec 005 and 016, the page for users, the change record.
- **Run on 472a2a026.** `spread-behind-a-test.test.ts` and `conditional-spread-of-literals.test.ts`: 24 passed.
- **Not shown on the final code.** The qadi census, the Lean scenarios and the panic files: the author's run was not finished. They were green on b65d93905. A red one stops the landing.

### 2026-12-31T21:43Z · obj-O5 · back to review: two reds
- **Two reds after the `done` of 1c909ba1f, my fault.** `mutation-expr-s06.test.ts` and `emission-throw-sweep.test.ts` build a merge by hand that has no source for a required key, and expect the internal error TSL-E599. The task had made each such case the refusal TSL-E500. My related tests were chosen by file name, and these two files were not among them.
- **Repair, bf985faa0, `spread-merge.ts` only.** The refusal stays where the literal has a conditional spread, which may leave the key out. Without one the checker rejects such a program, so the internal error is back: a refusal there would hide a fault of the front end. No test was changed, and no program gets another value.

### 2026-12-31T21:48Z · obj-O5 · touches: a row on merges built by hand
- `mutation-expr-s06` was red after the review: it expects an internal error for a required key that no source has. A row there holds where the refusal of this task ends.

### 2026-12-31T21:56Z · obj-O5 · handoff, second repair
- **The reviewer's rule, 5f6abe4d2.** bf985faa0 was still too wide: a conditional spread of another key, or the path from nine ways on, still gave the refusal and said something false. At both places the refusal (TSL-E500) is now given only where a conditional spread may give the very key that is missing; every other missing key is the internal error TSL-E599, which no program meets.
- **Rows.** `mutation-expr-s06.test.ts`, with 2 ways and with 16: no source has the key, or only an optional key of a plain spread has it (internal error); a conditional spread, or one inside another, may give it (refused). Three mutants of the rule are red. The tests that were red are unchanged.
- **Whole suites.** `packages/translate` on 5f6abe4d2: 444 files, 5781 of 5781 tests. `packages/front`: green in the gate of landing place 2 on 3a7112ff3, which holds 1c909ba1f; no source of the front end has changed since. That gate had 24 checks green and none red, among them drt, both qadi censuses, the generality census and the Lean scenarios. The cli and drt suites on the new head are left to the gate.
- **Also on 5f6abe4d2.** The type checks of packages and tests; touches.

### 2026-12-31T21:56Z · obj-O1 · review → done
- **Verdict.** Accepted: code at 5f6abe4d2, handoff at c17c69a5e. This replaces my `done` of 1c909ba1f, which was wrong: I had run only the two test files of the task, and two tests of the translator were red.
- **Read.** The diff since 1c909ba1f: the rule at both places of `spread-merge.ts`, and its rows. A key that a conditional spread may give is refused, every other missing key is the internal error.
- **Own comparison with Node, on 5f6abe4d2.** The 33 programs: 20 equal, 13 refused, the same as before. The 450 functions: 108 equal in 4,320 cases, 0 different, the others not translated.
- **Not run by me.** The whole suites; the counts of the translator are the author's. The suite of the front end was green at landing place 2 before this repair, which does not touch it.

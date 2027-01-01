---
id: T-P6-811
title: "A getter that an intersection reaches is a plain field in the model: two reads count as equal, and in Node they are not"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2027-01-01T06:38Z
size: S
priority: critical-path
depends_on: [T-P6-807]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/names.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/member-names.test.ts"
  - "packages/front/test/getter-is-no-field.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_panic-no-field.md"
  - "packages/front/test/fixtures/panic-no-field/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-826.md"
  - "tests/random-numbers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-826
---

# T-P6-811 — A getter that an intersection reaches is no field

> **Filed 2027-01-01T06:38Z under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. A false result, older than the slice that found it (the names that the checker gives to members).

## Goal

A getter, a setter, `valueOf`, `toString` or `[Symbol.toPrimitive]` of a data type is refused TSL-E310 by whatever way its type reaches it, as in the record alone.

## Why

`class C { get x(): number { return Math.random() } }` and `(o: C & { readonly z: number }): number => o.x`: extracted, with `x` as a plain field. The model proves two reads equal, and in Node they differ. `(o: C)` alone is refused. The mapping of a record asks the question at three of the five places that make fields.

## Plan

1. The question is asked where a field gets its name (`fieldNameOf`), so no builder of fields can leave it out.
2. A mapped type (`Pick`, `Readonly`) makes a new member of a getter: the declaration says what it was.
3. The slice on member names (a `#` member is refused TSL-E107, and no number of the checker reaches a field, a name or a message) is on the same branch. It has no task of its own.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/getter-is-no-field.test.ts packages/front/test/member-names.test.ts` → exit 0, the new rows red before the repair
- [x] Each form that stays accepted is shown against Node, with a getter that answers otherwise at each read
- [x] What covers an object with a getter that is given where `{ x: number }` is asked is named here
- [x] The cost on qadi and `fixtures/generality` is measured
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T08:18Z · obj-O7-rev-421 · claimed → review
- Did: `types/naming.ts#fieldNameOf` gives every record field its name, in all five builders (`structural.ts`, `collect.ts`, three in `map-type.ts`), and refuses a member that runs code when it is read (TSL-E310), is private (`#p`, TSL-E107) or is keyed by a symbol (TSL-E102, as before). `isRealmMember` asks the kind of the declarations too: a mapped type makes a plain property of a getter. `types/names.ts#memberText` names a member in a message without the number of the checker. Spec 007 §10; CCR-EL-826. The slice on member names (O6) is in the same commit: both rules meet in the one function.
- What was wrong: of 86 forms with a getter, a setter, an `accessor` field, `valueOf` or `toString`, 50 were accepted as a plain field and are refused now (49 TSL-E310, one TSL-E107 for its `#` member): an intersection in every position, every mapped type, an interface that extends one, and a member of a union with a tag. Of 63 forms with a `#` member or a symbol as a key, 23 had the number of the checker in a field or a name, so their output changed with the other files of the program. Now each gives the same bytes in two programs with the files in opposite order.
- What stays accepted, run in Node with a getter that answers otherwise each time: `Pick<C, "w">` and `Omit<C, "x">` leave the getter out (0 and 0 for `o.w - o.w`). `Record<keyof C, number>` and `{ [K in "x"]: C[K] }` say what `{ readonly x: number }` says; the caller that gives a `C` there is refused (next point).
- An object with a getter where `{ x: number }` is asked: inside the program the translator refuses the caller TSL-E512 (`C → Plain has no conversion`); from outside, the realm assumption `a:realm.3` (no accessors or `valueOf` on data types) stands in every report.
- A member declared `private` or `protected` has its plain name and stays a field, as in the class alone.
- Stricter than needed: a data class (`Data.TaggedClass` and the like) over props that have a getter is refused, though its instance holds a plain copy in Node. It agrees with the type of the props alone.
- Stricter than the class alone: a class with a getter is a record of its fields, and only a read of the getter is refused; as a member of a union with a tag or of an intersection it is refused even where nobody reads it. T-P6-813 is filed for it. Spec 007 §10 names it. Three older rows had such a union: `eitherTag` of record-class-literal-extra-members (extracted, now TSL-E310; `eitherTagged` beside it, of a class with a method, is extracted), the alias `Gets` of result-annotated-variant (not refused, now TSL-E310), `reads` of wider-record-literals (TSL-E214, now TSL-E310; `calls` and `acts` beside it, two classes with one variant record, are extracted and TSL-E214).
- The name of the type in the message is read once, in `realmRefusal`, after the refusal is certain, and it is listed in `BARE` of the sweep: a panic of the checker there gives an empty name and keeps TSL-E310, where `certain` would give TSL-E241.
- The sweep of panics has a program for the members that are no field (`panic-no-field`), and one pair more, `panic-no-field: resolveAll`. It alone reaches the read in `privateNameOf` (`names.ts`). The line that reads the text of a type is reached by `expr` first, and by `class-member-kinds`, `panic-schema-wiring` and `panic-no-field` after it, so the pair `expr: typeText` sweeps it.
- Cost: qadi (nine packages), the two fixture projects, and compare-versions, std-semver, tempo and zod of `fixtures/generality`: 17,688 lines of outcomes, codes, messages and hashes of modules, no difference. luxon is JavaScript and refused whole. Measured at 3fd169485; since then only the place where the name for the message is read changed in src.
- Acceptance: the two new test files green on 91afeb0f9's content, with the three older ones (164 tests); the new rows are red on the old source. On 2ee4b33f3 the scans of the panic sweep and the new pair are green. Of the 136 related files, on the source before the last repair, 132 were green and four gave one red each, which the last commits repair. Type checks, front hygiene and the check of callers are green on 91afeb0f9. A longer run, of 182 files with the whole sweep, was not finished at this entry (57 files, 0 red): the full run is the gate's, on the joined tree
- Tree: 648f4c90315e6549aa83ed9f15e741256fc9c742 (sources, before this entry); base: the join of place 1, main with T-P6-802, T-P6-807 and T-P6-808
- Baseline-only: no
- Probes: 13 hand mutants at 3fd169485, 11 killed, two of them by rows added for it (a setter alone behind a mapped type; a key spelled `"__#1@#p"` by the source). Two survive in the new files' tests: the question in `structural.ts` for a declared variant, older than this task, which the variant's own record has asked already; and, in `signatureOf` of `map-type.ts`, a member that is no field, which would have to match the fields of a record that has none such.
- Regenerated artifacts: the recording c3dacd8a… of checker-string-fidelity: a literal whose key is a lone surrogate has the type `Crossed` that it is written at, where `signatureOf` took the checker's U+FFFD for the key and a second record was made; on 91afeb0f9 the check finds all 616 recordings and the goldens unchanged
- Flakes: none
- Evidence: this branch
- Deviations: 1. The slice on member names has no task of its own (§16; coordinator). 2. The related tests ran after the first release of the head, and gave the reds that the last commits repair. 3. Not run here: the whole suites of front and translate (the gate's run counts, §9.2).
- Open: none
- Next: T-P6-813, after T-P6-811 and T-P6-812.

### 2027-01-01T08:57Z · obj-O1 (reviewer) · review → done (e86d41ab5)
- **Read:** every commit of the task and the handoff. The source files of the rule, its two test files and the sweep are the same on this branch as on 2ee4b33f3, the head of my yes. No finding is left. Each place that makes a field of a record takes its name from `fieldNameOf`; the only other builder makes the keys of services.
- **Own checks:** 102 programs of mine in the first round, at 3fd169485: in none is a getter, a setter, an `accessor` field, `valueOf` or `toString` read as a plain field, and the plain forms beside them are as before. Most of them again at 91afeb0f9, whose source is this one, with the same result. Its two new test files were green at 3fd169485, 86 tests.
- **A yes of mine was too early:** at b2e768bd7 I had run only the two new files. The author then found one red each in four of 136 related files and one in the sweep. They are repaired, and I read the repairs. Three older rows have another outcome now; each keeps its purpose by a row beside it.
- **Read without `certain`:** the text of a type in `realmRefusal`. It is asked only when the refusal is certain, and a contained panic answers "", so only the name is lost.
- **Mutants:** 13 of the author at 3fd169485, 11 killed. I accept the two that live by reading: one question is asked again by the variant's own record, and the other would have to match a record that has such a member.
- **Accepted as stricter than Node needs:** a class with a getter in a union with a tag or in an intersection (T-P6-813), and a data class over props with a getter.
- **Suites: run by landing place 1, not by me,** on b2c94f04f, 09:24 to 09:57 local time, joined with T-P6-806, T-P6-511, T-P6-804 and T-P6-812: 28 checks green. Files run and taken over: front 378 and 26, with the whole panic sweep; translate 36 and 425; cli 98 and 30; drt 3 and 48. The recording c3dacd8a… was made again on that tree, since T-P6-804 changes it too; what changed in it is place 1's statement.
- **Not run:** `pnpm check` (the sentinel, §9.2), mutation tests, and the files that the gate leaves to the check of main. The cost on qadi and the outside projects was measured at 3fd169485 and not again.

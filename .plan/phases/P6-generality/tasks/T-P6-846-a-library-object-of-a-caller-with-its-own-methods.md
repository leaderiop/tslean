---
id: T-P6-846
title: "A theorem about a `Map`, a `Date` or a class that a caller gives is proven, and Node runs a method of the caller's subclass"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T23:10Z
size: M
priority: critical-path
depends_on: [T-P6-843]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - docs/getting-started.md
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/library-object.ts"
  - "packages/front/src/ownership/made-by-program.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/library-object-kind.test.ts"
  - "packages/front/test/fixtures/library-object-kind/**"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "tests/fixtures/gate0/**"
  - "tests/gate0-rows.test.ts"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/005-tsir-v0.md"
  - ".reports/tsl/**"
  - "spec/changes/**"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/types-holding.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-866
---

# T-P6-846 — A library object of a caller has a method of its own

> **Filed 2027-01-01** by obj-O1 on the order of the coordinator: finding G0-2 of the study of gate 0 (`gate0/theorems/t06-library-objects-from-a-caller` in `tsl-gate0-study`). An edge of T-P6-316.

## Goal
No theorem about a library object or an object of a class that is false in Node for a caller's subclass stays PROVEN without a located entry that excludes the object.

## Why
```ts
export const absent = (m: ReadonlyMap<string, number>, k: string): boolean => m.has(k) || m.get(k) === undefined   // PROVEN true for all m and k
export const steady = (d: Date): boolean => d.getTime() === d.getTime()                                              // PROVEN true for all d
```

TypeScript accepts these values without a cast, and Node gives `false` for each:

```ts
class Counts extends Map<string, number> { override get(k: string) { return super.get(k) ?? 0 } }
class Ticking extends Date { #n = 0; override getTime() { return this.#n++ } }
```

On the main branch no entry excludes them: `a:realm.1` holds, `c:callers` asks for the declared type only, and `Ticking` is what the text of `a:realm.7` asks for. T-P6-839 adds to `c:callers` that no list, `Map` or `Set` of a caller has a method of its own; that is not located, and it does not speak of a `Date` or a class.

## Decision (coordinator, 2027-01-01)
The form of T-P6-843: a located entry at every value of a library object type from outside on which a member is used or a question is asked. Its words say in substance: it is made by `Map` itself, so its prototype is `Map.prototype` and it has no own member of that name. The short and the located text of `a:realm.7` for a `Date` are made equal to it. For an interface (`ReadonlyMap`, `ReadonlySet`, `Iterable`, `PromiseLike`, `ArrayLike`) the words say which real object the model takes it for.

**Changed after the table (coordinator, 2027-01-01).** A `Map`, a `Set` and a `Date` get the located entry. A list does not: it would stand at 416 of 956 recorded theorems, and `c:callers` stands there already. `const d = new Date(n); d.getTime()` loses its `a:realm.7`, since the program makes the object. Conditions:
- The sentence on lists in `c:callers` is exact: the prototype is the `Array.prototype` of this program, and the list has no own member with the name of a built-in one, symbols included (`constructor`, which `map` and `slice` ask for the kind of the new list, and `Symbol.isConcatSpreadable`). It holds for lists inside records, lists, unions and dictionaries, and for what a handed-in function gives back. It no longer speaks of `Map` and `Set`. One test row for each line of the table holds the words against the value.
- The lines of the report and of the screen for a theorem on `xs.map(f).length === xs.length` are shown to the coordinator.
- drt never draws such values, and says so by the same entry.

**An `Effect` of a caller (coordinator's question of 2027-01-02).** The entry stood at a `yield*` only, for an own iterator. `Effect.succeed(1)` with an own `value` of 7 gives 7 by `yield*` and `Effect.catch`, and 1 by `Effect.map`, so `Effect.map(e, (n) => n)` equal to `e` was PROVEN and false in Node. The sentence says now that the library made the `Effect` and that it has no member of its own in place of one of the library, and the entry stands at each function of `Effect` that runs one from outside. Of `Option` and `Result` only fields are read; `Exit`, `Cause` and `Chunk` are refused.
- The types of Effect (Option, Either, Chunk, HashMap and so on) are looked at: a value from outside can be an object made by hand that type checks. So is a factory from a package.
- Nothing falls between this task and T-P6-843: dictionaries and records with a function field are named there or here.

**A value that holds itself (coordinator, 2027-01-01).** `last(l: Link)` walks `next` until `null`; "ends for every `l`" is PROVEN, and Node never returns for `ring.next = ring`, which has the declared type without a cast (`gate0/theorems/t15-a-value-that-holds-itself` in `tsl-gate0-study`). A type in Lean is a finite tree, so every theorem about such a value assumes that there is no ring, `last l = pure (f l)` as well. EL-COMP-007 §5a says it for the visited set only.
- A located entry, "holds itself nowhere: it is a finite tree", at every theorem whose argument from outside has a type that can reach itself: through lists, dictionaries, unions, other records, and what a handed-in function gives back.
- For an `unknown`, one exact sentence in `c:callers`.
- Count both before the code. Where the located entry stands at more than about 100 of the 956 recorded theorems, the coordinator is told, and the sentence holds for all.
- Show that each way in which a program could make a ring itself is refused: a field written later, a closure, a getter, a list put into itself.
- The same value held twice without a ring, `{ a: x, b: x }`, needs no entry as long as nothing asks `===` of objects. Say how `===` of two such fields is answered.

**Counted and decided (coordinator, 2027-01-01).** The located entry would stand at 283 of the 956 theorems. So there is no located entry: one exact sentence in `c:callers` holds for all values, `unknown` included. A reader must find their own case in it: "no value handed in contains itself, directly or through its fields, lists or dictionaries; a ring of linked objects, or a child that holds its parent, is not covered", and that a statement that a call ends depends on it. The short form on the screen names it too. `docs/getting-started.md` gets the same example, `last(l: Link)`.

**The rows of gate 0 (T-P6-857, 2027-01-01).** The study moves from `gate0/` to `tests/fixtures/gate0/`, so each path `gate0/…` in this file is there now. The rows of this task in `rows.mjs`: `t06` `absent_always`, `absentM_always`, `isListM_never`, `steady_epoch` (G0-2), and `t15` `last_ends` (G0-4). Each is red until the declaration is refused or the theorem names why. `TZ=UTC node scripts/low.mjs -- node --experimental-strip-types tests/fixtures/gate0/all.mjs --part t06,t15`, with Node 22.22.0. Where the entry says it in other words, `words` of the row is changed, and the reviewer reads the words against the value in `node.spec`. The `words` of the four `t06` rows are made narrower with this task (found by obj-O7): they accept `class that extends`, and since T-P6-839 `c:callers` says "an object of a class that extends `Array`", so a row can be green without this task. They ask for the words of the entry of this task about `Map`, `Set` and `Date`, and each row is shown to be red without the fix.

## Instructions
1. Make the table first and send it to the coordinator before the code. One line for each of `Map`, `Set`, `ReadonlyMap`, `ReadonlySet`, `WeakMap`, `Date`, `Error` and its subclasses, `RegExp`, `Promise`, the typed arrays, a list and a `ReadonlyArray` (a class that extends `Array`; an own `map` or `Symbol.iterator`), `URL`, and whatever else has a model. Each with Node beside it, and which entry excludes the value today.
2. Classes of the program in the same table: `class A { f() { return 1 } }` and `g(a: A) = a.f()` with a caller's `class B extends A` that has another `f`; a getter in the place of a field; a field to which a `Proxy` gives a changing value.
3. Inside the program `TSL-E205` refuses the subclass. Show in a test that no other flow gets through: a class expression, `Object.setPrototypeOf`, a factory from a package.
4. No entry where the program makes the value.
5. Settle with the sentence of T-P6-839 in `c:callers` what each of the two says, so that no value is excluded by words in one place and allowed in the other.
6. Count the recorded theorems, the accepted declarations of qadi and those of the outside projects that get the entry.

## Acceptance criteria
- [x] Both theorems above carry the entry, in rows that run Node → exit 0
- [x] The table stands in a test
- [x] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The kind of a value, such as `Array.isArray(m)` of a `ReadonlyMap`: T-P6-843. A hidden `then`: T-P6-844, which comes after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T23:10Z · obj-O6 · claim
- By the coordinator's word this begins on the branch of T-P6-843 (b81bef331), before that has landed. T-P6-843 lands first, then this, then T-P6-844 (a868d9042a7000864).
- CCR-EL-846 was taken by T-P6-816, so this task has CCR-EL-866.

### 2027-01-02T05:20Z · obj-O6 · claimed → review (code head 5dd9d3e0a)
- Did: a `Map`, a `Set`, a `Date` and an `Effect` from code that is not verified have a located entry of `a:realm.7` at each place that asks them. Which argument a built-in only stores is read from its catalogue row. `c:callers` says exactly what a list of a caller is, and that no value contains itself. The words say "code that is not verified", since refused code of the program can hand over such an object too. 11 source commits, 2 with derived files.
- Recorded theorems: 956 PROVEN. 13 gain the entry (ClassServicePort 2, PaymentPort 5, ServicePort 4, SignatureHistory 2), none loses one; 6 declarations rest on realm.7.
- qadi, counted on b27420eeb (after it, words and the source of one list changed): each of the four packages has two entries, `isRequired` and `mayHoldNonFinite`; the refusals are unchanged, 480, 584, 582 and 568. Outside projects: tempo has 2 functions on realm.7 (`date`, `timeOfDay`), before 41, and 39 reliant, before 43; the others have none.
- Acceptance, on 5dd9d3e0a: documents, test-lists, static-steps, source-rows, guards, source-readers, test types, `drt-mutation --check-fresh --scope program` → exit 0 (it only says that the record may stay old until the next complete run, D-35). `plan-state` → exit 1, only for 51 files of the round below (93f168498), which is not on main yet; none is of this task. assumption-texts and report-size → exit 0, 86 rows. The reviewer ran seven files there, 1,242 rows, green.
- Acceptance, on 88dc81bca (the same patches on f4ced6b6d): lean-build, readers → exit 0; outcomes → exit 3, a partial run that passed; six files of front and tests → exit 0, 755 rows. **generality-census: stopped by me without a result**, because of the load; it has to run and be green in the gate of landing place 1.
- Acceptance, on 57f7b0a72 (88dc81bca without the census files): 66 near files of cli, translate and drt → exit 0, 2,654 rows; gate 0 t06, t11, t12, t15, t21, t24, t44 on Node 22.22.0 → exit 0, 0 RED. G0-2, G0-4 and G0-15 are named now.
- lower-panic-fixtures, source alone (1a460d9b7) against its base: 373 rows green on both; 371.2 s against 370.6 s of user time, so no added cost.
- Tree: e72c7575e1a46906cbe72c473733daf079373116; base 93f168498
- Baseline-only: no
- Probes: hand mutants in three rounds, 21, 13 and 14. Of the last 14, eight survived at first: three got rows, one led to code that is removed, four are equivalent. No mutant was run again after the last change of words.
- Regenerated artifacts: goldens, 11 new recordings, pr.json (53 hashes; 44,407 cases, 0 divergences), report and digest (the words, 53 hashes, the entry at 13 theorems and 6 declarations), the census (two lines of tempo). Made on f4ced6b6d; from there to 93f168498 nothing of the front end, the translator or the corpus changed.
- Flakes: none
- Evidence: .reports/tsl/verify/report.json; 5dd9d3e0a
- Deviations: none
- Open: not run: `pnpm check`, whole suites, Stryker; generality-proofs is left to the gate. T-P6-840 changes the same sentences of `c:callers`: whichever lands second joins the two.
- Next: landing place 1 takes it after the round of place 2. Then T-P6-844 (a868d9042a7000864) goes onto it. To go back: revert the 13 commits.

### 2027-01-02T08:35Z · obj-O6 · review, repaired (code head 7da00c1cc)
- **Head 5dd9d3e0a of the entry before is no longer right.** Landing place 1 found a red in its gate there: nested-tuples-written-out did not end in its time. `holdsType` remembered declarations, but not types that are written in place, so it went along every path: 2^30 for a tuple type that names the next one twice at 30 levels.
- Did: `typesHolding` (made-by-program.ts) reads each declaration once, hands the answer on to all that name it, and keeps one answer for each type; a type that holds itself has the right answer whichever is asked first. `madeByProgram` and `kindsWithin` both ask it. The three kinds of library object stand in one table (library-object.ts), after the quick check `guards` was red on a list of them outside the catalogue.
- Joined with T-P6-847 by hand in tests/fixtures/gate0/rows.mjs: the answers of both tasks stay, and G0-2, G0-4, G0-5 and G0-15 are out of `OPEN`. packages/front/src/extract.ts was read after the join.
- The repair changes no answer: the derived files were made again on T-P6-847, and each that differs from before the repair is one that T-P6-847 changes. The report has the same 956 PROVEN, 13 theorems and 6 declarations with the entry. The census is byte for byte the same.
- Acceptance, on 7da00c1cc: documents, test-lists, static-steps, source-rows, guards, source-readers, `plan-checks --above ba3b54d8d`, package types, test types, `check-gate-readers --any` → exit 0; the maker of the table of Effect moves nothing; gate 0 t06, t11, t12, t15, t20, t21, t24, t25, t28, t44 on Node 22.22.0 → exit 0.
- Acceptance, on fa811d36f (without the census commit): `record-tsir --check` → exit 0, 639 recordings.
- Acceptance, on 33e3b25a0 (the same patches on cd93952c1, without T-P6-871 and T-P6-876): outcomes → exit 3, a partial run that passed; 18 front test files that reach the change → exit 0, 1,389 rows; drt 44,407 cases → exit 0 on the second run, the first one ends red because its pins are old.
- The red row, 30 levels: without the repair (a52138891) not ended after 300 s, then stopped. With it, whole files beside the base cd93952c1, at the same time: nested-tuples-written-out 10.9 s of user time against 11.0 s, 13 rows; lower-panic-fixtures 394 s against 410 s, 372 rows.
- Tree: e2aa126ccd534f4a111a8869356e3672010978ce; base ba3b54d8db335f73aaf071f4e4a4504685c25f5d
- Probes: 19 hand mutants of the repair. One lived at first (only the first declaration that a type names was asked) and has a row now; all are killed.
- Regenerated artifacts: goldens, recordings, pr.json, report and digest, census, as in the entry before.
- Flakes: none
- Evidence: .reports/tsl/verify/report.json; 7da00c1cc
- Deviations: none
- Open: not run: the whole front suite and **generality-census; both have to run and be green in the gate of landing place 1**, before the merge. `pnpm check`, Stryker and generality-proofs are not run either.
- Next: the final yes of ab8aa09ce4c03d8c2, then landing place 1. T-P6-844 goes onto it and takes `typesHolding` for hidden-then.ts. To go back: revert the 16 commits.

### 2027-01-02T10:13Z · obj-O7-rev-421 (reviewer) · review → done (3d41081a7)
- Verdict: yes. It was given at 7da00c1cc; the same 16 patches stand on 092ec00dd. By my own `git range-diff` 15 are equal, and in the one on tests/fixtures/gate0/rows.mjs only the lines around the change differ (T-P6-862 takes G0-12 out of `OPEN`).
- The long gate of landing place 1 judged cdada240b. Against it 3d41081a7 differs, outside the plan files, only in tests/run-generators.test.ts (a row of T-P6-876).
- My two conditions, by the numbers of landing place 1. The first: generality-census RAN on cdada240b, green, 337 s. The second: every front file ran on this code. On cdada240b 429 files are green, 413 RAN and 16 were taken from a run at 6f6aaa6c3 without this task; those 16 ran by hand on 3d41081a7, 16 of 16 green, 236 rows.
- The other checks of that gate on cdada240b, all green: outcomes RAN (674 s), generality-proofs, recorded-tsir, report-claims and features RAN; translate 470 files, 377 RAN and 93 reused; cli 136 files, 123 RAN and 13 reused; drt 53 files, 9 RAN and 44 reused; lower-panic-fixtures 372 of 372, nested-tuples-written-out 13 of 13, types-holding 29 of 29. lean-build is kept from before, since nothing in lean/ changed. By hand on 3d41081a7: `gen-judge --check` → exit 0.
- **gate-readers had not run when this was written.** It is the last check of the short gate on 3d41081a7; landing place 1 merges only when that is green.
- Read by me, 7da00c1cc against ba3b54d8d: the report differs in 53 hashes, and the entry stands at 13 more theorems and 6 more declarations; 956 PROVEN before and after. Goldens and recordings differ only in hashes, `a:realm.7` and its entries; 11 recordings are new. In the census two lines of tempo differ (realm.7 41 → 2, reliant 43 → 39).
- Run by me, on earlier heads: 7 near files, 1,242 rows, on 5dd9d3e0a; 6 files, 233 rows, on 9dca6dc6f; `typesHolding` against the walk before it over 675 programs, 1,052,740 answers, 0 differ. On 7da00c1cc and on 3d41081a7 I ran no tests myself.
- Not run: `pnpm check`, Stryker. The hand mutants were not run again after the last rebase.
- Next: none. T-P6-844 and T-P6-840 go onto it.

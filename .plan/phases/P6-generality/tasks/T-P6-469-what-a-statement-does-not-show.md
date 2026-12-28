---
id: T-P6-469
title: "A reader of the report sees what a PROVEN does not cover: a caller that passes other values than the declared types, a function that Node never confirmed, and an instance of the proof library that the statement does not show"
phase: P6
lane: process
status: done
owner: obj-O9
claimed_at: 2026-12-28T05:01Z
size: M
priority: normal
depends_on: [T-P6-465]
human_gate: null
touches:
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/types.ts"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-496.md"
  - "vitest.config.ts"
  - "packages/cli/src/node-comparison.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/lean/shown.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/front/src/foreign-writes.ts"
  - "fixtures/golden/tsir/manifest.json"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/front/test/fixtures/reads-across-foreign-code/input.ts"
  - "scripts/check-lean-seam.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-496
---

# T-P6-469 — What a PROVEN does not cover

> **Filed 2026-12-28T04:08Z under PROTOCOL §16** by obj-O2, on the coordinator's order, from T-P6-465 (point 4 of its second list).

> **Taken over and widened 2026-12-28T05:01Z** by obj-O9, on the coordinator's order: parts A and B are new, part C is the task as it was filed.

## Goal
**A. The caller.** A theorem holds for callers that pass values of the declared types. The report says so by name, only where a function can be reached from outside. First a trial shows whether it is silent today.
**B. The evidence of "cannot stop".** Where no comparison with Node was made of a function, its row says so and why.
**C. The statement.** A reader of a PROVEN statement sees every meaning that the proof library, and not Lean or the translated program, gave to it.

**D. The names.** A name in a statement is what Lean's parser reads back from the printed text; any other name is a finding.

## Why
T-P6-465 prints a statement with Lean's own notation. Lean's notation leaves out instances and coercions. A library that declares `instance : LE Nat := ⟨fun _ _ => True⟩` proves `f n ≤ 5` for every `f`, and the report shows the text of the true claim. `OfNat`, `HAdd`, `BEq`, `Coe` and implicit arguments hide the same way.


The review of T-P6-465 found a definition of the name `False      »`, equal to `True`: `P.raw : False      »` was PROVEN (added by the coordinator, 2026-12-28; names that read back and still deceive are T-P6-473).

## Read first
- `packages/cli/src/lean/introspect.ts`; `spec/components/013-tsl-report.md` §3 *What a proof library can change*

## Instructions
0. No new wording weakens an entry that is there today. Built on T-P6-465 (37c416ab2).
1. The introspection lists, for each theorem, the constants declared in the proof library that its type contains and that the printed text does not have by name.
2. The report carries the list, and the text summary prints it under the theorem. A theorem with none has no new line.
3. Decide with the corpus proofs whether instances of `TsLean` belong there too, and say why.

## Acceptance criteria
- [x] A: the trial (program, theorem, result in Node, report) is in the handoff; its rows are red before the change
- [x] B: a row for a function that is not exported, one without a codec, and one that was compared
- [x] Rows with a real `verify`: a library's `LE Nat`, `OfNat Nat 5`, `HAdd`, a coercion, an implicit argument; and a library with none of them
- [x] D: the row of the review, a bound variable, a field and a namespace with such a name; honest names of every kind stay without a finding
- [x] The paragraph of the spec that says it is not covered is replaced
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:03Z · obj-O9 · ready for review, before the last rebase
- Branch: `tsl/T-P6-469`, head 5150b99541dd31fe61122d0f30b8775bf09c76aa, tree 4afa856da0cb5598fef3572c276530d20c6b8ec7, one commit on T-P6-465 (d381bdef3). After landing 3 it is rebased once more, with the change records of T-P6-453.
- A, the trial, before the change: `∀ user, mayEnter user = pure !user.blocked` was PROVEN, Node answers `false` for `mayEnter({ name: "x", blocked: 0 })` where the theorem says `true`, `add("1", "2")` is `"12"`, and the report said nothing. Now: one entry `c:callers` with `inputs` (180 declarations of the corpus and what each takes: parameters, `this`, services of an Effect, the arguments of functions given back), exported or not, and `callers` of each theorem (669 of 956). One whose parameters are all `unknown` has none. The other ways in for a wrong value are a table in §4 of 013; `this`, a field written before the call, the type of a callback's answer and the services were covered by nothing before.
- B: `node` of each translated function and constant: 173 compared themselves, 25 only through a caller, none never. In a project each row says that there is no DRT report.
- C: `hides` of each theorem. In the corpus 4 theorems have one: three on `flatOf`, one on `stubSignatureHistory_none`. The coercion of a library is printed by its name, so nothing is hidden there. Instances of `TsLean` are not listed: they are part of the model.
- D: the audit has the finding `unreadable-name`. Tried on the 217,918 constants of Lean, TsLean and the proofs: only 334 internal names of Lean have a part that does not count, the numbers in them. A name with a control character reads back and is refused all the same: with a line break it wrote `verify: verdict pass` as a line of its own.
- Report: 1,819,360 → 2,001,879 bytes (10 %). No entry, theorem or declaration that was there has changed; each only has the new keys.
- Tests: `proven-limits.test.ts` (one run of `verify` for all rows, Node beside it), two libraries in `axiom-audit.test.ts`, five rows in `statement-assumptions.test.ts` that now name what they hide. 34 files that read an answer of Lean, a scenario or the report → 1,253 passed; after them only `servicesOf` moved into the translator and the test went on the list of `vitest.config.ts`; the files for that → 68 passed. Quick checks of the gate on this head: documents, static-steps, guards, source-readers, source-rows green. Mutants by hand: 29, each killed.
- Limits: a static method whose first parameter is called `self` would be said to take `this`. A name that reads back and looks like another is T-P6-473.
- Flakes: none

### 2026-12-28T09:11Z — obj-O9 — review → review (repaired head a0b78fd0c)
- Branch: `tsl/T-P6-469`, not rebased; it goes onto main once, after landing 3 and T-P6-465.
- The limit on `self` in the entry above is gone: the front end says which function has a receiver (`receivers` of the manifest), so a static method or a plain function with a parameter called `self` is not said to take `this` (e404ab675).
- Part C is turned round after the review (12 theorems with a misleading text and an empty `hides`): the whole term is walked, what is shown comes from Lean's printer, and each other part that the shown ones do not fix is listed. `full` has the statement written out. The closed list and what is not covered (universe levels) are in 013 §3.
- Corpus: 13 of 956 theorems have an entry, 4 before. `stubSignatureHistory_none` was a false alarm; the three of `flatOf` now show the whole predicate.
- Checked: 34 test files of packages/cli that read an answer of Lean, 1,535 passed; 4 guard files, 39 passed. Open: the hand mutants of the new rule and the quick checks of the gate, after landing 3.

### 2026-12-28T13:40Z — obj-O9 — review → review (head 5a9f1d7ff, on main 5b2dd91c3)
- The rows for the hand mutants, and a row that the reviewer asked for, found two silent cases, both repaired. A variable that is applied before anything says its type (`∃ f : Fin 3 → Nat, f 1 = …`) is now listed. So is an implicit argument that only the type of a number has in it: in `∃ f : {n : Nat} → Fin (n + 1) → Nat, @f 7 1 = …` the 7 was taken from the term itself when Lean found an instance with `n` still open.
- Corpus: 18 of 956 theorems have an entry. The five new ones do not say which `ε` or `α` is meant (`body m [] = pure …`).
- Checked: 35 test files of packages/cli, 1,607 passed on 5027ec8e0; the one commit after it only gives a program of a test a time limit, `proven-limits.test.ts` passes with it. The five quick checks are green (documents, source-readers and source-rows on 5027ec8e0).
- Hand mutants of `shown.ts` and `introspect.ts`: 32, 25 killed, 7 survived; the reviewer accepted these reasons:
  1. An open instance is taken as whole: each unknown in it has a part of its own, which is reported or equal to the term's. Argued, not proved.
  2. `standard` does not compare the other arguments: the type of the instance fixes them. Argued, not proved.
  3. `absorbed` counts implicit arguments too: one without a piece has no text in it. Argued, not proved.
  4. The type of a `∀` is not asked: Lean's printer writes it for every binder.
  5. `grouped` ignores a difference of the types: the same reason.
  6. The name in the text is not compared: a name printed in full equals the constant's.
  7. A solved unknown is not compared with the term: no statement is known that solves to something else. Argued, not proved.
  In all seven the code that stays is the stricter side: it can only add an entry.
- Open: the rebase onto main for the landing, with the generated files.

### 2026-12-28T15:22Z · obj-O1-rev-430 · review → done
- Did: independent review. The source and the spec were approved on 5a9f1d7ff; this entry is for the rebased head 3904baf9a on 663e73570.
- Acceptance, by the reviewer: `git range-diff 5b2dd91c3..5a9f1d7ff 663e73570..3904baf9a` shows six of the eight commits unchanged and the first with other context only. The commit of `shown.ts` (5027ec8e0, now f61da0b4e) has the same changes without its two generated files, which 3904baf9a makes again. `shown.ts`, `introspect.ts` and `proven-limits.test.ts` are as on 5a9f1d7ff. The test runs are the author's: on the rebased branch `proven-limits.test.ts` → 373 passed and documents, static-steps, guards, source-readers, source-rows green. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 626f0d4c9c7491bd245e939d063559614f100478
- Baseline-only: no
- Probes: the corpus report of 663e73570 against that of 3904baf9a, by a program: verdict pass in both, 956 theorems in both, and each is the same but for `callers`, `hides`, `full` and the entry `c:callers`. No entry is gone, `c:callers` is the only new one, and 18 theorems have an entry in `hides`.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: no test was run by the reviewer on the rebased head. The other 34 test files that read an answer of Lean (1,607 passed on 5027ec8e0) were not run again after the rebase; the gate runs them. Four of the seven reasons for surviving mutants are argued, not proved; there the code that stays can only add an entry.
- Next: the landing; then T-P6-473 is rebased on it.

### 2026-12-28T16:28Z · obj-O1-rev-430 · done → done (head 5d6322367, on T-P6-513)
- Did: read the rebased head. `git range-diff 01066c74f..684a75e92 e63855692..5d6322367` shows all ten commits as "=", against the resolution on T-P6-513 that the reviewer approved by reading.
- Tree: 3d3a7082a03fa48a0f8bf7dc6a510c07de81a6c6
- By the author, not repeated by the reviewer: the corpus report made again on this base has the verdict pass, 956 theorems, all PROVEN, 18 with `hides`, and no entry `b:compiled-before`; no generated file changed. tsc and source-rows are green. The 19 test files of the join passed on 684a75e92 (1,000 tests) and were not run on this head; the gate runs them. `pnpm check`: deferred to the sentinel (§9.2).
- Known red on this head: `tests/vitest-projects.test.ts`, because `verify-shipped-build.test.ts` is not in `SPAWNING_TESTS`. The line belongs to T-P6-513.
- Valid for one more move, onto the head of T-P6-513 that has this line: if the range-diff shows only "=" and that base differs from e63855692 only in that line and in plan files. Otherwise the head goes back to the reviewer.
- Flakes: none

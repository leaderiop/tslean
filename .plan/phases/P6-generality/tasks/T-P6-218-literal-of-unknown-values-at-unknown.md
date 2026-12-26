---
id: T-P6-218
title: "A list or object literal that holds an `unknown` value is refused at a place typed `unknown` or `unknown[]`"
phase: P6
lane: front
status: done
owner: wf198-impl-T-P6-218
claimed_at: 2026-12-26T02:35Z
size: M
priority: normal
depends_on: [T-P6-204, T-P6-208, T-P6-263, T-P6-295]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/fixtures/literal-of-unknown-values/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/unknown-holder-records.test.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/unknown-record-entries.test.ts"
  - "packages/front/test/fixtures/unknown-holder-records/**"
  - "packages/front/test/fixtures/unknown-inspection/**"
  - "packages/front/test/fixtures/unknown-passthrough-params/**"
  - "packages/front/test/fixtures/unknown-record-entries/**"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/fixtures/array-of-nils-into-unknown/**"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/fixtures/unknown-elements-in-constants/**"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/**"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-403
---

# T-P6-218 — literal of unknown values at unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf173-impl-T-P6-204, from its probes. Loud, never a wrong value.

## Goal
A literal that holds an `unknown` value is that list or object where the place takes one.

## Why
With `x: unknown`, tested before or not:

```ts
show([x])          // show(v: unknown)             TSL-E101 "an element of an array literal (a stored `unknown` value)"
list([x, 1])       // list(p: readonly unknown[])  TSL-E101, the same; `[...ys, 1]` with `ys: unknown[]` too
show({ v: x })     // show(v: unknown)             TSL-E512 "an opaque type has no conversion"; TSL-E305 after a nil test of `x`
```

The arguments packed for a rest parameter are such a list (review of T-P6-204). With `rest(...p: readonly unknown[])`, `rest(x, 1)` and an untested `rest(xs[0], 1)` were always refused `TSL-E101`. `rest(xs[0], 1)` after a nil test of `xs[0]` was accepted, with the right value, until T-P6-204: the element was recorded at `{}`, which the check of stored `unknown` values does not see. It is refused like the others now, and this task admits it again.

`show({ v: 1 })`, a tuple `[x, 1]` at `readonly [unknown, unknown]` and `{ v: x }` at `{ readonly v: unknown }` are accepted.

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `array` case, `admittedShape`
- `packages/front/src/lower/expr.ts`: `atUnknownPlace`, `landsAtUnknown`, `landedListType` (T-P6-204), `stringKeyedLiteral`, `literalListContext`
- `packages/translate/src/convert.ts`: the conversion of a record to the carrier

## Instructions
1. Red first: each form above, nested, after a nil test and without one. The rest arguments too: an element, a name, a parameter, first and after a fixed parameter.
2. A member of a literal at an `unknown` place is itself at an `unknown` place. The checker gives it no contextual type, so the rule climbs the literal.
3. If the text of `TSL-E101` in the spec changes, reserve a CCR in the claim.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-of-unknown-values.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- An assignment of such a value to a `let` (`TSL-E101`, a stored value).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T10:36Z · wf189-impl-T-P6-218 · claimed → blocked
- Everything is done on the branch but one entry of `packages/front/test/support/lower-panic-sweep.ts`: an earlier target of the panic sweep now reads the parent at the lines `flag-dependent-types` alone reached, so its `parentOf` entry leaves the list. T-P6-208 holds the file.
- Unblocked when T-P6-208 is `done`. The owner stays and waits for it.

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T12:47Z · wf189-impl-T-P6-218 · blocked, the state of the branch
- T-P6-208 is `done`. While this task was blocked, its files were taken: T-P6-212 holds `lower-panic-sweep.ts`, T-P6-295 `literal-at-a-record.test.ts`, T-P6-263 `fixtures/literal-at-a-record/refused.ts`, and T-P6-263 and T-P6-301 fill the hub `packages/front/src/lower/expr.ts` (2/2). The amendment above blocks it on T-P13-03 as well, which is left as it is. If the orchestrator prefers to land the finished branch, it needs those three `done` and a place in the hub.
- The code and its tests are complete on `tsl/T-P6-218-literal-of-unknown-values` (94513970f, rebased past T-P6-208, T-P6-227 and T-P6-235). Left: remove `"parentOf"` from the row `flag-dependent-types` of `SWEEP` (an earlier target reads at those lines now, so they are still swept), rebase, run the gates again, hand off. No reviewer has seen it.
- On that tree: 119 files of affected tests, the two `packages/cli` files that pin what front and translate make included → 1635 passed, 1 failed, the row above. Before the rebase over T-P6-235: check-steps 71 (both), 72, 73, 88 → 0; the 17 static steps → 3 (their pass); typecheck, front hygiene, `gen-loop-examples --check` → 0.
- 564 fixture projects against `main` (before T-P6-235): no declaration that was accepted is refused; what changes is accepted now, or a list converted to the carrier item by item and no longer by a `map`.
- Mutants: 46, 44 killed. Survivors, equivalent: every list stored (`unknown-uses.ts`; what takes the list or makes the item checks the shape itself; no difference on the 564 projects or on six forms made for it), and the first member of a union for the list (a list of `unknown` beside another member has no type, `TSL-E103`).
- Added in this session: a row for the condition of a list, the `SPAWNING_TESTS` entry. Limits left: a literal assigned to an `unknown` place (T-P6-268), an operand of `??` and `||` or under an untested `as const` (T-P6-219), a spread (T-P6-285).

### 2026-12-26T16:13Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `depends_on` −= T-P13-03, += T-P6-263 and T-P6-295 (they hold two files of the last edit); back in the `depends_on` of T-P6-EXIT. The reason to wait was not to build it twice; it is built, tested and rebased, so it lands. T-P13-03 replaces it later by the general rule and keeps its rows.

### 2026-12-26T19:27Z · wf198-impl-T-P6-218 · blocked → in-progress
- Taken over from wf189-impl-T-P6-218 by assignment of the orchestrator: T-P6-263 and T-P6-295 are `done`. Hub `packages/front/src/lower/expr.ts` shared 2/2.
- `touches` += `packages/front/test/support/lower-panic-sweep.ts`, the last edit of the branch; no active task holds it.

### 2026-12-26T21:03Z · wf198-impl-T-P6-218 · in-progress → review
- Did: `"parentOf"` left the row `flag-dependent-types` of `SWEEP` (an earlier target sweeps those lines); rebased three times, last onto `main` at 13ca41e9e (T-P6-263, T-P6-326, T-P6-337 and T-P6-363 are in). The qadi census is regenerated: 98 of 986 extracted, `main` has 97 (`starOneView` of `FieldPath.ts`, `TSL-E214` before).
- Conflict resolved: `packages/front/src/lower/expr.ts`, `lowerObjectLiteral`. T-P6-263 rewrote how a literal with a spread takes the record its place demands (`literalRecordType`, `updatedRecord`), which does what this branch had added there. Its code stands; the branch's version and its `valuesOf` are gone. What is left of this task in that function is the plain object at an `unknown` place, for several literals spread into one as well. `refused.ts` of `literal-at-a-record` is T-P6-263's; a Node-vs-Lean row of `spreadOther` is added to its test. `literal-of-unknown-values.test.ts` still reads the front end: it is listed as `arriving` in `tests/translate-front-free.json`.
- Acceptance, on the final tree unless said:
  - `npx vitest run --maxWorkers=6` on 41 files (`literal-of-unknown-values`, the panic sweeps, `unknown-*` of front and translate, `convert`, `mutation-convert`, `cli/scale-bound`, `cli/pipeline`, …) → exit 0, 1198 passed. Red before: on `main` 42 functions of the fixture are refused by the front end and others by the translator.
  - On the earlier rebased trees: 56 front and cli files → 0, 1960 passed; 113 translate and guard files → 0, 752 passed; 59 files, every `*guard*` test included → 0, 1653 passed; `cli/verify` digest row → 0.
  - `translate-front-free-guard`, `recorded-tsir-fresh`, `recorded-tsir`, `vitest-projects` → 0, 77 passed.
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → 0, no file changes.
  - check-steps 71 (both), 72, 73, 88, 89-unsound-programs → 0; the 17 static steps of §9.2 → 3 (their pass); `pnpm typecheck:packages`, front hygiene, registries, links, ccr, `check-plan.mjs --touches-diff T-P6-218` → 0. 89-generality-proofs → 0 on the first rebased tree.
  - `pnpm check`: deferred to the sentinel (§9.2). baseline-only: not measured.
- Output of 603 fixture projects, `main` at 72722d424 against the branch rebased onto it (a hash of the TSIR, the Lean text, each outcome): 25 differ, none because an accepted declaration is refused. They are accepted now, or a list is converted to the carrier item by item where a `map` converted it. One refusal has another code: `h02a2` of `unsound-programs`, `TSL-E214` → `TSL-E101` (`{}` at `unknown` is a value now, the cast of it is not). Not repeated after the later rebases, which touched neither file of this task. `nil-key-at-open-union/recursive` is left out: its translation does not end on `main` either (T-P6-388).
- Mutants after the conflict: 39 run, 37 killed by the tests named in their file (`literal-of-unknown-values`, `literal-at-a-record`, `reflection-on-const-object-literals`, `constant-false-tag-cast`). 7 older ones changed code that is gone. The two survivors are those of the entry of 12:47Z, judged equivalent there: every list stored (`unknown-uses.ts`), the first member of a union for the list.
- Probe where this rule meets T-P6-263 (an empty list, a spread, a variant, a conditional and a function, each with an `unknown` member): 8 functions on 5 values, 40 guards in Lean → all Node's value.
- One failure on the way: `literal-at-a-record` in a run that built `TsLean.Lib.Json` from several test processes at once (`no such file … Json.ilean`); after `lake build TsLean` it passed alone (1-minute load 47).
- hub `packages/front/src/lower/expr.ts`: clean against `tsl/T-P6-293-external-lossy-value` (its conflicts are `fixtures/README.md`, `spec/README.md`, `spec/components/008-tsl-diagnostics.md`, append-only).
- Open: a literal assigned to an `unknown` place (T-P6-268), an operand of `??` and `||` or under an untested `as const` (T-P6-219), a spread at an `unknown` place (T-P6-285). First review: nobody has reviewed this branch before.

### 2026-12-26T21:26Z · wf198-rev-T-P6-218 · review → in-progress (changes requested)
Reviewed at ebbd55f74, rebased onto `main` at 949f0e5b9 (T-P6-365 is in). Two findings; the rest of the branch stands.
- [x] **F1, the rule stops at one reader (`packages/front/src/lower/expr.ts`, `inspectionOperand`).** A member of a literal at an `unknown` place is at one, but `inspectionOperand` still asks only the checker's contextual type, which such a member has not. So an `unknown` value narrowed to a union of kinds, or to a typed array by a predicate, is refused `TSL-E101` in the literal, and accepted at `{ v: x }` for a `Box` or at `[x]` for a list:
  - `x === null || x === undefined ? show([x])`, `… show({ v: x })`, `… box({ v: { x } })`: a nil test, which instruction 1 names;
  - `typeof x === "string" || typeof x === "number" ? show([x])`, `… show({ x })`; `typeof x === "boolean" || x === undefined ? list([x, { x }])`;
  - `isNums(x) ? show([x])`, `… show({ v: x })` with `isNums(v: unknown): v is readonly number[]`;
  - the same reads as an element (`show({ e: l[0] })`), a `const` (`const e = l[0]`) and a property (`show([b.v])`).
  The comment of the function already says that a member of a literal that lands at `unknown` is such an operand. Tried by the reviewer: `if (landsAtUnknown(ctx, node)) return true` before the `takesTheValue` test (the `any` context keeps its own) admits all of them, each with Node's value in Lean on 9 values; 31 files of `unknown-*`, `literal-*` and `element-of-narrowed-unknown` stay green (513). Not committed: it is the implementer's. Add a Node-vs-Lean row for each form, with the mutant that removes the line. Say it in the `TSL-E101` text of CCR-EL-403.
- [x] **F2, two recordings are stale since T-P6-365 merged.** `npx vitest run tests/recorded-tsir-fresh.test.ts` → 1: the two of `element-of-narrowed-unknown.test.ts` (`tsconfig.json`, `tsconfig.unchecked.json`), first at `functions.34.body.0.value.else.type.readonly`, `true` → `false`: the list is typed by its `unknown` place now. After F1: `node scripts/record-tsir.mjs --all`, explain each change, and add `packages/translate/test/recorded/**` to `touches` by a plan commit (§6.3).

Evidence:
- Acceptance and affected tests: 12 files → 0, 370 passed. `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples --check` → 0. Typecheck, front hygiene, `check-plan`, `--touches-diff`, registries, links, ccr → 0. 71-census-freshness → 0 (98/986) on the second run; the first had modules `extraction-failed`, not the same in its two replays, at a 1-minute load near 60. Tracker diff empty.
- Mutants: 22, 20 killed. The two survivors are the declared ones, and are equivalent as far as the reviewer can reach: 22 forms made for them (unions of a list and a record, a text, a number, a tuple; lists of a holder beside a nil or a number, of sets, maps, functions, generic instances) give the same outcomes with each mutant.
- Probes: 77 functions, those accepted run on 9 values of the carrier: no wrong value (some with `-0` or a fraction are a failure of the model, as the number alone is). 12, 24 and 40 levels of nesting and a list of 400 objects: 0.95 s to extract, `main` 0.77 s.
- The pre-merge gate was not run (not approved). baseline-only: not measured.

### 2026-12-26T21:48Z · wf198-impl-T-P6-218 · in-progress → review
Both findings are fixed; rebased onto `main` at 4caaf6fa4 (T-P6-296, T-P6-364 and T-P6-379 are in).
- **F1.** `inspectionOperand` asks `landsAtUnknown` first, the one rule of what lands at an `unknown` place, and keeps the checker's context for `any` alone. 19 functions are new in `input.ts`: a nil test, a union of kinds and a list of numbers, each as an item, a field and nested, in an arm, under `as const` and `satisfies`, spread, returned, declared, and read as an element, a `const` and a property. Each runs on 13 values (15 lists for those over a list) in Node and in Lean, equal. Before F1, 18 of them were refused (`TSL-E101`; `TSL-E217` for the caller of one); `nilArms`, whose arms narrow to one nil, was accepted already. The `TSL-E101` row, the two CCR-EL-403 entries and the fixture row say it.
- What stays refused, with rows in `refused.ts`: a literal below a `satisfies` of another type than its place's keeps the checker's type (`keptKinds`, `keptNumbers`): now `TSL-E512` of the translator, `TSL-E101` of the front end before; `show([x ?? 1])` (T-P6-219), an argument of a typed parameter. `[...x]` of a value narrowed to `readonly number[]` stays `TSL-E101` as `list(x)` does: it is read as a list, not as a member. `rest(...[x])` stays `TSL-E214` for any `x`: the checker types that list as a tuple.
- **F2.** `node scripts/record-tsir.mjs --all` wrote 5 recordings, not 2: T-P6-364 added three programs. A diff of the documents shows one cause in all: a list literal at an `unknown` place, or at a list of them, is typed by that place. `element-of-narrowed-unknown` (both configs: `keptReturned` `readonly`, and the lists of `OF_LIST`, `BOUND`, `KEPT`, `INNER`), `array-claimed-nils` (`unkLoop`, `unknownDeep`, `unkTest`), `binder-of-a-number-field` (`runsKind`, whose record written in place is another one then), `claimed-rest-parameter` (the lists given in `argumentCalls`, `takesL`, `plain`, `prefixed`, …). The tests that read them pass unchanged. `touches` += `packages/translate/test/recorded/**` (ae3eb0611).
- Mutants of the changed function: `if (landsAtUnknown…)` removed → `literal-of-unknown-values` (19 declarations refused, a helper among them) and `unknown-inspection` (3 tests); the function as it was before F1 → `literal-of-unknown-values`; the `any` branch false → `unknown-inspection` (3 tests). Survivor: the older `if (!takesTheValue…)` before the `any` branch. `Array.isArray(x ?? [1])` and `Array.isArray(x!)` are refused without it too; no input found that shows it, and it is left as it was.
- Runs. On the tree before the last rebase, which brought two test files and a support file of the unsound programs and plan files:
  - 64 affected files (`*unknown*` and the panic sweeps of front, `*unknown*`, `literal-*`, `claimed-*`, `convert*`, `recorded-tsir` and the readers of the five recordings in translate, `recorded-tsir-fresh`, `translate-front-free-guard`, `vitest-projects`, `cli/scale-bound`, `cli/pipeline`) → 0, 1614 passed.
  - every `*guard*` test → 0, 271 passed; the digest row of `cli/verify` → 0.
  - the 17 static steps of §9.2 → 0; steps 71 (both), 72, 73, 88, 89-unsound-programs → 0.
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples --check` → 0; `pnpm typecheck:packages`, front hygiene, `check-plan`, `--touches-diff T-P6-218`, registries, links, ccr → 0.
- After the last rebase: `literal-of-unknown-values`, `recorded-tsir-fresh`, `unsound-programs`, `false-theorems` → 0; ccr → 0.
- `pnpm check`: deferred to the sentinel (§9.2). The whole package suites are the reviewer's. baseline-only: not measured.
- hub `packages/front/src/lower/expr.ts`: clean against `tsl/T-P6-293-external-lossy-value`. Its conflicts are the two spec files (append-only) and two recordings (`array-claimed-nils`, `claimed-rest-parameter`): the one that lands second runs `node scripts/record-tsir.mjs --all`.
- Conflict of the rebase over T-P6-296: the entries of CCR-EL-424 are kept, those of this task are 1.428 (README) and 1.131 (EL-COMP-008).

### 2026-12-26T22:19Z · wf198-rev-T-P6-218 · review → done (approved, §9.2)
Second review. F1 and F2 are fixed; the F1 fix is the general rule (`landsAtUnknown` decides, the checker's context is left for `any`). Gate run on the tree rebased onto `main` at 38d7bd4b3; after it `main` moved by plan commits only.
- Scope: all paths inside `touches` on `main`, tracker diff empty. The deviations stand: `TSL-E512` in place of `TSL-E101` below a `satisfies` of another type is still a located refusal, pinned by rows; the other refused forms have other causes.
- Mutants: 20 hand-applied to `expr.ts` and `unknown-uses.ts`, 19 killed (each by `literal-of-unknown-values` or `unknown-inspection`, run twice with the same outcome). Survivor: `takesTheValue` before the `any` branch, older than this task, declared by the implementer; no input found that shows it.
- Probe: 40 new functions (generic calls, casts, computed and numeric keys, `switch`, arrows, destructuring, tuples, records, two values tested together): 19 accepted, run on 15 values each, 406 `#guard`s in Lean, all Node's value. The others are refused, located.
- `heavy.mjs --kind suite -- npx vitest run packages/front` (whole: `--parts` → 3) → 0, and `packages/translate` → 0: 11568 and 4728 tests passed in the two, none failed.
- Steps 71-tsir-determinism, 72, 73, 88, 89 (both) → 0; the 17 static steps → 3 (their pass). 71-census-freshness → 1 at a 1-minute load near 77 (one module `extraction-failed`, `Errors.ts` in the first replay, `PortDerivation.ts` in the second), → 0 alone at load 52 (98/986).
- Source guards → 0 (271); the eight cross-package files with `cli/scale-bound`, `cli/pipeline`, `recorded-tsir-fresh`, `literal-of-unknown-values` → 0 (409); the digest row of `cli/verify` → 0.
- R4: `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples --check` → 0, nothing to regenerate. Typecheck, front hygiene, `check-plan`, registries, links, ccr → 0.
- `pnpm check`: deferred to the sentinel (§9.2). baseline-only: not measured.

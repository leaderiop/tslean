---
id: T-P6-322
title: "A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239)"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-27T03:06:48+01:00
size: M
priority: normal
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/translate/test/lambda-builders.test.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/verify/report.json"
  - "packages/front/test/restricted-on-return.test.ts"
  - "packages/translate/test/restricted-on-return.test.ts"
  - "packages/translate/test/fixtures/restricted-on-return/**"
  - "vitest.config.ts"
  - "features/ts_lean_extract.feature"
  - "features/step-definitions/ExtractSteps.ts"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/src/t322.ts"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/013-tsl-report.md"
  - "spec/invariants.md"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "lean/TsLeanCorpus/**"
  - "packages/translate/src/program.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/apps__field-path-project.tsir.json"
  - "fixtures/golden/tsir/apps__json-parse.tsir.json"
  - "fixtures/golden/tsir/apps__iterative-role-names.tsir.json"
  - "fixtures/golden/tsir/apps__iterative-json-depth-guard.tsir.json"
  - "fixtures/golden/tsir/apps__group-by-head.tsir.json"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/test/fixtures/error-constructors/input.ts"
  - "packages/front/test/fixtures/throws/input.ts"
  - "packages/front/test/support/lib-members.ts"
  - "packages/front/src/call-throws.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/throws.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/src/builtins/es/globals.ts"
  - "packages/tsir/src/builtins/es/members.ts"
  - "packages/tsir/src/builtins/es/misc.ts"
  - "packages/tsir/src/builtins/es/number.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/fixtures/built-ins-that-cannot-throw/**"
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/translate/test/built-ins-that-cannot-throw.test.ts"
  - "packages/translate/test/fixtures/built-ins-that-cannot-throw/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-431                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-322 — A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
What each built-in can throw is a fact of its catalogue row, taken from the standard.

## Why
`throw new Error(m)` and `out.push(x)` in one function is ordinary "validate and collect" code. `throws.ts:113, 128` takes every call for a throw of unknown type.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 4.7
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/throws.ts`
- `packages/tsir/src/builtins/catalogue.ts`
- `packages/tsir/src/builtins/flow-facts.ts`

## Instructions
1. Add to each row: throws nothing, throws a `RangeError` or `TypeError` under a stated condition, or runs a callback (then the callback's throws). The value comes from the ECMAScript text; a row with no entry stays "anything".
2. Use it in E240 and E239, also for `try … finally` with no `catch`.
3. Check the table: for each row that claims a throw, run the case in Node; for each that claims none, run the DRT's inputs.

## Acceptance criteria
- [x] the programs of report section 2.3 extract and equal Node
- [x] `(1).toFixed(101)` inside a `try` gives the `RangeError`
- [x] B15 and B16 of appendix D equal Node
- [x] `npx vitest run packages/front/test/built-ins-that-cannot-throw.test.ts packages/translate/test/built-ins-that-cannot-throw.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T09:53Z · obj-O9 · claimed → claimed
- Did: takes the task over from wf200-impl-T-P6-322, which a usage limit stopped and which does not come back. Branch `tsl/T-P6-322-built-ins-that-cannot-throw` at dffd43da1 is kept, with its worktree.
- Next: rebase onto `main` (T-P6-361, T-P6-360, T-P6-372 moved the modules), finish the evidence, review.

### 2026-12-27T11:07Z · obj-O9 · claimed → blocked
- Why: the Lean text of four corpus modules and the TSIR of five change, so the outside pin `.reports/tsl/drt/pr.json` (check-step 80-drt-pr) and the mutation report `.reports/tsl/drt/mutation.json` (check-step 86, D-22) are stale. T-P6-277 is active, holds both and has them regenerated on its branch (PROTOCOL §6.3 c, D-22 M2).
- Unblocking condition: T-P6-277 `done`. Then rebase and run the generators. The code is finished and can be reviewed now: the handoff entry is on the branch.

### 2026-12-27T11:10Z · obj-O9 · blocked, code ready to be reviewed
- Did: the rule is a fact of each catalogue row, `ThrowRule` (`catalogue.ts`): *nothing*, *a named error unless a condition of the call holds*, or *anything* (a member with no entry). `builtinCallThrows` (`packages/tsir/src/builtins/throws.ts`) is its only reader, asked by the thrown types and the catch policy (E240, E239), the effect summary and the throw-path rule (E307). A `try` with only a `finally` is no catch. Several errors that only library code throws are one unknown value. By this owner: rebase over T-P6-360/361/372 (no old copy came back: the diff has no file of `lower/`; no new import cycle), the digest, tests for the conditions four mutants survived, one redundant guard removed, the translator test reads recordings.
- Acceptance, programs of section 2.3, B15, B16: `npx vitest run packages/front/test/built-ins-that-cannot-throw.test.ts packages/translate/test/built-ins-that-cannot-throw.test.ts` → exit 0 (31 tests). With `packages/*/src` of `main`: exit 1, 24 of 31 fail. The functions of the translator fixture run in Node and as `#guard` in the real Lean compiler; the calls without a model are opaque in Lean, so for them the test shows the thrown type, Node's behaviour and that the module elaborates, not a value.
- Acceptance, `(1).toFixed(101)` in a `try`: same command, `fixedTooLong throws es/RangeError` → passed.
- Acceptance, instruction 3: `npx vitest run packages/tsir/test/built-ins-that-cannot-throw.test.ts` → exit 0, 89 tests. Every row that claims something runs in Node on the DRT's inputs, and every error a row names is thrown there at least once.
- Acceptance, nothing accepted wrongly: `false-theorems.test.ts`, `unsound-programs.test.ts` → passed; check-step 89-unsound-programs → 0.
- Tests: 256 affected files → 12363 passed, 2 failed (`translate-front-free-guard`, `vitest-projects` rule (d)); both fixed, and passed since. Last run on 27 files (guards, purity, open false results, spread calls, recordings, scale-bound, pipeline, the three test files of the task) → 571 passed, 1 time-out, see Flakes. `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0.
- Check-steps → 0: 10 to 13, 53, 70, 71 (both), 72 to 79, 80-lake-oracle, 81 to 85, 88, 89 (both), 90. **Red: 80-drt-pr** (only stale pins of five modules: 27604 cases, no divergence reported) **and 86-drt-mutation-fresh** (corpus digest c43c67e6e099731d → aa9de30b26da5b81). Neither is an effect of a wrong rule; both wait for T-P6-277.
- Cheap gates → 0: `typecheck:packages`, front hygiene, `check-plan`, `--touches-diff`, the three spec checks, `check-lean-axioms` for `TsLeanCorpus` and `TsLeanProofs`, `record-tsir --check` (406 recordings), `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check`.
- Tree: 025995a1325fbb411fd6d0f24d896d8a5daa7995; base 7d7f57469
- Baseline-only: no (80-drt-pr and 86 above)
- Probes: 61 hand mutants of `throws.ts` (both), `effects.ts`, `params.ts`, `catalogue.ts`: 56 killed at first. Of the 5 survivors 4 got a test and are killed now (option of a primitive, a literal that is no number, a call that writes nothing, a package model without `throws`), and 1 was a redundant guard, removed. The killing test of each is in the return of the agent. 41 adversarial programs (frozen locals and aliases, spread arguments, optional digits, callbacks, nested `finally`): none accepted that Node contradicts.
- Outputs: `compare-outputs: 111 of 618 programs changed (outcome 104, TSIR 111, Lean 97); 2 new, 0 gone; 1 with an error thrown on both sides`. No body changed. Functions: 752 throw nothing where they threw *unknown*; 8 name `TypeError`, 5 `RangeError`, 1 `SyntaxError` in its place; 63 effect summaries say what the thrown type already said (`JSON.parse`); 6 refusals keep their function refused under the code of their next cause (4 E217, 2 E305). In Lean a function that throws nothing takes `{ε : Type}`.
- Regenerated artifacts: goldens of 5 modules, 4 corpus modules with 3 oracles, digest (its claims part is equal to that of `main`), recordings. The proofs of 4 modules hold at every error type, with the same number of theorems.
- Changed tests: guards of functions that throw nothing now name `(ε := Empty)`; two fixtures use `toLocaleString("en")` where `join` and `Math.random` were the example of an unknown throw; the lib test's rule "a writer always throws" is replaced by the condition on frozen operands, checked in Node.
- Flakes: `tests/vitest-projects.test.ts` "(b)+(c)" timed out at 30 s at load 75 to 90, passed alone (9 of 9).
- Evidence: `.tmp/` of the worktree (mut.log, big.log, last.log, cmp3.log, red2.log)
- Deviations: (1) 80-drt-pr and 86 red, see above. (2) A full mutation run was started and stopped at 178 of 600 when T-P6-277 was found to hold the report. (3) Two of my `touches` amendments named files T-P6-277 holds; they are taken back, and the branch has `verify/report.json` as on `main`.
- Open: `Object.assign` beside a `throw` is still refused (O8, Found on the way). `effects.ts` imports `lower/receiver-mutation.ts` and `ownership/params.ts` imports `effects.ts`: T-P6-371 can move `receiver-mutation.ts` below `lower`.
- Next: when T-P6-277 is `done`: rebase (conflicts are recordings, digest, spec histories; no source), `record-tsir.mjs --all`, goldens, corpus, digest; add `verify/report.json`, `drt/pr.json`, `drt/mutation.json` to `touches`; `ts-lean drt --profile pr`; one full `drt-mutation.mjs`; steps 80-drt-pr and 86; then `review`.

### 2026-12-27T11:19Z · obj-O9-rev-322 · review of the code (step 1 of 2): changes requested, status stays blocked
Tree: 3e14b8922, base 7d7f57469. Nothing merged and no gate run. The table and its single reader are right in design; two conditions let a "throws nothing" through that Node contradicts. Each program below is refused on the base (`TSL-E239`; `TSL-E217` for the two that only call a helper that is refused) and accepted here.
- [x] **F1, a literal type is taken for the value.** `literalOf` (`throws.ts`) reads `type.value` of any expression, also where a type predicate, an assertion function or a cast claims the type. With `const dyn = (): number => 200` and `const isTwo = (_n: number): _n is 2 => true`:
  `const d = dyn(); if (isTwo(d)) { try { (1.5).toFixed(d); return 1 } catch { return 2 } }` gives 2 in Node. Lean proves `(f (ε := Empty)).run ≠ some (.ok 2)` with no `sorry` (axioms `propext`, `Quot.sound`). Proved the same way: `asserts _n is 2`, `dyn() as 2`, `_s is "NFC"` with `normalize`. Accepted as throwing nothing where Node throws, without a theorem written: `as 2` handed to a parameter `d: 2`, kept in a field `digits: 2` or given by a function of result `2`, and `_n is 65` with `fromCodePoint(-1)`. A cast has a recorded assumption; a predicate and an assertion function have none. The fix reads the value and not the claim: the literal, or an immutable local whose initialiser is one. `const d = 2; n.toFixed(d)` must stay accepted.
- [x] **F2, the greatest length of a text.** `"a".padEnd(1073741824)`, `"a".padStart(n)` with any `n`, and `"ab".repeat(1073741824)` throw `RangeError: Invalid string length` in Node, every time. The same theorem is proved for `padEnd` and `repeat`. The spec says such limits are in no row, but no program carries that as an assumption: the realm assumptions name the stack ("no `RangeError` stack overflow") and not the length. Either a realm assumption says that no text passes the greatest length, which also covers `+` and `concat`, or the three rows name a `RangeError` unless the length is a small literal. I would take the assumption.
- Minor: `throwRule` gives every member of `Math` "nothing", also one the table does not know. `Math.sumPrecise` (ES2026) throws a `TypeError` and a `RangeError`; the installed TypeScript does not declare it yet. Name the members, as for every other owner.
- Attacked and right: digits, radix, precision and code points negative, fractional, `NaN`, infinite, optional and out of range; `reduce` and `reduceRight` on an empty list, with `undefined` as initial value; `with` out of range; patterns that are no regular expression; bad locales; `Array.from` of an array-like; frozen, sealed and non-extensible lists, also through an alias, a call, a field, a lambda and in a loop (all `TSL-E313`); a list of records with a `toString` that throws, a `ReadonlySet` that is an object, `Symbol`-like and `BigInt` forms (refused by the front end); callbacks, comparators and mappers that throw, named and literal.
- `try`/`finally`: throw in the `finally`, both blocks throwing, three levels, a `catch` inside and outside, `await` in each block → Node's value or error. `return`, `break` and `continue` in a `finally` are refused (`TSL-E504`).
- Sample: from the recordings, 411 functions throw nothing and call a built-in without a model, over 69 members. One function of each member, chosen by hash, 67 bodies read: none can throw where it says nothing. `chainFind` and `bangPlain` have a false `!`, which is T-P6-308 and no effect of this rule.
- Mutants: `node scripts/hand-mutants.mjs` → 19 mutants, 19 killed, 0 survived, 0 errors.
- `packages/{tsir,front}/test/built-ins-that-cannot-throw.test.ts` → 118 passed (the run without a mutant). Not run in this step: the translator test, the suites, compare-outputs, the check-steps.
- Note: the stand-in externals of `unsound-programs` never throw, so that suite cannot judge a row that names an error, and shows F1 and F2 only when a `catch` gives another value.
- Next: F1 and F2 with a red row each, then T-P6-277, the regeneration, and step 2 of the review.

### 2026-12-27T11:40Z · obj-O9 · plan amendment (PROTOCOL §6.3), after the review
- `touches` += the ninth realm assumption (`realm.ts`, its tests, the goldens, three spec files) and the suite of unsound programs, whose externals can now throw.
- Shared: `ownership/realm.ts` with T-P6-382 (here only the list `REALM_ASSUMPTIONS` and its comments), `spec/invariants.md` with T-P6-371 (here INV-EL-015), `unsound-programs/**` with T-P6-262 and T-P6-302 (here `answer`, `choices`, `report` and one new file), the goldens and the two migration tests with T-P6-277, which merges first.

### 2026-12-27T12:08Z · obj-O9 · blocked, F1, F2 and the minor point are done, ready for the second look
- **F1.** `known` (`packages/tsir/src/builtins/throws.ts`) replaces `literalOf` and `isAbsent`: a condition on the value of an argument is read from a literal, its negation, `undefined`, or a `const` (local or of a module) initialised with one. `ThrowContext.initialiser` (`programThrowContext`, `front/src/effects.ts`) finds the initialiser, one declaration at a time. A type is never read for a value, `undefined` included. A cast is looked through (`2 as const` is 2, `dyn() as 2` is nothing known): the value under it counts, the claim does not. Conditions on the kind of an argument (primitive, list, pattern) still read the type: a predicate or a cast to another kind is refused or tested in the emitted Lean (`failModel`), tried on `string`, `undefined`, a list of texts, and `string | record`.
- **F2.** Ninth realm assumption `a:realm.9`, module-wide like the fifth, so it is in every report: "no text, list, `Map`, `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no `RangeError` such as `Invalid string length`; a text has at most 536870888 UTF-16 code units in Node)". `padStart`, `padEnd` and `repeat` name the `RangeError` where the arguments alone pass the limit (condition `textFits`). The limit is `GREATEST_TEXT_LENGTH` (V8 `String::kMaxLength`); a test holds it to `buffer.constants.MAX_STRING_LENGTH` and runs the lengths around it in Node.
- **Lists**: covered by the assumption, no row. `new Array(n)` and `xs.length = n` are refused, `Array(n)` too, `Array.from({ length: n })` can throw anything, `fill` does not lengthen, and `push`, `unshift`, `splice`, `concat` say nothing without the length of the list. `Map` and `Set` stop at 16777216 entries in Node, which is why the text names them.
- **Math**: 8 constants and 36 functions by name; any other member can throw anything.
- **The suite of unsound programs** has externals that can throw (`Raise` in `support/unsound-programs.ts`): one more answer, given only where the external has a type of thrown values. A function that says it throws nothing is generic in that type, so no answer throws there. New file `src/t322.ts`: 11 programs that throw, 2 controls. With `packages/{tsir,front}/src` of the review: 10 of them are a "false statement"; now none. `t322absence` was right before too (the model tests `undefined`).
- Red first: front test 14 of 43 failed on the reviewed source (ten programs of F1, three of F2, and `digitsByConst`, whose first text was refused for another reason and was rewritten); now 44 pass.
- **Audit, places that read a value off a literal type to conclude that something cannot fail or happen.** 75 programs in the suite's form, each with a false literal (tags, keys, booleans, loops, `switch`, `Math[k]`, tuples, JSON, sets, depth, fractions).
  - False, a line under O1 each, not repaired here (their files are of T-P6-262, T-P6-279 and T-P2-124): `writtenNumber` (`tsir/src/builtins/external-operands.ts`), `Math.sin((200 / 7) as 0.5) === Math.sin(0.5)` is proved; `countedDepth` (`front/src/lower/claimed-results.ts`), the depth of `flat`; `computedKey` (`front/src/lower/module-init.ts`), `LIST[k](7)` with `k` claimed `"at"` hides a `push` while the module loads.
  - Safe, the value is computed and compared with the type: `literalKeyOf`, `valueOfSymbol` (`constant-value.ts`), `caseLabel` (`stmt.ts`), `givenLength` (`flow-facts.ts`), the RegExp forms (`forms.ts`), the index of a tuple (`index-read.ts`, `narrowing.ts`, `flows.ts`, `exact.ts`).
  - Safe, the emitted Lean tests the claim: `literalUnionMembers` (`union-key.ts`, `math-call.ts`, `member-symbols.ts`), tags: `writtenTag` (`object-type.ts`), `tagOfRecord` and `tagsOf` (`exact.ts`), `variantsForRecord` (`wider-record.ts`), `tagAt` (`external-operands.ts`), `discriminantOf` (`map-type.ts`). Judged by the programs, all Node's value or outside the model. `embedsError` (`adapters/effect.ts`) was read, not run.
  - Safe, only the kind is read (number, text, boolean): `eq.ts`, `visited-set.ts`, `receiver-mutation.ts`, `type-facts.ts`, `mono.ts`, `forms.ts`, `schema.ts`, `flows.ts`.
- Mutants: `node scripts/hand-mutants.mjs` → 42, 38 killed; of the 4 survivors 3 got a test and are killed now, 1 is the null check the type of `let` asks for (an immutable `let` without a value does not exist).
- Outputs against the reviewed commit, with the new assumption masked: `compare-outputs` → 2 of 619 programs changed, the two fixtures edited here. No other program is lost or changed. With the assumption: each module has one entry more and nothing else (52 goldens, 387 recordings compared entry by entry, the digest), and the corpus Lean is byte-identical.
- Tests: 133 files of front, tsir and tests/ → 9392 passed, 7 failed on pinned lists (classification, catalogue golden, realm ids); corrected, 971 passed in those files. 36 files of translate, cli, drt, smt, features, tests → 889 passed, 5 failed: one scenario that lists the assumptions, corrected (11 passed), and **4 of `packages/cli/test/schema-domain-report.test.ts`, which stay red until the pin `drt/pr.json` is made again**: every module has another hash now.
- Check-steps → 0: 10 to 13, 53, 70, 71-census, 72, 73, 74, 79, 83, 84, 85, 88, 90; typecheck, the three spec checks, `--touches-diff`, `record-tsir --check`. Not run again: the Lean steps (no Lean text changed). Red as before: 80-drt-pr (now each module is stale) and 86.
- Spec: 007 §10 and 008 (the rule on values and kinds), 013 rev 1.30, EL-BEH-004 rev 1.4, invariants rev 1.26, all under CCR-EL-431.
- Tree: b9243b59d960280cff9635b0c0cdfee5c72d0589 before this entry; base 02c8bda4f
- Flakes: none. Deviations: none beyond the two red steps and the four tests above.
- Next: as in the entry of 11:10Z. The whole DRT pin has to be made again, not five modules.

### 2026-12-27T15:20Z · obj-O9-rev-322 · second look at the code: approved; waits for the rebase over T-P6-277, the reports and the gate (blocked)
- **F1.** 42 programs about the value of an argument, Node beside Lean (constants of another module, casts of casts, enums, defaults, a shadowed name, a written `let`, `for…of`, `as const`, fields, patterns): none is said not to throw where Node throws. Both choices hold: a `const` of a module has one value, and a cast is looked through to the value under it.
- **F2.** The limit is exact (536870888 fits, 536870889 throws, `"abcd".repeat(268435456)` throws), the assumption covers the rest. `Math` by name: right.
- **Kinds.** 49 programs that claim a false kind (predicate, assertion, cast, `filter`, `find`, `every`, a field, a list, a tuple, `JSON.parse`): each is refused, or the emitted Lean ends in a model failure, or Node does what Lean says. `h08`, `String.raw` with a `void`, is rejected by Lean; T-P6-262 refuses the read of it, so try it again after that merge.
- **The externals that can throw** have one limit. Inside a `try` that carries an updated local (`let r = 0; try { (1.5).toFixed(200); r += 1 } catch { r += 10 }`) the external is elaborated at the thrown type `TslValue × JsNum`, not at `TslValue`. So (1) `Raise` answers nothing there, and the suite calls this right program a "false statement": no row of the suite has the form, or it would be red; (2) in Lean the external may throw with any value of `r`, so nothing can be proved of `r` after the catch. Both err on the loud side: a proof is lost, none is false. Writing `(ε := TslValue)` at the call of an external would repair both; the emission is older than this task.
- Mutants: 9 of mine, 9 killed. Tests: 5 files, 170 passed (unsound-programs, false-theorems and the three of this task).
- Not judged: recordings, goldens, the DRT pin, compare-outputs.

### 2026-12-27T16:20Z · obj-O9 · blocked, on T-P6-262 (c50f58257), ready for the gate
- One commit of the approved code (f06df7257) on tsl/O1-262-on-302, then the reports, then one repair of tests. Spec revisions renumbered: README 1.442, EL-COMP-007 1.53, 008 1.134, 013 1.32.
- Repairs of tests, no line under any `src/`: `built-ins-that-cannot-throw.test.ts` of tsir imports no `node:buffer` (a type error; `"a".repeat(limit)` and one more say the same). `readInFinally` (T-P6-299) was refused because `push` "may throw"; it is accepted now, moved to the accepted fixture, and runs in Lean against Node as `finallyRead`.
- Reports: `ts-lean drt --profile pr` → 142 functions, 27604 cases, PASS; then `ts-lean verify --gate` → 407 declarations, 956 theorems, verdict pass. The claims of the digest gain `a:realm.9` and nothing else.
- Outputs: `compare-outputs --base c50f58257` → 635 of 638 programs changed (outcome 110, TSIR 635, Lean 103); 2 new, 0 gone. The new assumption is in the TSIR of each program. The counts of outcome and Lean were 104 and 97 on the old base. The lines were not read one by one again.
- Generated files, on d879e7868: `gen-corpus-lean --check` 158 identical, `gen-tsir-goldens --check` 53 identical. On 8f8411558: `record-tsir --check` 424 recordings agree, typecheck 0.
- Tests, on d879e7868: 112 files of tsir (whole, with spread-calls, form-migration and rest-migration), front, translate, cli, drt and tests/ → 5232 passed, 6 failed. Two are `readInFinally`, repaired (both restricted-on-return files: 19 passed). Two are check-step 86 and `drt-mutation-fresh`, which wait for the mutation run. One is `vitest-projects` (d) (T-P6-352), one is `receiver-mutation` "a tag is a field of the records…"; both are repaired by O5 + T-P6-352, says the reviewer of the train; not run here.
- Found: `name-capture` over the fixture `claimed-module-function` was red from T-P6-262; repaired there (c50f58257).
- Mutation run, not made: `--scope program` would repeat 598 of the 600 mutants against fcc25970b (596 by their program, 2 by the mutation). For 469 of them the only difference is the line `a:realm.9` in the golden, which no check of DRT reads.
- Not run on this base: the suites of front and translate as a whole, the check-steps. They are part of the gate.

### 2026-12-27T21:00Z · obj-O9-rev-322 · on T-P6-262: approved, review → done
- The changed lines under `packages/*/src`, `lean`, `scripts` and `packages/translate/test/support` are the ones approved at f06df7257 (800 lines compared as sets).
- Recordings and goldens against T-P6-262, by a script: with the ninth realm assumption left out, the main differences in each are the `throws` of functions and the content hash.
- `readInFinally` of T-P6-299 is accepted, since `push` throws nothing: right, the `finally` block only reads the builder.
- F1 and F2 are ticked: the second look of 15:20Z found both settled. `h08`, `String.raw` with a `void`, is refused now that T-P6-262 is below (its row is there).
- `lambda-builders.test.ts` names the error type in its guards: a lambda that only pushes throws nothing, so the type is open.
- The DRT mutation report (obj-O9) is a run of the 156 mutants whose program changed: 416 killed, 0 survived, no status changed. `olderThanShared` names 596 results and the inputs that changed for all: Lean's `Void`, `Oracle`, `Shapes`, the sources of `packages/drt`, the catalogue of built-ins, two scripts. A complete run follows after the merge. 93 of the repeated mutants, all of field-path-project and iterative-json-depth-guard, are not compared: the DRT says nothing of these two modules, as before.
- **Gate of the train** (T-P6-344, T-P6-299, T-P6-302, T-P6-262, T-P6-322 in one branch, `node scripts/gate.mjs`) on 83e52ed82: 29 checks green, tree 91362bf10. Suites: front 12421, translate 5022, tsir 2394, cli 1095, drt 759, smt 365 passed. Not run here: the full `pnpm check`, which the sentinel makes after the merge.

### 2026-12-28T23:11Z · obj-O7 · the functions that throw nothing now, read again after the landing
- From the comparison of the landings (T-P6-562), ac82768d7 against the landing before it: 646 functions lose the unknown thrown type (688 when a function counts once for each program that holds it).
- Evidence from both sides, by a search in the reports and test texts, no new run: 6 have cases in `drt/pr.json`; 23 are in `unsound-programs`; 279 are named in a test that compares Lean with Node by `#guard`, 152 of these call an opaque external, so there the test may compare less than the value. For 338 there is no such test, or it does not name them (218 with an opaque external).
- These 338 were read in full, and all of the 640 without DRT cases were searched for what can throw in Node (`freeze` and `seal`, `toFixed`, `repeat`, `padStart`, radix, `reduce` without a start, `replaceAll`, lengths, `bigint`, `JSON`, casts). None can throw with the arguments given, but for what an assumption states: `find(…)!` (`a:nonNull`), recursion without a bound, accessors and Proxies (the realm). A function that is handed in may throw; its error type is the open one of the caller.

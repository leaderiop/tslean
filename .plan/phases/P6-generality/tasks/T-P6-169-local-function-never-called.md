---
id: T-P6-169
title: "A local function that is never called, or that only throws, leaves a type open in Lean"
phase: P6
lane: translate
status: done
owner: wf157-impl-T-P6-169
claimed_at: 2026-12-25T02:18Z
size: S
priority: normal
depends_on: [T-P6-163]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/uncalled-local-function.test.ts"
  - "packages/translate/test/fixtures/uncalled-local-function/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-169 — a local function that no call fixes

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf155-impl-T-P6-163`.

## Goal
A local function that is never called, or whose body only throws, is emitted so that Lean accepts it.

## Why
Extracted and emitted with no refusal, rejected by Lean ("failed to synthesize instance of type class"). Loud, never a wrong value. The error type of the function's `JsResult`, and a parameter its value drops, are fixed only by a call:

```ts
export function dropped(v: number): number { const f: (n: number) => number = () => 1; return v }
export function unk(v: number): number { const f = (): unknown => undefined; return v }
```

A function that only throws names no result type either, and here a call does not always fix it ("don't know how to synthesize implicit argument `α`"):

```ts
export function thrower(v: number): number { const f = (): void => { throw new Error("x") }; if (v > 1) f(); return v }
export function thrown(v: number): number { const f = (n: number): number[] => { throw new Error("x") }; return v > 1 ? v : f(v).length }
```

T-P6-163 ascribes the declared type where the result holds only nils; here no nil is involved. `lambdaThrow` (row 18 of `packages/translate/test/backward-mode.test.ts` and `mutation-stmt-backward-emit.test.ts`) is such a function that its call fixes, and its text is pinned.

## Read first
- `holdsOnlyNils` and the `let` case of `emitStmt` in `packages/translate/src/stmt.ts` (T-P6-163)

## Instructions
1. Record the failures red through the real compiler.
2. Ascribe the declared type to a function local that nothing calls, and to one that only throws and whose calls do not fix its result. Any other local keeps its text.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A result that holds only nils (T-P6-163).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T02:55Z · wf157-impl-T-P6-169 · in-progress → review
- Did: the `let` case of `emitStmt` (`packages/translate/src/stmt.ts`) also ascribes the declared type to a local function whose type no use fixes (`leavesFunctionOpen`). Two rules: a function that only throws (`onlyThrows`) unless every use of its result is one known to fix it (`usesFixResult`), and any other function value generic in its error type (`opensErrorType`) unless a call or a typed place takes it (`usesFixErrorType`). Copies (`const g = f`) are followed. New test, fixture (89 functions), provenance row, `SPAWNING_TESTS` entry.
- Red first: with the `stmt.ts` of main, Lean rejects each of the 49 functions that now carry a type, and none of the 40 `fixed…` controls, whose text is unchanged.
- Acceptance:
  - `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 4 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0.
- Affected tests: `npx vitest run --maxWorkers=4` over the `stmt`, `expr`, `emit`, `backward`, local, nil, lambda, loop, `try`, callback, option, `model-run`, function, effect, record and oracle tests of `packages/translate/test`, `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts`, `packages/tsir/test/walk-guard.test.ts` → exit 0, 52 files, 870 passed. Afterwards one fixture function was replaced (`throwsAndBoth`); the task's test, `nil-container-local.test.ts` and `vitest-projects.test.ts` ran again → exit 0, 15 passed.
- Tree: 399bb2bf8cd7fb66f07c6bd631394c1742fdc052 (commit 3135c74a9, base 685fdec93, before this entry).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 66 mutants of the new functions and the `let` case, all killed by `uncalled-local-function.test.ts` (`-t 'keeps its text|post-state'`). 13 survived the first fixture; the rows added for them kill them: `fixedThrowsVoidCase`, `fixedThrowsVoidHandler`, `fixedCalledBlockMember`, `uncalledInBlockClosure`, `throwsNilsCopied`, `throwsInnerDropped`, `throwsReassignedDropped`, `throwsReturnedInTry`, `throwsReturnedInTryCopied`, `fixedThrowsStringLess`, `fixedThrowsStringGreater`, `fixedConditionalThrows`, `fixedConditionalParameter`. The mutants ran before the rebase and before `throwsMemberFirst` became `throwsAndBoth`; the two that touch that rule ("every use" → "some use", the left operand of `&&`) ran again after both, killed. The mutant list is not committed.
- Also probed: about 130 throwaway functions through the real compiler, with this `stmt.ts` and main's: none that Lean accepted on main is rejected now.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. "Any other local keeps its text" holds for the uses `usesFixResult` lists, not for every use Lean could infer from. A function that only throws and that Lean accepted without it also gets the ascription when its result goes to a built-in (`Math.abs(f(v))`), through `vs.map(f)`, into a tuple or an object, through a converting `return` (to `unknown` or a union), or out of a nested lambda; so does an uncalled lambda that calls a thrower. The meaning is the same; the choice is an ascription too many over a program Lean rejects. No corpus text changes. 2. A `let` of a `for` initialiser sees no use, so it is ascribed. 3. No package suite (§9.2, the reviewer's).
- Open: T-P6-177 filed: an array of functions that nothing calls, and a called function that drops an optional parameter, still leave a type open (loud, the same on main).
- Next: the reviewer runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T03:04Z · wf157-rev-T-P6-169 · review → in-progress
- Verdict: **changes requested**. The approach stands and nothing Lean accepted on main is rejected now, but the rule misses shapes that the Goal names. Each program below is extracted and emitted with no refusal and rejected by Lean, on this branch and on main.
- [ ] 1. A conditional with a nil branch is not recognised (`leavesFunctionOpen` asks every branch to be a function; the nil literal is none). It names no function type, so it should be left out of `values`, while at least one function remains. Nothing calls `f`, or it only throws:
  - `const f = v > 1 ? (n: number): number => n : undefined; return f === undefined` (also with `null`, with the branches swapped, with the declared type `F | undefined`, and with a module function `v > 1 ? inc : undefined`)
  - `const f = v > 1 ? (n: number): number[] => { throw new Error("x") } : undefined; if (f !== undefined) f(v); return v`, and the same uncalled
- [ ] 2. A function under a type assertion (`assumeCast`) is not recognised, neither by `onlyThrows` nor by `opensErrorType` (`holdsOnlyNils` looks through it): `const f = ((n: number): number => n) as F; return v`, and `const f = ((n: number): number => { throw new Error("x") }) as F; f(v); return v`.
- [ ] 3. `usesFixResult` counts a boolean part of a string concatenation as a use that fixes the result. `stringPart` emits it as the test of an `if`, which does not: `const f = (n: number): boolean => { throw new Error("x") }; return "b" + f(v)`, and the same in a template literal. Parts of type `num`, `str` and `bigint` do fix it.
- [ ] 4. `usesFixResult` counts the assignment of any lambda that does not only throw as naming the result; one whose value holds only nils does not: `let f = (n: number): number | undefined => { throw new Error("x") }; if (v > 1) f = (n: number): number | undefined => undefined; f(v); return v`, and the same with `(number | undefined)[]` and `[undefined]`.
- [ ] 5. Surviving mutants (`-t "keeps its text|post-state"`). Add a row for each, or remove the code, or say why the mutant is equivalent:
  - `"bigint"` out of `primitive`: rows `const r = -f(v)` and `return "a" + f(v)` with `f: (n: number) => bigint` (Lean accepts both without a type)
  - `e.k === "spreadUpdate"` out of `usesFixErrorType`: row `return { ...o, run: f }`
  - `e.k === "extCall"` out of `usesFixErrorType`
  - `!isNilType(src) &&` out of `landsAsIs`
  - `if (e.r.k === "lit")` out of the `eq` case (the left operand always counted): row `f(v) === v`, or count it, since Lean accepts it without a type
- [ ] 6. Not in this task unless the fix covers them; otherwise add them to T-P6-177 or file them:
  - a called function that returns a function no use fixes: `const f = (a: number) => (b: number): number => a + b; f(v); return v`, and `const f = (a: number) => (b: number): number[] => { throw new Error("x") }; const g = f(v); return v > 1 ? v : g(v).length`
  - `const [f] = [(n: number): number => n]; return v`
  - a function called both inside a `try` that carries locals and after it ("Type mismatch"): `let r = 0; const f = (n: number): number => n; try { r = 1; r = f(pos(v)) } catch { return r } return f(r)`
- Acceptance re-run: `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 4 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Cheap gates: `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node scripts/check-front-hygiene.mjs`, `pnpm typecheck:packages`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 each. Trackers: untouched on the branch.
- Probes: 150 throwaway functions of my own through the real compiler with this `stmt.ts` and with that of main (those the front-end or the translator refuses are not counted as accepted): no regression, the failures are findings 1 to 4 and 6, and one (`vs.map(() => f)`) whose external the scratch harness did not declare, the same with both. 20 mutants, 15 killed, the 5 survivors are finding 5.
- Deviations: 1 (an ascription too many on uses the rule does not list) and 2 (`for` initialiser): accepted, the meaning and the corpus are unchanged. 3 (package suite): the reviewer runs it when approving.
- Not run: the package suite, the pre-merge gate and the rebase (§9 step 5, only when approving).
- Next: fix 1 to 5, decide 6, hand off again.

### 2026-12-25T03:18Z · wf157-impl-T-P6-169 · in-progress → review
- Did, by finding:
  - [x] 1. `leavesFunctionOpen` leaves the nil branches out. Rows `uncalledOrUndefined`, `uncalledOrNull`, `uncalledUndefinedOr`, `uncalledDeclaredOption`, `uncalledModuleOrUndefined`, `throwsOrUndefined`, `throwsOrUndefinedUncalled`.
  - [x] 2. `assertedBranchesOf` looks through type assertions, in the value of the local and where `usesFixErrorType` follows a copy or a landing. Rows `uncalledAsserted`, `uncalledAssertedModule`, `uncalledAssertedOption`, `uncalledAssertedCopy`, `throwsAsserted`; `fixedAsserted`, `fixedAssertedCopy`, `fixedAssertedArgument` keep their text. `usesFixResult` does not follow an assertion (deviation 1 of the first handoff).
  - [x] 3. A boolean part of a string fixes nothing. Rows `throwsBooleanConcatenated`, `throwsBooleanTemplate`, `throwsOptionConcatenated`; `fixedThrowsNumberConcatenated`, `fixedThrowsBigintConcatenated` keep their text.
  - [x] 4. The rule is removed instead of narrowed: an assignment to the local fixes nothing. A lambda that holds only nils is one open value; one that returns a function that only throws, or an array of functions, is another that Lean rejects (`throwsReassignedCurried`). Rows `throwsReassignedNil`, `throwsReassignedNils`. Cost: `fixedThrowsReassigned` is now `throwsReassignedNamed`, with a type Lean did not need.
  - [x] 5. `"bigint"`: rows `fixedThrowsNegatedBigint`, `fixedThrowsBigintConcatenated`. `spreadUpdate`: row `fixedSpreadField`. `extCall`: a new test in TSIR (no TypeScript I tried reaches an external that takes a function), also run through Lean. `!isNilType(src) &&`: removed; without it a nil only lands at an option of nil, which has the same text either way. `eq`: not counted, because Lean rejects `f(v) === g(v)` when both only throw (row `throwsEqualOther`); rows `throwsEqualLocal` and `throwsEqualToLocal` pin each side. `f(v) === v` on numbers is a `num` node and keeps its text.
  - [x] 6. Added to T-P6-177 on main (4a3aa89fb): the returned function, the destructured one, and the call in and after a `try`, which an ascription also fixes.
- Red first: with the `stmt.ts` of main, Lean rejects 68 of the 71 fixture functions that now carry a type, and none of the 47 `fixed…` controls. The 3 it accepts are `throwsReassignedNamed`, `throwsEqualLocal` and `throwsEqualToLocal`. With this branch it rejects none of the 118.
- Acceptance:
  - `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 5 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0.
- Affected tests: `npx vitest run --maxWorkers=4` over the 105 files of `packages/translate/test` named after stmt, expr, emit, backward, local, nil, lambda, loop, try, callback, option, model-run, function, effect, record or oracle, with `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts` and `packages/tsir/test/walk-guard.test.ts` → exit 0, 108 files, 2285 passed.
- Tree: 85c7761cd23af66f70d50e7acc1f09c8b27b3a9c (commit c59a20aee, before this entry; base 685fdec93, not rebased).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 23 mutants of the changed rules and of finding 5 (`-t "keeps its text|post-state"`, `TSL_LEAN_PROBE=skip`). 20 were killed at once. Two survivors got a row that kills them: "any type but boolean" in a concatenation (`throwsOptionConcatenated`) and the right operand of `eq` always counted (`throwsEqualToLocal`). The third, a guard for a value with no branch left, was dead code (`holdsOnlyNils` answers first) and is removed. The unchanged rules were not mutated again. The list is not committed.
- Also probed: about 90 throwaway functions through the real compiler, with this `stmt.ts` and main's: none that Lean accepted on main is rejected now.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. The three functions above, and an optional function that only throws and is tested against `undefined` before its call, get an ascription Lean did not need; the meaning is the same and no corpus text changes. 2. No package suite (§9.2, the reviewer's).
- Open: T-P6-177.
- Next: the reviewer rebases and runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T03:30Z · wf157-rev-T-P6-169 · review → in-progress
- Verdict: **changes requested**. Findings 1 to 6 of the first review are closed. But `usesFixResult` still counts three uses that do not name the result type, so these functions that only throw are rejected by Lean, on this branch and on main. The defect is in the code (`packages/translate/src/stmt.ts`), so the reviewer does not fix it (§9.2 rule 2). `f` is `(n: number): string => { throw new Error("x") }` where nothing else is said.
- [ ] 1. A string under `!` or as the test of a `while` or a `for`: emitted as `(!f_1.units.isEmpty)`, a field notation on an unknown type ("Invalid field notation"). `return !f(v) ? 1 : 2`; `const r = f(v); return !r ? 1 : 2`; `!!f(v)`; `if (v > 1 && !f(v)) return 1`; `while (f(v)) { return 1 }`; `while (!f(v))`; `for (; f(v);)`; `do { … } while (!f(v))`; and the same through `type S = string`. `num`, `bigint` and `bool` do fix the type there, and a string as the right operand of `&&` / `||` does.
- [ ] 2. `f(v) === null` with a result that is never null (`number`, `string`, `boolean`, `bigint`, `1 | 2`): `null` is a `lit`, so the `eq` case counts the use, but the comparison is emitted as `false` ("don't know how to synthesize implicit argument"). A nil literal fixes nothing, on either side.
- [ ] 3. A template of one part, `` const r = `${f(v)}` ``: emitted as the value alone, with no concatenation ("don't know how to synthesize implicit argument"). Not so for a part of another type or for `"" + f(v)`.
- [ ] 4. Surviving mutant (`-t "keeps its text|post-state"`): `endsInThrow(last.default)` out of the `switch` case of `endsInThrow`. Row (Lean accepts it without a type): `const f = (n: number): void => { switch (n) { case 1: throw new Error("x"); default: break } }; f(v); return v`.
- A trial patch closed 1 to 3: `str` out of the type test for `not` and the loop test, `!isNilType(…)` on the literal of `eq`, `parts.length > 1` for `strConcat`. All programs of 1 to 3 were accepted and the fixture's text did not change. It is not committed.
- Acceptance re-run: `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 5 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Cheap gates: `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node scripts/check-front-hygiene.mjs`, `pnpm typecheck:packages`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 each. Trackers: untouched on the branch.
- Probes: two generated modules through the real compiler, with this `stmt.ts` and that of the merge base: a function that only throws, at 16 and 24 result types, in 41 and 62 uses, and 21 function values in 17 places where nothing calls them (about 2300 functions, those `tsc` or the front-end refuses left out). 551 and 249 that main emits badly are accepted now.
- Accepted on main, rejected now: `-f(v)` where the result is no number, and `f(v) === undefined` / `=== null` where it is a function or a `Date`. Not a finding here: the same use of a parameter is rejected on main too, and Lean accepted these only because it gave the result a wrong type. Filed as T-P6-183 (b3b020dbc), with `f === undefined` for a function `f`.
- 30 mutants, 29 killed; the survivor is finding 4.
- Deviations: 1 (three ascriptions Lean did not need) and 3 (the `extCall` row in TSIR): accepted. 2: the suite is the reviewer's when approving.
- Not run: the package suite, the pre-merge gate and the rebase (§9 step 5, only when approving).
- Next: fix 1 to 3, add the row of 4, hand off again. `fixtures/README.md` will conflict on the rebase; keep both rows.

### 2026-12-25T03:42Z · wf157-impl-T-P6-169 · in-progress → review
- Did, by finding (`usesFixResult`, `packages/translate/src/stmt.ts`):
  - [x] 1. The operand of `!` and the test of a `while` or a `for` count `num`, `bigint` and `bool` only. Rows `throwsNotString`, `throwsNotStringLocal`, `throwsNotNotString`, `throwsAndNotString`, `throwsNotAliasedString`, `throwsWhileString`, `throwsWhileNotString`, `throwsForString`, `throwsDoWhileNotString`; `fixedThrowsNotNumber`, `fixedThrowsNotBigint`, `fixedThrowsWhileNumber` keep their text.
  - [x] 2. A nil literal does not count, on either side of `eq`. Rows `throwsNumberIsNull`, `throwsStringIsNull`, `throwsBooleanIsNull` (the nil on the left), `throwsLiteralIsNull`, `throwsBigintIsUndefined`, `throwsNotUndefined`.
  - [x] 3. The parts of a string count only when there is more than one. Row `throwsTemplateAlone`; `fixedThrowsStringParts` keeps its text.
  - [x] 4. Row `fixedThrowsVoidDefault`.
- Red first: with the `stmt.ts` of 60f74ccb8, `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 1: 14 of the 16 new `throws…` rows carry no type, and the Lean probe fails. The other two (`throwsBigintIsUndefined`, `throwsNotUndefined`) already carried one: `undefined` is no `lit`. The fixture has 139 functions, 52 of them `fixed…`.
- Acceptance:
  - `npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 5 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - mutants: below
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-169`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table 12-fixture-types 13-idiom-freeze 60-typecheck-packages 70-front-hygiene 82-lean-seam 83-builtin-ids 84-translate-imports 85-extract-callers 74-corpus-lean` → exit 0.
- Affected tests: `npx vitest run --maxWorkers=4` over the same 105 files of `packages/translate/test` as in the last handoff, with `tests/vitest-projects.test.ts`, `tests/check-plan.test.ts` and `packages/tsir/test/walk-guard.test.ts` → exit 0, 108 files, 2285 passed.
- Tree: 7397a80bb7c40eee3abe1b9113aea72f1e4273b1 (commit 560e496ac, before this entry; base 685fdec93, not rebased).
- Baseline-only: yes for the runs above (no failure at all); no full check was run.
- Probes: 18 mutants of the changed lines and of finding 4 (`-t "keeps its text|post-state"`, `TSL_LEAN_PROBE=skip`), 17 killed: `str` counted under `!`, in the loop test, in both; either of the two not counted at all; `num`, `bigint` or both not counted; a nil counted on the right, on the left, on both; any operand that is no nil counted; no literal counted; the parts counted at any length, only above two, never; `endsInThrow(last.default)` dropped. The survivor reads the type under `!` without `unaliased`: equivalent on front-end output, which never writes an `alias` declaration (`throwsNotAliasedString` arrives as `str`). The list is not committed.
- Also probed, so that no neighbouring use is left: a function that only throws, at 15 result types in about 60 uses (conditions, loops, comparisons, strings, logic, `switch`, `typeof`), 557 functions after `tsc` and the refusals, through the real compiler. Lean rejects 6, all a function result compared with `null` or `undefined`, which is T-P6-183. The code of 60f74ccb8 has 52 rejected, those 6 included. The probe is not committed.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: no package suite (§9.2, the reviewer's).
- Open: T-P6-177, T-P6-183.
- Next: the reviewer rebases (`fixtures/README.md`: keep both rows) and runs `packages/translate` once (§9.2 rule 3).

### 2026-12-25T04:00Z · wf157-rev-T-P6-169 · review → done
- Verdict: **approved**, merged under §9.2. Findings 1 to 4 of the last review are closed.
- Acceptance re-run: `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/uncalled-local-function.test.ts` → exit 0, 5 passed; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
- Mutations: 18 of the reviewer's own (`-t "keeps its text|post-state"`, `TSL_LEAN_PROBE=skip`), 18 killed: the two tests of a string, the `do … while` test, the nil literal and the literal in `eq`, the length and the boolean part of a string, both sides of `logic`, the three parts of the `switch` in `endsInThrow`, the three conditions of `usesFixResult`, the carried `try`, the nil branches, the option of a function.
- Probes: 271 throwaway functions through the real compiler (a function that only throws, 9 result types in 33 uses, those refused left out; not committed). Lean rejects 4, all one shape: a use inside an operand compared with a nil, `!f(v) === undefined`, `"a" + f(v) === null`, which is emitted without the operand. The text is the same with the `stmt.ts` of the merge base, and the failure is loud. Added to T-P6-177 (d787b3296), not sent back.
- Rebase onto d787b3296: conflict in `fixtures/README.md` only (append-only, both rows kept). R4: no regenerated artifact listed or changed.
- Pre-merge gate on the rebased tree (9332b3ac3):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 261 files, 3974 passed (record 09f5a2adb644c100)
  - the 8 files the wave names and `tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 21 files, 555 passed
  - `node scripts/run-check.mjs --step 10-plan-lint … 85-extract-callers` → exit 3 (its pass); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0
  - `node scripts/check-plan.mjs`, `--touches-diff T-P6-169`, `node scripts/check-front-hygiene.mjs`, `pnpm typecheck:packages`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each
- Baseline-only: yes (no failure at all). Full check: deferred to the sentinel (§9.2).
- Deviations: accepted. Flakes: none.
- Open: T-P6-177, T-P6-183.
- Main moved (T-TRK-58, T-P6-171) before the merge: rebased onto 672d79a0e (`fixtures/README.md` again, both rows kept) and re-ran what those commits can affect: the vitest files they changed, the guards, this task's test and the nil, lambda, local, stmt, emit, model-run and builder tests of `packages/translate` → exit 0, 61 files, 1624 passed; the cheap gates, the `--check` generators → exit 0 each; the static steps → exit 3 (their pass).

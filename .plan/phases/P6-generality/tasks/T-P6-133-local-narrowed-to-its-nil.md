---
id: T-P6-133
title: "A local narrowed to its nil (`if (y !== null) …; return y`) is read at its declared type and emits ill-typed Lean"
phase: P6
lane: translate
status: done
owner: wf147-impl-T-P6-133
claimed_at: 2026-12-24T22:14Z
size: S
priority: normal
depends_on: [T-P6-132]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-nil/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-133 — a value narrowed to `null` or `undefined`

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-rev-T-P6-131`, which met it in a review probe. No external is needed to reproduce it, and it fails for a value with one nil as well as with both.

## Goal
A read of a `T | null`, `T | undefined` or `T | null | undefined` local at a place where the checker narrows it to `null` or `undefined` emits Lean that compiles, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`y` has type `Option JsNum` but is expected to have type `Unit`", or `Nilable JsNum`):

```ts
export function oneNull(y: number | null): null { if (y !== null) throw new Error("x"); return y }
export function retUndef(y: number | null | undefined): undefined { if (y !== undefined) throw new Error("x"); return y }
export function argNull(x: (number | null)[], y: number | null): boolean { if (y !== null) return false; return x.includes(y) }
```

The TSIR reads the variable with `type: null` (or `undef`), and the emitter writes the variable itself, whose Lean type is the declared option. The failure is loud, never a wrong value. A read whose expected type is an option compiles (`return y` at `number | null` emits `none`).

## Read first
- `conversion` in `packages/translate/src/convert.ts`, and the emission of a `var` read in `packages/translate/src/expr.ts`; T-P6-56, T-P6-131, T-P6-132

## Instructions
1. Record the failures red through the real compiler: a return, an external argument and a program-call argument, for one nil and for both.
2. Emit `()` for the narrowed read where a `Unit` is expected, with a model failure if the value is not that nil, as the unwraps of a narrowed payload do.
3. An external takes the nil from the narrowed type (`Unit /- null -/` or `Unit`, T-P6-131): keep it.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0: Node-vs-Lean rows for the three probes
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- An assertion that removes both nils (T-P6-132).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T22:40Z · wf147-impl-T-P6-133 · in-progress → review
- Did: `packages/translate/src/expr.ts`:
  - `narrowedNil` (called from `narrowedPayload`): the value of a read at type `null` or `undefined` is `()`, after a `match` of the held option that fails in the model on a present value or on the other nil. It covers a local, a constant, a field, a field behind `?.`, a tuple member and an array element, because all of them failed the same way.
  - `heldNilLands` (called from `emitExpr`): when the read lands at the very option its place holds (`return y` at `number | null`), the held value is passed as it is, with no check.
  - `a ?? b` with a nil-typed `a`, an option `b` and an option result takes the existing `optionNullish` form.
  - New `narrowed-to-nil.test.ts` and fixture (50 functions, each but the four helpers with Node-vs-Lean rows); `SPAWNING_TESTS` and `fixtures/README.md` rows.
- Red first: `expr.ts` of `main` on the fixture, real compiler: 29 functions rejected ("`y` has type `Option JsNum` but is expected to have type `Unit`" and its `Nilable` form), the three probes among them, for one nil and for both.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-133` (7 paths), `gen-loop-examples.mjs --check`, steps `74-corpus-lean`, `53-loop-examples`, `84-translate-imports` (`run-check.mjs --step`) → each exit 0.
- Affected tests: 80 files of `packages/translate/test` chosen by name (nil, null, undef, narrow, option, convert, lower, emit, union, typeof, model-run, constant, cast, unknown, logic, tuple and similar) plus `translate-form-guard`, `number-guard-erasure`, `vitest-projects` → exit 0, 1807 passed in 83 files, on the final code.
- Tree: code commit `ea05920b1`, tree `ac508cadbdadeb915c923c8cdb7f2a79a4629481`; base `c0db45a0c`
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` against `tsl/T-P6-145-tag-of-a-claimed-variant`, exit 0). Not rebased since the claim.
- Baseline-only: no full check ran (§9.2)
- Probes: 19 mutants on the final code, 19 killed, all by `narrowed-to-nil.test.ts` (R the rows test, C the control, T the text test):
  - `narrowedNil` never called → R C T; for `null` only → R T; for `undefined` only → R C T
  - the carrier branch off → R; the nil-place branch off → R T; the nil place keeps its read → R
  - no type ascription → R; a `Nilable` matched as an `Option` → R T; the other nil's constructor → R T; either nil accepted → R T; the failure replaced by a value → R
  - `heldNilLands` always false → R T; for any read type → T; for `null` only → T; for `undefined` only → R T; its option test off → R; any conversion accepted → R
  - the `??` condition without the nil left → R; a read that is only tested matched too → T
  - An earlier version had three equivalent mutants (guards that no input could tell apart); those guards were removed.
  - A throwaway module of 89 functions: 46 rejected by Lean before, 1 after (see Open).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this file and the test
- Deviations:
  1. **The claim broke the §14 load guard.** The status line at the claim said 0.9 % idle; the claim script printed it and did not test it, so the claim commit `c0db45a0c` was made below the required 25 %. The claim was kept; work started only after the guard read 44.3 %.
  2. `touches`: the claim lists `packages/translate/src/expr.ts` in place of `convert.ts` (instruction 4): the read is emitted there, and `convert.ts` is unchanged. Hub shared 2/2 with T-P6-145.
  3. Instruction 2 asks for the check where a `Unit` is expected. It is also made where the nil lands at a different option (`T | null | undefined` returned at `T | undefined`): with a false type predicate that read returned `none` for a present value.
- Open:
  - `ys.filter((y) => y === null)` still gives a `List (Option _)` where a `null[]` is expected. Loud, and it is the goal of T-P6-134 (a `filter` that narrows its elements); nothing filed.
  - Refused before and after: `y ?? 5` and `y || d` with `y` narrowed to its nil, and a narrowed `o["a"]` of a plain object.
  - The reference run of module constants (`model-run.ts`) does not model the new failure; there a false narrowing still fails loudly in Lean's `rfl`.
- Next: run the `packages/translate` suite once, then merge (§9.2).

### 2026-12-24T22:44Z · wf147-rev-T-P6-133 · review → in-progress (changes requested)
Reviewed `12935a593` against base `c0db45a0c`, not rebased. A code defect goes back (§9.2 rule 2), so the `packages/translate` suite and the pre-merge gate were not run.

Findings:
- [ ] **F1 (code, blocking): an `a ?? b` whose own type is a nil emits Lean that Lean rejects, and nine probe functions that compiled on `main` no longer do.** With `a` narrowed to its nil and `b` also a nil, `a` is now the `Unit` of `narrowedNil`, but `emitExprInner`'s `logic` case still consumes it as an `Option`: `match y_nil_1 with | some present => …` when `b` has bindings, `TsLean.Logic.nullish y_nil_1 (fun () => ())` when it has none. Lean: "`some present_5` has type `Option ?m.40` but is expected to have type `Unit`", and a missing instance. It is loud, never a wrong value.
  - Regressions (accepted by Lean with Node's value on `main`'s `expr.ts`, rejected on the branch):
    - `y: number | null` after `if (y !== null) return 0`: `return y ?? y`, `return y ?? y ?? null`, `return y ?? y ?? d`, `return y ?? y ?? (a > 0 ? a : null)` and the same with a fallible call in the arm, `return d ?? (y ?? y)`, each at `number | null`;
    - two locals `y` and `z` narrowed to their nils: `return y ?? z ?? d` and `return y ?? z` at `number | null`;
    - `y: N` after `if (y !== undefined) return 1`: `return y ?? y` at `N`.
  - Rejected before and after, and inside the Goal (a narrowed read that must compile or be refused): `return y ?? null` at `null`, `return y ?? undefined` at `undefined`, `return y ?? y` at `null` and at `undefined`, `return y ?? z` at `null`.
  - A fix that works: in the `nullish` branch, when `expr.l.type` and `expr.type` are both nils, the value is `b`: the bindings of `a` (its check stays), then those of `b`, then `b`'s term. Tried as a throwaway edit and removed: 13 functions of the forms above compile and agree with Node on every row. Add these forms as rows, with a mutant of the new branch.
- [ ] **F2 (gap, not blocking): a string unit narrowed to `undefined`** (`if (s[0] !== undefined) throw …; return s[0]`, `s: string`) is still rejected by Lean ("`s.get (JsNum.int 0)` has type `Option JsString`"), before and after: `storedType` knows no element type for a string. The array element is covered, so cover this one too, or file it (§6 step 5) and name it under *Open*.

Verified:
- Diff: 7 paths, inside `touches`; tracker diff empty. `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed. `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical. `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-133` → each exit 0.
- Mutants: 6 of my own choice, 6 killed by `narrowed-to-nil.test.ts` (`heldNilLands` never taken; the failure arm returning `()`; the `null` constructor for both nils; any conversion accepted as identity; the carrier branch off; the `??` condition without the nil left).
- Probes: about 90 throwaway functions, run in Node and guarded in Lean: loops, closures, `switch`, `while`, `for…of`, destructuring, default and optional parameters, records, tuples, `Map#get`, `find`, `?.` over one and both nils, false predicates on a field, a tuple member and a call argument. No wrong value; the only rejections are F1 and F2. False predicates gave a model failure.
- Deviations: 1 (claim below the load guard) is a process breach with no effect on the result, recorded; 2 and 3 accepted.
- Baseline-only: no full check ran (§9.2).
- Next: fix F1 with rows, cover or file F2, back to review.

### 2026-12-24T22:56Z · wf147-impl-T-P6-133 · in-progress → review
- Did (all in `packages/translate/src/expr.ts`, rows in `narrowed-to-nil`):
  - [x] **F1**: an `a ?? b` whose own type is a nil is `b`: the bindings of `a` (its check, its effects), then those of `b`, then `b`'s term. Every form of the finding is a fixture function: 15 with Node-vs-Lean rows, and `lieCoalesced`, `lieThenThrow` (a false predicate on `a` is a model failure, before `b` runs) and `lieLeft` (at an option result a present `a` is Node's value).
  - [x] **F2**: covered. `storedType` gives a string receiver its unit's type, so `s[0]` and `h.s?.[0]` narrowed to `undefined` are read as the array element is: `unit`, `unitOption`, `unitChained`.
  - **F3 (found here, not in the review): `conversion-point-guard.test.ts` was red since `ea05920b1`** (2 tests: `heldNilLands` made a second `conversion(` call, which rule R2 of that guard allows only in `emitExpr`). The affected-test selection of the first handoff did not contain that file. `heldNilLands` now compares the Lean type the place holds with the one the read lands at (`tyOf`), a type query that converts nothing; the guard is unchanged and green.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-133` (7 paths), `gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `74-corpus-lean`, `53-loop-examples`, `84-translate-imports` → each exit 0.
- Affected tests: 97 files (`packages/translate/test` files whose name holds nil, null, undef, narrow, option, convert, conversion, lower, emit, union, typeof, model-run, constant, cast, unknown, logic, tuple, string, index, chain, guard, truth or element, and `tests/vitest-projects.test.ts`) → exit 0, 1821 passed. 16 more files that read sources from disk (249 passed (249)) → exit 0.
- Mutants on the final code: 12, all killed by `narrowed-to-nil.test.ts` (R the rows test, C the control, T the text test):
  - the two-nil branch off → R; taken for a nil left at any result → R (`lieLeft`); `a`'s bindings dropped → R; `b`'s bindings dropped → R; `b`'s bindings first → R (`lieThenThrow`)
  - no string unit in `storedType` → R
  - `heldNilLands`: any target → R C T; its option test off → R; never → R T; `null` only → T; `undefined` only → R T; any read type → T
  - Two parts no input could tell apart were removed: a test of `a`'s type beside the result's, and an override that kept `a` at its own type.
- Probes: a throwaway module (removed) of 25 functions, 180 rows, on the final code: `||` of two nils, a call on either side, a field, an element and a unit on both sides, chains of 18 operands, a lambda, a `try`, a condition, a type alias of `string`. Every row equals Node. With `expr.ts` of the base, 9 of them are rejected by Lean; none is accepted there and rejected here.
- Code commits: `3cbe745c6`, `08aafa858`; not rebased. `git merge-tree` against `main` and against `tsl/T-P6-145-tag-of-a-claimed-variant` (hub `packages/translate/src/expr.ts`): clean.
- Baseline-only: no full check ran (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new.
- Open: refused before and after, with a diagnostic: `y || d` at an option result, `y && y`, `y && d` and `y ?? y ?? z` with a number `z`, `y` narrowed to its nil. The `filter` note of the first handoff (T-P6-134) stands.
- Next: run the `packages/translate` suite once, then merge (§9.2).

### 2026-12-24T23:02Z · wf147-rev-T-P6-133 · review → in-progress (changes requested)
Reviewed `e394dfadd` against base `c0db45a0c`, not rebased. F1, F2 and F3 of the last round are fixed. One code defect is left, so it goes back (§9.2 rule 2); the `packages/translate` suite and the pre-merge gate were not run.

Findings:
- [ ] **F4 (code, blocking): `a ?? b` with `a` read at its nil and a result `T | null | undefined` emits Lean that Lean rejects, and compiled with Node's value on the base.** The new condition (`isNilType(expr.l.type)`) sends it to `optionNullish`, which matches `some` / `none`, but at that result the operand is a `TsLean.Nilable`: `match y with | some present => some present | none => z`. Loud, never a wrong value.
  - 14 probe functions accepted with `c0db45a0c`'s `expr.ts` and rejected with the branch's (`N` = `number | null | undefined`):
    - `if (y !== undefined) return 1; return y ?? z` at `N`, `z: N`, for `y: N` and `y: number | undefined`; the same after `y !== null` for `y: N`, `y: number | null` and `y: string | null`;
    - with no narrowing at all: `(y: null, z: N): N => y ?? z`;
    - `y ?? y ?? z`, `y ?? z ?? 9` (at `number`), `h.v ?? h.w`, `xs[0] ?? z`, `const q = y ?? z`, an array item `[y ?? z]`, `r = y; r = r ?? z`.
  - Rejected before and after: the same with a fallible or conditional `b` (`y ?? (a > 0 ? positive(a) : null)` at `N`).
  - A fix that works (tried, removed): `nullishOf` gets a `both` flag, passed by `optionNullish` as `bothOption(expr.type, ctx) !== undefined`, and matches `TsLean.Nilable.val p => TsLean.Nilable.val p | _ => b` then, in both of its forms (with and without bindings of `b`). `narrowed-to-nil.test.ts` with 12 of these functions added as rows over every nil → exit 0; without the fix → exit 1. It also repairs the defect behind it, which is on `main` with no narrowed nil: `(y: number | null, z: N): N => y ?? z`, `xs[0] ?? z`, and `z ?? y ?? z`. Add the forms as rows, with a mutant of each of the two forms.
- [ ] **F5 (missing row): a false predicate on a string unit.** The mutant that gives `storedType` the read's own type for a string (`array.k === "str" ? expr.type`) drops the check of `s[0]` and survives the tests. The row `lieUnit(s: string): undefined { if (!claimsUnit(s[0])) throw …; return s[0] }` (`"ab"` a model failure, `""` Node's value) kills it (tried).

Verified:
- `npx vitest run` of `narrowed-to-nil`, `conversion-point-guard`, `tests/vitest-projects` → exit 0, 18 passed. `pnpm typecheck:packages` → exit 0; `gen-corpus-lean.mjs --check` (158 files byte-identical), `check-front-hygiene.mjs` and `check-plan.mjs --touches-diff T-P6-133` (7 paths) → each reports ok. Tracker diff empty.
- Mutants, 4 of my own: the operands' `heldNilLands` test inverted, the carrier branch off → killed; the unit's stored type → survived (F5); the two-nil branch returning `a`'s term → survived, equivalent (both terms are `()`).
- Probes: about 100 throwaway functions with rows over every nil, on the base's code and on the branch's. No wrong value for a true narrowing. Of the rejections the branch adds, all are F4.
- Baseline-only: no full check ran (§9.2)
- Next: fix F4 with rows, add F5's row, back to review.

### 2026-12-24T23:18Z · wf147-impl-T-P6-133 · in-progress → review
- Did:
  - [x] **F4** (`packages/translate/src/expr.ts`): `nullishOf` takes `both`, passed by `optionNullish` for a `T | null | undefined` result, and then matches `TsLean.Nilable.val p` and `_`, in the form with bindings of `b` and in the one without. 21 functions with Node-vs-Lean rows: the 13 forms of the finding, `xs[0] ?? z` with nothing narrowed, conditional and fallible right operands (`y ?? wide(a)` throws only when `b` is selected), and the two below.
  - Same defect, found here: a right-nested chain of 8 or more operands at that result went to `List.findSome?`, which reads an `Option`. `chainOperands` leaves it to the nested form (`joinLong`; without the condition 8 Lean errors).
  - `joinOption` (`y: N`, `d: number | null`, `y ?? d`) covers the caller in `nilableLogic`, whose operands are options.
  - [x] **F5**: `lieUnit`, `"ab"` a model failure and `""` Node's value.
  - `lieJoin`: a false predicate on `y: number | null` at the `N` result is a model failure for a present `y`, as at any option other than the one the place holds (first handoff, deviation 3).
- Red first: the new rows with `expr.ts` of `64d12f678` → exit 1.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 corpus files byte-identical
  - `npx vitest run packages/translate` → not run: the reviewer's pre-merge gate (§9.2)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-133` (7 paths), `gen-loop-examples.mjs --check`, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `74-corpus-lean`, `53-loop-examples`, `84-translate-imports` → each exit 0.
- Affected tests:
  - the 97 files of the last handoff → exit 0, 1821 passed.
  - 16 more (`expression-chain-depth`, `name-capture`, `lean-names`, `funs`, `eq-audit`, `recursive`, `oracle`, `sourcemap` and 8 source guards under `tests/`) → exit 1: 15 files passed (284 tests), `recursive.test.ts` did not load (`FACADE` read through the import cycle). Not from this branch: it fails the same way with the base's `expr.ts`, and T-P6-159 fixed it on `main`. With `main`'s `regex-term.ts` put in for one run it passes (20 tests). A rebase brings the fix.
- Mutants on the final code, killed by the rows test of `narrowed-to-nil.test.ts` unless said:
  - `both` never set → killed; always set → killed
  - the form without bindings matching `some`/`none` → killed; the form with bindings → killed (31 Lean errors, after `joinCall`, `joinCallHeld` and `joinNested` were added)
  - the flat form taken at `T | null | undefined` → killed (`joinLong`); `nilableLogic` passing `both` → killed (`joinOption`)
  - F5, a string unit's stored type as the read's own → killed (`lieUnit`)
  - `flatChain`'s fallback passing `both` → **survives**. That call runs only for a chain with an operand that writes a local; the front refused both sources tried (nine `ys.pop()`, nine calls that update an object), and `expression-chain-depth.test.ts` notes the front produces no such call yet. The argument is a constant that keeps the text emitted before.
- Tree: code commit `2860a57d6`, tree `41e068675a735d3269d121d0681c1694996dfdfa`; base `c0db45a0c`, not rebased.
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` against `main` and against `tsl/T-P6-145-tag-of-a-claimed-variant`, exit 0)
- Baseline-only: no full check ran (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new.
- Open: as in the last handoff.
- Next: rebase, run the `packages/translate` suite once, then merge (§9.2).

### 2026-12-24T23:42Z · wf147-rev-T-P6-133 · review → done
Approved. F4 and F5 are fixed. Rebased onto `main` (`3498d649e`), no conflict.
- **Found by the package suite, fixed here (tests only, §9.2 rule 2):** the first run of `packages/translate` on the rebased tree → exit 1, 3 failed, 3792 passed: three unit rows still stated the text from before this task. None is a code defect:
  - `mutation-expr-s03`: a field read at `undefined` was `return r.o`, the ill-typed read this task removes; it now states the `match` with its model failure (two assertions). `undefined ?? p` at an option was `Logic.nullish none (fun () => p)`; it is now the option match.
  - `mutation-expr-s07`: the same `??` text inside a flat chain.
  - The two new `??` texts were elaborated and `#guard`ed in Lean → exit 0, same value as before.
  - Each new row kills its mutant: the nil left not sent to `optionNullish` → s03 and s07; `narrowedNil` never called → s03.
  - Both files were outside `touches`; added first by plan commit `3498d649e` (§6 step 3; no active task held them).
- The implementer's survivor (`flatChain`'s fallback passing `both`) is not one: `mutation-expr-s07.test.ts` ("an operand that writes a local back keeps the nested emission") kills it.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/narrowed-to-nil.test.ts` → exit 0, 3 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 249 files, 3797 passed (record `a89e2d30b5ed37ea`)
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutants: 10 of my own on `expr.ts`, 10 killed by `narrowed-to-nil.test.ts`: `both` read from the left operand; `undef` alone as the nil arm; `b`'s bindings dropped, and run before the match; the opposite nil's constructor; the failure arm returning `()`; no stored type for a string unit; the flat chain kept at `T | null | undefined`; a nil left not taken; a nil result dropping `a`'s bindings.
- Probes: 70 throwaway functions (removed), 994 rows of Node against Lean, before and after the rebase: closures, `switch`, `try`, loops, lambdas, records, fallible and conditional right operands, chains of 9, union, boolean, string and record payloads, a false predicate. Every function that is emitted agrees with Node on every row. None accepted by Lean with the base's `expr.ts` is rejected now; 20 rejected before are accepted. The others are refused with a diagnostic.
- Gate: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-133`, `gen-loop-examples.mjs --check` → each exit 0; the ten static steps of §9.2 → exit 3 (its pass); steps 53, 74, 75, 79, 88, 89 → exit 0; step 71-census-freshness → exit 0 on the tree before the last rebase. The eight guard files the wave names, with this task's test → exit 0, 315 passed.
- Tracker diff empty. Regenerated artifacts (R4): none listed, corpus unchanged.
- Deviations: accepted (none new).
- Baseline-only: no full check ran (§9.2)
- Flakes: none

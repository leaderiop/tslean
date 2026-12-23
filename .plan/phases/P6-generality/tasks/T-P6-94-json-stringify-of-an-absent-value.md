---
id: T-P6-94
title: "`JSON.stringify(v)` of a value that may be `undefined` is not an external typed `string`"
phase: P6
lane: front
status: done
owner: wf135-impl-T-P6-94
claimed_at: 2026-12-23T06:14Z
size: S
priority: critical-path
depends_on: [T-P6-88]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/json-stringify-absent.test.ts"
  - "packages/front/test/fixtures/json-stringify-absent/**"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/front/test/fixtures/adapter-json/input.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-370
---

# T-P6-94 — `JSON.stringify` of an absent value

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-88`, from finding F4 of T-P6-88's review.

## Goal
No extracted program types the result of `JSON.stringify(v)` as a string where JavaScript returns `undefined`: the call is refused with a located diagnostic, or its result is typed `string | undefined`.

## Why
`JSON.stringify(undefined)` is `undefined` (ECMA-262 §25.5.2), but the ES library declares the result `string`. EL-COMP-011 §12 leaves the call the opaque external `x:es/JSON#stringify` when the argument may be `undefined`, and that external returns `TsLean.JsString`. Measured on T-P6-88's branch with `ts-lean extract` and `ts-lean translate` on a scratch project, no diagnostic:

- `export function h(v?: number): boolean { return JSON.stringify(v) === undefined }` is emitted as the external call followed by `return false`. In Node `h()` is `true`.
- `export function n(v?: number): string { return typeof JSON.stringify(v) }` is emitted as `return "string"`. In Node `n()` is `"undefined"`.
- `export function len(v?: number): number { return JSON.stringify(v).length }` is a string length. In Node `len()` throws a `TypeError`.

This is older than T-P6-88. With `noUncheckedIndexedAccess` off, T-P6-88 also makes it reachable from an index read, `JSON.stringify(xs[i])`, because the parameter is declared `any`; on `main` before it that read was `TSL-E246`.

## Read first
- `packages/front/src/lower/expr.ts` (`lowerCall`: how a `Date` call no form models is refused `TSL-E214` and never becomes an external), `packages/tsir/src/builtins/forms.ts` (`jsonStringifyRejection`), EL-COMP-011 §12

## Instructions
1. List the static types for which the call returns `undefined`: `undefined` itself, an option whose absent value is `undefined`, a union with such a member, a function or a symbol (say which code already refuses each). An array or tuple element, and a record field, that may be `undefined` are not this case: the result is a string.
2. Prefer the refusal (`TSL-E214`, naming the argument) over a new typing. A result typed `string | undefined` needs every use around the call to be typed from it, not from the checker's `string`.
3. Decide the call with a replacer or an indent by the same rule for its first argument; a replacer can also return `undefined` for the whole value, so state what becomes of it.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/json-stringify-absent.test.ts packages/front/test/adapter-json.test.ts` → exit 0: `h`, `n`, `len`, `JSON.stringify(xs[i])` with the flag off and on, one row per class of instruction 1, and a call that stays modelled (`JSON.stringify([v])`)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed census, or the census is added to `touches` (§6 step 3), regenerated, and each changed outcome explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Other library functions whose declared result omits a value they return; list any you find in the handoff.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T07:38Z · wf135-impl-T-P6-94 · in-progress → review
- Did: `packages/front/src/lower/expr.ts` refuses (`TSL-E214`, at the argument that decides it) a `JSON.stringify` call no form models whose result may be `undefined`: `refuseUnserialized` and `unserializedValue`, new functions, and one branch in `lowerCall` before the opaque external. The refusal was taken, not a new typing (instruction 2). EL-COMP-011 1.15 §12, EL-COMP-008 1.103, CCR-EL-370. New test and fixtures `json-stringify-absent`; every fixture row also runs in Node.
- Classes (instruction 1), with the code that refuses each:
  - `undefined`, a `void` result, `T | undefined`, `T | null | undefined`, an optional field or chain, a union or enum with `undefined`, an index read with the flag on or off, a generic's instance: `TSL-E214` (new).
  - A function, or `null` or a function: `TSL-E214` (was `TSL-E305`). A function as a union member: `TSL-E103`. A symbol: `TSL-E102`. `unknown`: `TSL-E101`. `any`: `TSL-E100`.
  - Not in the task's list: an instance of a class with a `toJSON` (method or getter, of this module or another). It was extracted as the external string while Node answers `undefined`: `TSL-E214` (new). A record that holds a `toJSON` function: `TSL-E305` already.
  - A value of a library type (`Date`, `RegExp`, Effect's `Option`): `TSL-E214`; `Date` and `RegExp` were `TSL-E305`.
- Replacer and indent (instruction 3): the first argument is judged by the same rule, even where the replacer would answer a string. A replacer function whose result may be one of the above is refused at the replacer; `null`, `undefined` and a key list change nothing. A replacer that returns an unchecked index read is `TSL-E246` already.
- Acceptance:
  - `npx vitest run packages/front/test/json-stringify-absent.test.ts packages/front/test/adapter-json.test.ts` → exit 0, 114 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `scripts/gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed census
  - Hand-applied mutants: see Probes
  - `npx vitest run packages/front` → exit 0, 201 files, 9412 passed. Run before the last rebases, which brought plan commits only; since then `packages/` changed by one comment re-wrap, after which the two test files above and the typecheck were re-run
  - `pnpm check` exits 0: deferred to §9 step 5
- Gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-94`, `gen-loop-examples --check`, `gen-lean-grids --check`, `check-registries`, `check-links`, `check-ccr` → exit 0. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 83-builtin-ids, 88-census-generality-fresh → exit 0. `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts packages/translate/test/adapter-json.test.ts packages/translate/test/mutation-convert-json.test.ts` → exit 0.
- Tree: 2d11af959d93fbd3ded42bb55588756d9f924232 (before this entry); base a139f4fb5
- Baseline-only: not measured (no full check run by the implementer)
- Probes: 22 hand-applied mutants on the final rule, 20 killed. Call-site branch removed → `absent*`; branch widened to every `JSON` member → `refusedParseReviver`; `undef` → `absentLiteral`; `void` → `absentVoid`; option `undefined` → `absentAlias`; option `both` → `absentBoth`; option `null` refused → `textNullableIndent`; option `null` not followed → `absentMaybeFunction`; `fn` → `absentFunction`; `opaque` → `libraryValue`, `replacerUnknown`; `lib` → `libraryOption`; `unknown` guard → `absentUnknown`; value refusal removed → `absent*`; `toJSON` test removed → `absentInstance`, inverted → `textPlain`; class gate inverted → `absentInstance`; replacer rule removed → `replacerUndefined`; optional replacer → `replacerOptional`; replacer judged as a value → `textReplacer`; replacer located at the value → `replacer*`. Two survivors, equivalent on every reachable input:
  - `types.resolve` removed in `unserializedValue`: the front end emits no alias declaration (the mapper follows aliases), so it returns its argument.
  - `instance === undefined` inverted: an argument that lowered to a class's record has a checker type. The branch only fails closed.
- Regenerated artifacts: goldens, corpus and generality census unchanged. `.reports/tsl/census/qadi.json` regenerated (`node --experimental-strip-types scripts/tsl-census.mjs`): one declaration, `PortKey.ts#canonicalKey`, is refused `TSL-E214` instead of `TSL-E101`; 95 extracted and 541 refused as before. Its replacer returns `unknown`, and `canonicalKey(undefined)` is `undefined` in Node.
- Hub: `packages/front/src/lower/expr.ts`: clean against tsl/T-P6-90-unchecked-index-names (`git merge-tree`). The append-only `spec/README.md` and `spec/components/008-tsl-diagnostics.md` conflict there (§8: keep both, renumber the second).
- Flakes: none.
- Deviations:
  1. Touches amended by four plan commits on `main`, each before the edit: `fixtures/adapter-json/input.ts` (its row `opaqueMaybeUndefined` is now `refusedMaybeUndefined`), `fixtures/panic-survivors/input.ts` and `.reports/tsl/census/qadi.json`. `fixtures/panic/input.ts` was added, then dropped, and is unchanged.
  2. `lower-panic.test.ts` requires every checker read of the lowering to be reached by its sweep and pins the queries of each target; T-P6-90 holds that file. The `toJSON` read is made for class instances only, which leaves the pinned list right, and a class added to the `panic-survivors` target makes the sweep reach it. The test file is unchanged.
  3. The doc comment of `jsonStringifyShape` (`packages/tsir/src/builtins/forms.ts`, not in touches) still says that a value that may be `undefined` stays the opaque external.
- Open:
  1. T-P6-102 filed: with a class in the sweep's `panic` target, a contained checker panic during the class's collection throws the extraction or drops the class without a refusal. Reproduced with `main`'s `lower/expr.ts` and no `JSON.stringify`. It loses output; it accepts nothing wrong.
  2. Other library functions whose declared result omits a value they return: `Date#toJSON` is declared `string` and answers `null` for an invalid date; it is already refused (`TSL-E214`). I know of no other, and did not search the library's declarations systematically.
  3. `JSON.stringify` of a `bigint` stays the external: it throws a `TypeError`, and the emitted external returns a `JsResult`, which can carry a throw.
- Next: review. A reviewer probe worth making: any other way a `toJSON` can reach a value that R-Exact accepts.

### 2026-12-23T08:34Z · wf135-rev-T-P6-94 · review → review (approved (train))
- Did: PROTOCOL §9 steps 1 to 5, pre-merge gate. The diff meets the Goal and stays in scope; `--touches-diff` → exit 0 (16 paths); tracker diff empty; the hub edit is local (two new functions, one new branch).
- Acceptance (re-run by the reviewer):
  - `npx vitest run packages/front/test/json-stringify-absent.test.ts packages/front/test/adapter-json.test.ts` → exit 0, 114 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `npx vitest run packages/front` → exit 0, 201 files, 9412 passed
  - `pnpm check` exits 0: left to the merge train (§9.1)
- Gates: `pnpm typecheck:packages`, check-front-hygiene, check-plan, check-registries, check-links, check-ccr, `gen-loop-examples --check` → exit 0. Check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 83, 88 → exit 0, one module at a time. `npx vitest run packages/tsir` → exit 0, 2130 passed. `npx vitest run packages/translate` → exit 0, 216 files, 3378 passed. The eight train-bounce guard files → exit 0, 312 passed.
- Tree: 9a6e2ff4a2f41fb84e8c829b31d7b59b9b138add (before this entry); base a139f4fb5 (rebase was a no-op)
- Baseline-only: not measured (no full check run; the train runs it)
- Probes: 14 reviewer mutants, 13 killed. Survivor: `certain` removed around `symbolName`, equivalent: `symbolName` is a plain property read of the symbol (`tsapi.ts:567`) and cannot be a contained panic. Killed: option `both`, `toJSON` name, `certain` around `typeAt` and around `properties` (by `lower-panic.test.ts`), replacer location, arguments swapped, optional replacer, `unknown` guard, `void`, `fn`, `lib`, the code, the replacer rule skipped.
  About 125 throwaway declarations at `extractProgram` looked for a `toJSON`, a function or an `undefined` that still reaches the external: an instance in a nullable, a union, an upcast, a cast, a generic or `this`; private, optional, inherited and field `toJSON`; a spread instance; a callable interface; aliased, destructured, `.call` and spread-argument calls. None is accepted. `v!`, `v as number` and a cast replacer are extracted under their recorded cast assumption, as elsewhere.
- Regenerated artifacts: goldens, corpus and generality census unchanged. `qadi.json`: one declaration's code, reproduced by check-step 71.
- Flakes: `packages/cli/test/report.test.ts` (T-CLAIM-10) and `packages/translate/test/oracle.test.ts` failed once when run together in a sweep of 100 files: two first `lake build`s of the same `.lake` (`no such file or directory` on an `.olean`), 1-minute load between 10.5 and 14. Re-run without file parallelism → exit 0, 85 passed, load 16.6. Not from this diff.
- Hub: `packages/front/src/lower/expr.ts`: clean against tsl/T-P6-90-unchecked-index-names; `spec/README.md` and `spec/components/008-tsl-diagnostics.md` conflict there (§8 append-only).
- Deviations: 1, 2, 4, 5 accepted. 3 accepted as a comment-only leftover: the doc comment of `jsonStringifyShape` (`packages/tsir/src/builtins/forms.ts:633-635`) is out of date; the next task that holds the file corrects it.
- Open: T-P6-102 (filed by the implementer) read and accepted.
- Next: the merge train.

train: ready

### 2026-12-23T10:10Z · wf135-train-1 · review → done (merge train, §9.1)
- full gate: train wf135-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; vitest 644 of 645 files, 18080 passed, 3 failed: the 3 known `evaluate-decision.differential` tests (baseline-only: yes). It skips check-step 68 and the Stryker-starting test files (§14).
- Train: T-P6-94, then T-P6-91, stacked on `main` 1271a55a7 (after train wf134-train-1: T-P6-92, T-P6-90). The gate ran on the top of the stack, dc86afbb2; `main` had not moved when it ended. Only the handoff commits follow it.
- Append-only conflict resolved by the train in 57132b3fb (`spec/README.md`, `spec/components/008-tsl-diagnostics.md`, against T-P6-90): both entries kept; CCR-EL-370 takes revision 1.375 and EL-COMP-008 revision 1.104. check-registries, check-links, check-ccr → exit 0. `packages/front/src/lower/expr.ts` merged without a conflict; the reviewed head was ee025b231.
- R4 on the top of the stack: TSIR goldens, Lean corpus and digest (`ts-lean verify --gate`, verdict pass) regenerated byte-identical; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0. Nothing to commit.

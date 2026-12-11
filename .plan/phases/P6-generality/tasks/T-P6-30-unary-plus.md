---
id: T-P6-30
title: "Unary `+` on a `string` (and on `number`) lowers to the ToNumber model shared with `Number(x)` instead of TSL-E214"
phase: P6
lane: front
status: done
owner: wf43-impl-T-P6-30
claimed_at: 2026-12-11T09:12:31Z
size: S
priority: normal
depends_on: [T-P6-18]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unary-plus.test.ts"
  - "packages/front/test/fixtures/unary-plus/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-negative-label.test.ts"
  - "packages/front/test/fixtures/switch-negative-label/**"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/fixtures/unary-plus/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-008]
evidence: []
ccr: CCR-EL-291
---

# T-P6-30 — Unary `+` on string and number

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-18](T-P6-18-es-global-functions.md) (it defines the ToNumber model of `Number(x)` on a primitive; this task reuses it, one construct, one model)
> **Filed by:** wf17-plan-H14 (H-14 plan change 11), from the panel's extraction of `@std/semver` (D-13 §5): `TSL-E214` on unary `+` (SyntaxKind 39 in the pinned checker), 9 declarations.
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`+e` where `e` is `string` lowers to the same ToNumber function as `Number(e)` (ECMA-262 §7.1.4, StringToNumber §7.1.4.1.1), and `+e` where `e` is `number` lowers to `e`; any other operand type stays refused, located, with its detail.

## Why

`@std/semver`'s `parse_range.ts` builds comparators with `major: +leftGroup.major` (lines 53-110); every such declaration is refused `TSL-E214` today. Unary `+` is the idiomatic string-to-number conversion in TypeScript.

## Read first

- `packages/front/src/lower/expr.ts` (the prefix-unary lowering and the `TSL-E214` site)
- T-P6-18 (the `Number(x)` catalogue row and its Node grid); ADR-EL-008 (checked safe integers: a ToNumber result outside the model fails `.model`, never rounds silently)

## Deliverables

- the lowering for `string` and `number` operands, tests (including a Node agreement grid over whitespace, `""`, `"0x1F"`, `"1e3"`, `"Infinity"`, `"-0"`, `"1_000"`), the narrowed spec 008 row, the regenerated generality census

## Instructions

1. Reuse T-P6-18's ToNumber function; do not add a second string-to-number model.
2. Keep `+o` on an object, a `bigint` (a `TypeError`), a union or a `boolean` refused unless the same model already covers it.

## Acceptance criteria

- [x] `+s` and `Number(s)` lower to the same function and agree with Node on the grid — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the moved declarations
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- `+"  12  "` is 12, `+""` is 0, `+"1_000"` is NaN: StringToNumber, not `parseFloat`.

## Out of scope

- Unary `-` and `~` (not measured as gaps)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/unary-plus.test.ts`, `packages/front/test/fixtures/unary-plus/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/src/**` → `packages/translate/src/expr.ts`, `packages/translate/src/facade.ts`; `packages/translate/test/**` → `packages/translate/test/unary-plus.test.ts`, `packages/translate/test/fixtures/unary-plus/**`

### 2026-12-11T10:55Z · wf43-impl-T-P6-30 · in-progress → review
- Did: `lowerPrefixUnary` (`packages/front/src/lower/expr.ts`) gains `lowerUnaryPlus`. The operand is judged by the `globalThis.Number` catalogue row's own form (`selectForm`, the one judge of `Number(e)`, T-P6-18) and lowers to the same `libCall` (`lib:es/globalThis#Number`, form `globalThis.Number`): one construct, one ToNumber model, no second string-to-number function; the translator's existing `FACADE` row emits `TsLean.JsNum.ofJsString` / `ofBool`, so `packages/translate/src/**` needed no change. `+n` on a number (or a number literal type) is the operand itself. Refused `TSL-E214` at the `+`, naming the kind: a record / array (ToPrimitive runs `valueOf`), a union of primitive members, an option (the form's reason), a bigint (TypeError). An operand whose type has no TSIR form keeps the mapper's own refusal (`+JSON.parse(s)` `TSL-E100`, `+(s as unknown)` `TSL-E101`), reported once.
- Deviations (for the reviewer):
  1. Boolean and string-enum operands are admitted too: Instruction 2 keeps a boolean refused "unless the same model already covers it", and the `globalThis.Number` form and `FACADE` row cover boolean (`JsNum.ofBool`) and string enums (`stringCarried`) already. The Goal's "any other operand type stays refused" is read with that exception.
  2. Touches amended (§6.3, no active task touches them; checked against every claimed/in-progress/review task): `+1e999` now lowers its literal first, so it is `TSL-E218` like the bare literal and no longer an "older cause": `packages/front/test/numeric-literal-range.test.ts` + its fixture (`olderPlus` became `refusedPlus` (E218) and `olderBitwiseNot` `~1e999` keeps an E214 older cause; Node fact `~1e999 === -1`). `case +1:` is now the integer label 1 (`+1 === 1`, exact): `packages/front/src/lower/stmt.ts` (the `NOT_A_LABEL` message no longer lists `+1`, says "a leading `-` or `+`"), `packages/front/test/switch-negative-label.test.ts` + fixture (`refusedPlus` became the extracted `plusLabel`, labels `[[1], [-1]]` with `case +-1:`), `packages/translate/test/loops.test.ts` (13 Node-vs-Lean rows for `plusLabel`, 192 → 205 guards, 18 → 17 refusals). Spec 008's `TSL-E235` row narrowed accordingly (in the same CCR).
  3. `vitest.config.ts`: one `SPAWNING_TESTS` entry (`packages/translate/test/unary-plus.test.ts`, it spawns Lean via lean-probe), membership only (§8; not in touches; `npx vitest run tests/vitest-projects.test.ts` green). No §7 exception (a)/(b) applies, so no implementer full check.
  4. `packages/front/test/lower-expr.test.ts`, `packages/translate/src/expr.ts`, `packages/translate/src/facade.ts` listed in touches but unchanged (not needed).
- Acceptance:
  - `+s` and `Number(s)` same function, Node grid: `npx vitest run packages/front/test/unary-plus.test.ts` → exit 0, 8 passed (same `libCall` modulo span; Node grid over 23 strings incl. whitespace, `""`, `"0x1F"`, `"1e3"`, `"Infinity"`, `"-0"`, `"1_000"`, `\u00a0`/`\u2028`; `+"1_000"` NaN). Real Lean: `npx vitest run packages/translate/test/unary-plus.test.ts` → exit 0, 2 passed (the emitted `plusString` body equals `numberString`'s; `#guard` of `plusString` against Node and against `numberString` on 20 strings, `plusFlag`, `plusNumber`, `parsePair` (the `@std/semver` `+g.major + +g.minor` shape); `"1.5"+"2"` fails `.model .nonIntegral`, never a rounded value, ADR-EL-008).
  - census: `node scripts/tsl-census.mjs --corpus generality` then `--check` → exit 0. Moved declarations (9, all `@std/semver` `semver/parse_range.ts`, were `TSL-E214` "unsupported unary operator (SyntaxKind 39)"): `handleCaretOperator`, `handleTildeOperator`, `handleLessThanOperator`, `handleLessThanOrEqualOperator`, `handleGreaterThanOperator`, `handleGreaterOrEqualOperator`, `handleEqualOperator` → `TSL-E217` (they use `_shared.ts#parsePrerelease`, refused `TSL-E213`); `handleLeftHyphenRangeGroups`, `handleRightHyphenRangeGroups` → `TSL-E214` "object literal without a mapped record type". Extraction counts and TSL-C3 unchanged (51/524, 9.73 %; std-semver 22/89). A second regeneration only rewrote the `TSL-E235` example message (the label text), committed.
  - spec: CCR-EL-291 (reserved at claim); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (287 registered, 287 cited). EL-COMP-008 1.70 (`TSL-E214` row narrowed, `TSL-E218` older-cause example now `~`, `TSL-E235` row `case +1:` admitted), spec/README 1.291.
  - `pnpm check` exits 0: deferred to §9 step 5 (reviewer / merge train).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0.
- Cheap gates (final tree 55d1bf1c + this commit): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (645 tasks valid, 1 warning: stale tracker, by design on a branch); census `--check` → 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/unary-plus.test.ts` → 9 passed.
- Pre-review gate (final tree): `npx vitest run packages/front` → exit 0, 124 files, 7789 passed; `npx vitest run packages/translate` → exit 0, 162 files, 3112 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh. No Lean file changed (76 not applicable). Load 5-10 throughout, no flakes seen.
- Implementer mutations (each applied alone to `expr.ts`, run against unary-plus, switch-negative-label, numeric-literal-range front tests; all killed):
  - M1 drop the unary `+` branch → `unary-plus` (every row) + `switch-negative-label` "extracts every function…"
  - M2 drop the mapper-refusal guard → "an operand whose type has no TSIR form keeps the type mapper's own refusal" + "any other operand is refused TSL-E214"
  - M3 drop the kind refusal → "any other operand is refused TSL-E214…" + "a bigint operand…"
  - M4 drop the bigint branch → "a bigint operand (TS2736…) is refused TSL-E214 by the lowering itself"
  - M5 drop the typeof-union branch → "any other operand is refused TSL-E214…" (plusUnion detail)
  - M6 drop the record/array branch → "any other operand is refused TSL-E214…" (plusRecord/plusArray detail)
  - M7 drop the number shortcut → `switch-negative-label` labels + `unary-plus` "`+n` on a number is the operand itself"
  - M8 drop the form refusal → "any other operand is refused TSL-E214…" (plusOptional)
  - M9 invert the number shortcut → `switch-negative-label` + `unary-plus`
  - `stmt.ts`: message text only, no guard changed.
- Diff inside touches: `git diff --stat main...HEAD` → only touches paths, plus the `SPAWNING_TESTS` membership line in `vitest.config.ts` (§8 exemption); no tracker edit on the branch.
- Open: none. TSL-C3 does not move from this task alone: the 9 declarations now stop at `parsePrerelease` (`TSL-E213`) and the object-literal mapping (`TSL-E214`).

### 2026-12-11T11:20Z · wf43-rev-T-P6-30 · review → in-progress (changes requested)
- Reviewed head 4464a463 (already on main 8d5300d3, no rebase needed). Diff read against Deliverables / Out of scope / Pitfalls / Instructions; tracker diff on the branch empty; diff inside touches plus the `SPAWNING_TESTS` membership line (§8). Deviations judged: 1 (boolean / string enum admitted) accepted: Instruction 2's "unless the same model already covers it" holds, the `globalThis.Number` form and `FACADE` row already cover both; 2 (touches amended) accepted: no claimed / in-progress / review task touches those paths (only T-P2-115, T-P2-92 active, disjoint); `+1 === 1` makes `case +1:` an exact label; 3 accepted (membership only); 4 noted.
- Acceptance re-run (reviewer): `npx vitest run packages/front/test/unary-plus.test.ts packages/translate/test/unary-plus.test.ts packages/front/test/switch-negative-label.test.ts packages/front/test/numeric-literal-range.test.ts tests/vitest-projects.test.ts` → 5 files, 39 passed; `node scripts/tsl-census.mjs --corpus generality --check` → 0 (TSL-C3 51/524 unchanged; the 9 `parse_range.ts` moves match the report diff: E214 "unsupported unary operator" 9 → gone, E217 21 → 28, E214 object literal 2 → 4); `check-registries && check-links && check-ccr` → 0 (287 registered, 287 cited).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (stale-tracker warning, by design on a branch).
- Throwaway probes at the interface (scratch fixture, deleted): numeric / mixed enum → mapper `TSL-E114`; `+null`, `+undefined`, `+f` (function), `+t` (tuple), `+m` (Map), `+s` with `s: string | null` → `TSL-E214`; `` `a${string}` `` → `TSL-E110`; symbol → `TSL-E102`; `1 | 2` → the operand; `"1" | "2"` → Number libCall on the literal-union enum; `+true`, `+(+s)`, `-+s`, `+(n)`, alias of string → as expected. All sound.
- Reviewer mutations (independent; run against front unary-plus, switch-negative-label, numeric-literal-range and translate unary-plus):
  - R1 refusal code `TSL-E214` → `TSL-E212` → killed (unary-plus "any other operand…", "a bigint operand…")
  - R2 `+s` on a string returns the operand (no ToNumber) → killed (5 tests, front and translate)
  - R3 libCall model `Number` → `String` → killed (3 tests)
  - R4 drop `if (isDiagnostic(operand)) return operand` in `lowerPrefixUnary` → **SURVIVED**
  - R5 (test) front fixture `plusString` → `parseFloat(s)` → killed (Node grid + libCall rows)
  - R6 (test) translate fixture `majorPlusMinor` → `+g.major + +g.major` → killed (real-Lean grid test)
- Findings (fix, then re-request review):
  - [ ] **F1 — the operand-refusal guard has no test (R4 survives, and it is observable).** Without `if (isDiagnostic(operand)) return operand` in the `PlusToken` branch of `lowerPrefixUnary` (`packages/front/src/lower/expr.ts`), every `+e` whose operand is itself refused crashes the lowering: `+~n`, `+/a/.source`, `+(delete o.a)` become `TSL-E241` "The lowering failed on this declaration: … Cannot read properties of undefined (reading 'code')" at the declaration, instead of the operand's own refusal (`TSL-E214` "bitwise not" at 1:48, `TSL-E208` at 2:38, `TSL-E214` SyntaxKind 221 at 3:54, as on the branch). Add a fixture row (e.g. `export const plusBitNot = (n: number): number => +~n` and one with a different code, e.g. a regex literal operand) to `packages/front/test/fixtures/unary-plus/input.ts` and assert in `unary-plus.test.ts` that each is refused with the operand's own code, located at the operand, reported once, and not `TSL-E241`. Re-run the R4 mutation and record its killing test (§7 implementer mutations).
  - [ ] Re-run the pre-review gate for `packages/front` after the fixture change (and `71-census-freshness` / `88` are unaffected, but state it).
- Not run: the pre-merge gate (§9 step 5), since the outcome is changes requested.

### 2026-12-11T11:06Z · wf43-impl-T-P6-30 · in-progress → review
- Did (F1): two fixture rows in `packages/front/test/fixtures/unary-plus/input.ts` whose operand is refused by its own lowering: `plusBitNot = (n) => +~n` (line 32) and `plusRegexSource = () => +/a/.source` (line 33). New test in `packages/front/test/unary-plus.test.ts`, "an operand refused by its own lowering keeps that refusal, located at the operand, reported once (never TSL-E241)": outcomes `TSL-E214` / `TSL-E208`; diagnostics from line 30 on are exactly `[TSL-E214, 32, 51, width 2, "…: bitwise not"]` and `[TSL-E208, 33, 47, width 3, "…: regular expression literal"]` (at the operand, not at the `+`); no `TSL-E241` anywhere in the program. The two existing refusal tests now filter their lines (≤ 23, 27–28) so the new rows do not leak into their counts. `expr.ts` unchanged.
- Mutation R4 (drop `if (isDiagnostic(operand)) return operand` in the `PlusToken` branch of `lowerPrefixUnary`), run against front unary-plus, switch-negative-label, numeric-literal-range → killed by `unary-plus` "an operand refused by its own lowering keeps that refusal… (never TSL-E241)" (1 failed / 30 passed); source restored, `git diff` on `expr.ts` empty.
- [x] F1 fixed. [x] pre-review gate re-run.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 124 files, 7790 passed (was 7789, +1). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `… --step 88-census-generality-fresh` → exit 0 (unaffected: the fixture is not in a census corpus). Translate untouched by this fix (no re-run). `npx vitest run tests/check-fixture-types.test.ts` → 6 passed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (645 tasks valid, 1 warning: stale tracker, by design on a branch); `node scripts/tsl-census.mjs --corpus generality --check` → 0.
- `pnpm check` exits 0: deferred to §9 step 5. Load 6–8 throughout, no flakes.

### 2026-12-11T11:20Z · wf43-rev-T-P6-30 · review (approved (train))
- Re-review of head fb67f40c (F1 fix). Branch already on main 8d5300d3 (merge-base = main tip, no rebase needed). Diff of the fix: only `packages/front/test/fixtures/unary-plus/input.ts` (+2 rows) and `packages/front/test/unary-plus.test.ts` (+1 test, two line filters), inside touches; `expr.ts` unchanged; tracker diff on the branch empty.
- F1 verified: the new test asserts outcomes `TSL-E214` / `TSL-E208`, exactly one diagnostic each at the operand (32:51 width 2, 33:47 width 3), and no `TSL-E241`. The narrowed line filters of the two older refusal tests keep their original rows.
- Acceptance re-run: `npx vitest run packages/front/test/unary-plus.test.ts packages/translate/test/unary-plus.test.ts packages/front/test/switch-negative-label.test.ts packages/front/test/numeric-literal-range.test.ts tests/vitest-projects.test.ts tests/check-fixture-types.test.ts` → 6 files, 46 passed; census `--check` → 0; `check-registries && check-links && check-ccr` → 0 (287 registered, 287 cited).
- Reviewer mutations (finding-specific, independent):
  - R4 drop `if (isDiagnostic(operand)) return operand` in the `PlusToken` branch → killed ("an operand refused by its own lowering keeps that refusal…", 1 failed / 8 passed)
  - R7 that guard re-refuses at the `+` (`return refuseExpr(ctx, "TSL-E214", node, "unary plus")`) → killed (same test: located at the operand, reported once)
  - source restored, `git status` clean.
- Reviewer duty R4: the only listed regenerated artifact is `.reports/tsl/census/generality/**`; `node scripts/tsl-census.mjs --corpus generality --check` → 0 on the final tree (main unmoved, nothing to regenerate).
- Pre-merge gate (final tree fb67f40c + this entry): `npx vitest run packages/front` → 0, 124 files, 7790 passed; `npx vitest run packages/translate` → 0, 162 files, 3112 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (645 valid, stale-tracker warning by design on a branch). Load 3-13, no flakes.
- `pnpm check` exits 0: left to the merge train (§9.1), which ticks it. baseline-only: n/a (no full run by the reviewer).
- Verdict: approved (train)
train: ready

### 2026-12-11T11:45Z · wf43-train-9 · review → done
- full gate: train wf43-train-9, `pnpm check` exit 0 ("run-check: all steps passed") on the stack top 3ab83bd0 (main 8d5300d3 + T-P6-30, no rebase needed, main unmoved during the gate); vitest 456/457 files, 15330/15333 tests, the 3 failures are the baseline KNOWN-FAILURE evaluate-decision.differential tests (baseline-only). Load 6-10 during the run.
- R4: the only listed regenerated artifact is `.reports/tsl/census/generality/**`; `node scripts/tsl-census.mjs --corpus generality --check` → 0 on the stack top (check-step 88 green in the full gate), nothing regenerated.
- Ticks the "`pnpm check` exits 0" acceptance line. Status done.

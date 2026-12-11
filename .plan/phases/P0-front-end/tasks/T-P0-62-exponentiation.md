---
id: T-P0-62
title: "Model `a ** b`: a TSIR operation and a checked `JsNum.pow` (refused TSL-E214 since T-P0-52)"
phase: P0
lane: front
status: review
owner: wf43-impl-T-P0-62
claimed_at: 2026-12-11T02:33:03Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/expr-codec-forms.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "lean/TsLean/JsNum*.lean"
  - "lean/TsLean/Tests/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/006-*.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Spec.lean"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/fixtures/exponentiation/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/input.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/smt/test/exponentiation.test.ts"
  - "scripts/grids/num.mjs"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-288
---

# T-P0-62 — Exponentiation

> **Status:** `todo` · **Size:** M · **Lane:** front (+ lean, smt) · **Found by:** T-P0-52 (omp-front-58, 2026-09-30).

## Goal

`a ** b` lowered to the TSIR op `floorDiv` until T-P0-52 (`2 ** 3` was `Math.floor(2 / 3)` = 0 in the Lean model and the SMT encoding, 8 in Node — silent); T-P0-52 refuses it (`TSL-E214`). Give it a meaning: a TSIR op (`pow`, a new `NumOp` literal: a new spelling under EL-COMP-005 §8), a checked `TsLean.JsNum.pow` (ECMA-262 Number::exponentiate: `NaN ** 0 = 1`, `1 ** ±Infinity = NaN`, integer results only while safe, a fraction or unsafe result is a model failure), the SMT encoding (or an explicit unsupported), and Node-vs-Lean grid rows.

## Acceptance criteria

- [x] a Node-derived grid for `**` over the special values and small integers, green in `lake build TsLean.Tests`
- [x] the translator emits `**`, with Node-vs-Lean rows; the SMT encoder encodes or reports it unsupported
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · note
- T-P0-60 (filed independently for the same `floorDiv` miscompilation) is dropped as absorbed by T-P0-52's refusal. Its instruction 1 names a cheaper route this task may take first: lower `a ** b` to the `lib:es/Math#pow` libCall (same argument order; the facade row is exact for safe integer bases and non-negative exponents and fails `unsupported` otherwise, T-P2-20), which needs no new `NumOp` and no version step; the SMT encoder then reports it unsupported until it encodes `Math.pow`.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/tsir/test/**` → `packages/tsir/test/schema.test.ts`, `packages/tsir/test/version.test.ts`, `packages/tsir/test/expr-codec-forms.test.ts`

### 2026-12-11T04:50Z · wf43-impl-T-P0-62 · in-progress → review
- Did (route): the reviewer note's cheaper route, taken deliberately (local deviation from the Goal's "a TSIR op `pow`, a new `NumOp`", which keeps the Goal and changes no decision): on two numbers `a ** b` lowers to the **`Math.pow` libCall** (`lib:es/Math#pow`, form `Math.pow`, no receiver, args `[a, b]`; `packages/front/src/lower/expr.ts`), the very node `Math.pow(a, b)` lowers to, so the translator emits `TsLean.Math.pow a b` = `JsNum.pow` and the SMT encoder reports `library call lib:es/Math#pow` (unknown). Justification: ECMA-262 §13.6.1 and §21.3.2.26 apply the same Number::exponentiate to the operands in the same order, so one TSIR spelling for one operation; no `NumOp`, no `tsir/0.x` version step, `packages/tsir/src/schema.ts`/`version.ts`/the tsir tests and `packages/translate/src/expr.ts`, `packages/smt/src/encode.ts`/`reify.ts` stay untouched (listed touches, unused). BigInt operands are `TSL-E212`; `**=` stays `TSL-E215` with the message now naming `x = x ** e`.
- Did (semantics, the Goal's "checked `JsNum.pow` (Number::exponentiate: `NaN ** 0 = 1`, `1 ** ±Infinity = NaN`, …)"): `JsNum.pow` (`lean/TsLean/Num.lean`) now models every exact special-value step of Number::exponentiate (nan exponent, zero exponent, nan base, infinite base/exponent, negative base under a `frac` exponent, `1 ** x`, `(-1) ** j` and `-Infinity ** j` by parity for any int `j`); a fraction or an erased `frac` that decides fails `nonIntegral` (`2 ** -1`, `4 ** 0.5`), a folded zero under a negative odd exponent `signOfZero`, an unsafe power `unsupported` (the exact-safe-power engine assumption is kept for the approximated last step only). Before, every shape but safe non-negative int powers failed `unsupported`. Mirrored in `packages/translate/src/model-run.ts`; `pow_int_spec` (`lean/TsLean/Spec.lean`) restated over the new int rows (proved by the same split tactic); `pow_int_safe` re-proved (its unused `safeInt j` premise dropped; no user). `pow_one_symbolic` (Tests/Facade.lean) now holds with no premise; `pow_neg_exp_fails` is `nonIntegral`.
- Touches amended (§6.3, commit 6c53bb18; overlap checked against every claimed/in-progress/review task at claim time: none): `lean/TsLean/Num.lean` (the planned `lean/TsLean/JsNum*.lean` does not exist; `JsNum.pow` lives in Num.lean), `lean/TsLean/Spec.lean`, `packages/translate/src/model-run.ts` (the TS mirror of the model), its two pow test files, the new `packages/translate/test/exponentiation.test.ts` + fixture dir, `packages/front/test/lower-stmt.test.ts` + `fixtures/stmt/input.ts` (the old `**` refusal tests), `packages/front/test/lower-expr.test.ts` + `fixtures/expr/input.ts` (listed, unused), `packages/smt/test/exponentiation.test.ts`, `scripts/grids/num.mjs` (the Node-derived `pow` grid), `spec/components/008-tsl-diagnostics.md` (the `TSL-E214` row named `a ** b`). `vitest.config.ts`: SPAWNING_TESTS membership only (+`packages/translate/test/exponentiation.test.ts`, it reaches lean-probe.ts), §8.
- Spec: CCR-EL-288 (reserved in the claim commit): spec/README 1.288, EL-COMP-005 1.27 (§6: `**` is the Math.pow libCall), EL-COMP-006 1.4 (§3 pow rows per step, §7 note), EL-COMP-008 1.67 (`TSL-E214` no longer covers `**`). `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 links OK; 284 registered, 284 cited).
- Acceptance:
  - grid: `node scripts/gen-lean-grids.mjs num` regenerated `lean/TsLean/Tests/GridNum.lean` (6589 guards; `pow` over the 17-value cross plus a new 14 × 16 cross `POW_BASES × POW_EXPONENTS` of small integers and special values; every row's encoder checks the model row against Node's `a ** b`, zeros folded, and every failure row is justified by Node's value) → `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 51-lake-tslean-tests` exit 0 (`lake build TsLean.Tests` green, MathCallee and Facade rows updated); `node scripts/gen-lean-grids.mjs --check` exit 0.
  - translator + Node-vs-Lean rows: `npx vitest run packages/translate/test/exponentiation.test.ts` → 3 passed (62 rows over `power`, `square`, `chain` (right-assoc), `negCube`, `affine`, `viaMath`, `sumOfSquares`, each against a fresh Node run in the real Lean compiler; the TSIR of `a ** b` equals that of `Math.pow(a, b)` span-free; the emitted Lean contains `TsLean.Math.pow a b`; control: the floorDiv answer `power(2,3) = 0` and the pre-T-P0-62 `NaN ** 0` failure are rejected). SMT: `npx vitest run packages/smt/test/exponentiation.test.ts` → 1 passed (`power`, `viaMath`, `affine`, `square` report `library call lib:es/Math#pow` unsupported).
  - `pnpm check` exits 0: the reviewer's line (§9 step 5). Implementer full run under §7 exception (a) (the diff touches `scripts/grids/num.mjs`), once: `pnpm check` in the worktree → exit 0, `run-check: all steps passed`; vitest 446 files passed, 1 failed = only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (15158 passed); baseline-only: yes. Load at start 19.5.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → 645 tasks valid (1 warning: stale tracker on the branch, by design); `node scripts/check-lean-axioms.mjs TsLean` → clean.
- Pre-review gate: `npx vitest run packages/front` → 121 files, 7729 passed; `npx vitest run packages/smt` → 18 files, 270 passed; `npx vitest run packages/translate tests/vitest-projects.test.ts` → 156 files, 3003 passed. Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`), all exit 0: 49-lean-grids, 50-lake-tslean, 51-lake-tslean-tests, 52-lake-tslean-examples, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh. No regenerated artifact changed (no corpus file uses `**`: TSIR goldens, Lean corpus, digest and censuses byte-identical).
- Implementer mutations (each applied alone, then restored; `mutation → killing test`):
  - front (`expr.ts`, run: lower-stmt + translate/smt exponentiation tests): F1 BigInt guard removed → lower-stmt "`**` on an operand that is not a number is TSL-E212"; F2 back to the TSL-E214 refusal → translate exponentiation "lowers to the Math.pow libCall" + smt exponentiation; F3 operands swapped → translate exponentiation (libCall equality, Node rows); F4 back to `floorDiv` → translate + smt exponentiation; F5 `**=` message reverted → lower-stmt "`**=` stays TSL-E215".
  - Lean (`Num.lean`, run: `lake build TsLean.Tests.GridNum`): L1 nan exponent → 1, L3 nan base → 1, L4 frac base → frac, L5 posInf base inverted, L6 negInf parity inverted, L7 negInf negative exponent → negInf, L8 base 1 → unsupported, L9 base -1 parity inverted, L10 zero base positive exponent → 1, L11 zero base negative even → signOfZero, L12 zero base negative odd → posInf, L13 negative exponent → frac, L15 nan base (non-int exponent) → 1, L16 frac base (non-int exponent) → nan, L17 `1 ** frac` row removed, L18 negative base `** frac` → nonIntegral, L19–L22 int base under ±Infinity (zero / ±1 rows), L23 `±Infinity ** frac` → posInf, L24/L25 `±Infinity ** ±Infinity` inverted → each killed by GridNum `#guard` rows; L2 zero exponent → nan and L14 safe-result check removed → killed by `pow_int_safe` (Num.lean) failing to elaborate (GridNum rows `x ** 0` and `3 ** 34` cover them too).
  - model-run (`model-run.ts`, run: mutation-model-run-library + model-run tests): MR1–MR12, MR15, MR17–MR20, MR22–MR25 (the same branches as L1–L25) killed by the `Math.pow(%s, %s)` / `nonIntegral` / `signOfZero` / `unsupported` rows; first-round survivors MR13 (`j < 53` bound removed), MR16 (nan base under ±Infinity → 1), MR21 (`-1 ** Infinity` → posInf) got rows (`2 ** 9007199254740991` unsupported, `NaN ** ±Infinity`, `NaN ** 0.5`, `-1 ** Infinity`) and are killed. MR14 (`safeInt(i)` dropped from the exact-power guard) survives and is equivalent on every input: it is reached only with `|i| ≥ 2`, `0 < j < 53`, and an unsafe `i` gives `|i^j| ≥ |i| > MAX_SAFE`, so the result check fails `unsupported` either way.
- Diff: `git diff --stat main...HEAD` → 22 files, all inside `touches` (+ the SPAWNING_TESTS hunk, §8); no tracker edits on the branch.
- Open: none. For the reviewer: §9 solo exception applies (diff matches §7 exception (a), `scripts/grids/num.mjs`); `lean/TsLean/Num.lean` is an existing file under `lean/TsLean/**`, so the DRT-mutation sampling exception applies if a DRT-mutation acceptance is run (this task has none). Main moved since the branch point (T-P2-86 merged; T-P2-89..91 claimed, translate test files only): rebase before the full gate.

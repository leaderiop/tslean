---
id: T-PS-15
title: "SMT precision: unconfirmed-but-sound answers found by the T-PS-10 review (fraction order duality, record inputs in replay, re-solve after an unconfirmed havoc model)"
phase: PS
lane: smt
status: done
owner: omp-smt-2
claimed_at: 2026-09-30T01:16:00Z
size: M
priority: normal
depends_on: [T-PS-11]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-C6]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-165
---

# T-PS-15 — SMT precision follow-ups from the T-PS-10 review

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Found by:** the T-PS-10/12/11 review (omp-reviewer, 2026-09-30). None of these is a soundness defect: each ends `unconfirmed` or `unknown` where a sharper encoding would answer BOUNDED or REFUTED.

## Goal

Fewer `unconfirmed`/`unknown` answers on true properties and on real bugs, with BOUNDED and REFUTED as sound as today (the differential harness stays green).

## Why (measured, depth 3)

1. **Order duality over fractions.** `requires a === a && b === b; if (!(a < b) && !(a >= b)) return -1; return 1` with `ensures __result > 0` is true in JavaScript, but `a < b` and `b <= a` take independent havoc values (`hv_lt`, `hv_le`) when a fraction is involved, so the solver finds a havoc model (`a = -0.5, b = 8855`) that replay does not confirm → `unconfirmed`. For non-NaN operands `a < b` is exactly `!(b <= a)`; relating the two havoc functions (and `numEq` with both) keeps soundness and closes this.
2. **Record inputs are not replayable.** `recField(p: P, q: Q)` with `p.x === q.y` gets an exact counterexample that `reifyInputs` rejects (`model sort for ref is not decodable`), reported as an "encoder bug". Decode record datatypes (`mk:<Name>` constructor applications) into plain objects.
3. **No re-solve after an unconfirmed havoc model.** When replay does not confirm a non-exact model, the driver stops; blocking that model (or its fraction identities) and asking again may reach a confirmable one (CEGAR-style, bounded retries).
4. **`Math.floor(x)` alone is a library call** (unsupported → `unknown`); only `Math.floor(a / b)` is recognized. Encode it (exact on integers, havoc on fractions), next to the recognized floor division of spec 006 §3.1.

## Acceptance criteria

- [x] each item above has a harness or unit test pinning the sharper verdict, checked against Node
- [x] no BOUNDED contradicted by the harness grids; every exact counterexample still confirms
- [x] spec 010 updated with a CCR if the encoding rules change
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T03:50Z · omp-smt-2 · claimed → review
- Did (all four items, `packages/smt/src/{encode,reify,solve}.ts`):
  1. **Order duality.** `hv_lt`/`hv_eq` are gone: every order question on a failing row derives from one uninterpreted `hv_le` — `a < b` is `(not (hv_le b a))`, a fractional `a === b` is `(and (hv_le a b) (hv_le b a))`; each application asserts totality `(or (hv_le a b) (hv_le b a))` and, only on `cmpFail` rows with exactly one fraction, antisymmetry (never both). Restricting antisymmetry to `cmpFail` matters: unrestricted, `hv_le x x` for an int `x` would be forced false and true at once (unsat → false BOUNDED); `leSelf` pins it. Soundness argument (in the code and spec 010 §2): on failing rows both operands are finite non-NaN reals, which JS orders totally; an interpretation `hv_le(u,v) := den(u) <= den(v)` (true on NaN/infinite arguments) satisfies every fact for every concrete execution.
  2. **Record inputs.** `reifyInputs(model, fn, set, tsir?)` decodes `(|mk:R| v1 … vn)` into a plain object with R's declared fields (through aliases, nested records, arrays, strings), wrong constructor/arity → EncoderBug; unbound record parameters default to the record of their fields' defaults. A record's number field read joins `model-fail` when it is an unsafe integer (as for input numbers and array elements), so exact stays exact.
  3. **Block and re-solve.** `replayCounterexample(…, options?: { refine, timeoutMs })`: a non-exact counterexample that no representative set confirms gets up to `REFINE_ROUNDS = 3` rounds; each blocks `inputClass(model)` (every non-fraction value fixed; fractions by position and identity pattern — exactly the models that decode to the same replay inputs; unbound parameters left free) and re-solves the query's havoc tier at the counterexample's depth (`solveBlocked` in solve.ts). REFUTED only on a confirming replay; the evidence then carries the confirming model and `refinements`. Unsat after blocking stays unconfirmed (never BOUNDED); exact counterexamples are never re-solved (encoder bugs stay visible). analyze and the harness get it without code change (default on).
  4. **`Math.floor/ceil/trunc/round(x)`** (receiver null, one number argument): `numRound` — exact on integers (unsafe included), NaN, ±Infinity; a fraction's result is a havoc `hv_<member>` that is a safe integer, strictly below it (floor), above it (ceil), towards zero (trunc), unconstrained side (round); `−0` results fold into `jsInt 0` (division by it keeps its per-occurrence havoc: `ceilNegZero` control). Other arities / `Math.abs` etc. stay unsupported.
- Harness (`packages/cli/test/smt-differential.test.ts`, every BOUNDED re-checked on the Node grid, every REFUTED re-checked by the harness evaluator, every exact cex must confirm): records get a field-product grid; new `refuted` list pins havoc counterexamples that must end REFUTED. +18 shapes: eqLe (bounded), eqLeBug (exact), leSelf (bounded), recField (exact, REFUTED at `({x:0},{y:0})`), recFieldOk (bounded), recMixed (exact: string/bool/array fields), floorOk/ceilOk/truncOk (bounded; no-fail exact at ±Infinity), floorBug (havoc, REFUTED at 0.5), truncBug/roundBug (exact), band (havoc, REFUTED), floorZero (havoc, REFUTED), ceilNegZero (cex, REFUTED: `1 / Math.ceil(-0.5)` = −Infinity), ltBoth (bounded), ltCycle (havoc, no transitivity claimed, never REFUTED/BOUNDED), roundNear (havoc, true property left unconfirmed). Changed pins: notLtControl havoc → **bounded**, floorX unknown → **exact** (`x = NaN`: `NaN <= NaN` is false). 71/71 pass.
- Unit tests `packages/smt/test/precision.test.ts` (23): 15 fail on the pre-task sources (checked by stashing `src/`), the other 8 are controls (NaN rows stay exact, unsat-after-block stays unconfirmed, exact never re-solved, `refine: 0`, unsupported arity/`Math.abs`). The refinement test forces the first model into the non-confirming class `{a frac, b = 6}` → REFUTED `(0.5, 5)` after 1 round.
- Acceptance: `pnpm vitest run packages/smt/test/precision.test.ts packages/smt/test/plan.test.ts` → 31 passed · `pnpm vitest run packages/cli/test/smt-differential.test.ts` → 71 passed · `pnpm vitest run packages/cli/test/analyze.test.ts` → 8 passed · `pnpm ts-lean analyze --bench` → 4/4 REFUTED (median 1711 ms at load ≈ 28; T-PS-14 measures) · `pnpm tsc -p packages/tsconfig.json` → 0 · `check-registries` / `check-links` / `check-ccr` (161/161) → OK · `check-plan` → OK · `pnpm check` → **exit 0** (141 files / 4029 tests; load 3.6 → 28.7, ≈ 7 min).
- Spec: EL-COMP-010 revision 1.3 (§2 one order havoc + rounding members, §5 unsupported list, §6 record field reads in model-fail, §7 record decoding + block and re-solve), spec/README 1.165, CCR-EL-165.
- **Found (not this task's scope, filed on main as T-P0-60, critical-path):** `packages/front/src/lower/expr.ts` lowers `a ** b` to `floorDiv` (the op chain ends `PercentToken ? "mod" : "floorDiv"` with `AsteriskAsteriskToken` in the branch). The translator emits `TsLean.JsNum.floorDiv` (a miscompilation: `2 ** 3` → 0) and the SMT answers **BOUNDED** for `ensures __result === 0` over `return 2 ** 3` (Node: 8). The SMT encoding of TSIR `floorDiv` is correct for the TSIR meaning; the fix belongs to the front-end.
- Overlap note: T-P0-58's `touches` lists `packages/smt/encode.ts`; its branch has no smt change yet. This diff to encode.ts is local (prelude line, `leHavoc`/`numCompare`, `numRound`, the `libCall` and `field` cases), nothing in `execBlock`/scoping.
- Residual (precision, not soundness): no transitivity between order havocs (`ltCycle`); `Math.abs/min/max/sign/pow` remain unsupported; refinement re-solves at the localized depth only.

### 2026-09-30T05:10Z · omp-reviewer-2 · review → done
- Review (adversarial, false BOUNDED / false REFUTED): every new fact is true of the concrete interpretation `hv_le(a, b) := a <= b` over the values the model terms denote. Totality is asserted on every `hv_le` application (not only failing rows), which is harmless: `hv_le` is consulted only under `cmpFail` (numLe/numLt/numEq) or under `is-jsFrac a` with an integer havoc (numRound), and on non-failing pairs the function is free. Fraction/non-fraction strictness is asserted only on `cmpFail` rows (a non-integral double never equals an integer; infinities and NaN are excluded). The rounding facts (safe integer; strictly below/above/towards zero; none for round) hold for every binary64 fraction; −0 results fold into `jsInt 0` and a zero divisor keeps its per-occurrence havoc. No transitivity is asserted: its absence only adds models, so it can cost precision (unconfirmed), never a BOUNDED. Block-and-re-solve: `inputClass` excludes exactly the models that decode to replay inputs already tried (fractions collapse to "is a fraction" + identity pattern, which is what replay sees — both representative sets are tried per model); an unbound parameter is left free; nothing but a confirming replay makes REFUTED, and unsat/unknown after blocking returns the first (unconfirmed) answer, so an over-broad block can only lose a REFUTED, never create a BOUNDED.
- Reviewer harness shapes (+18 in `packages/cli/test/smt-differential.test.ts`, every BOUNDED grid-checked vs Node, every REFUTED re-checked by the evaluator, every exact cex must confirm): rvLeSelfNaN exact REFUTED (NaN) · rvLtSelf BOUNDED · rvFracSelf BOUNDED · rvLtAsym (no requires) BOUNDED · rvTotalNaN exact REFUTED · rvTrans (transitivity-dependent, true) havoc, not confirmed after 3 re-solves · rvTransBug exact REFUTED · rvRoundHalf havoc REFUTED at 0.5 · rvRoundNegZero (1/Math.round(-0.25) = −Infinity, true) havoc unconfirmed after 3 re-solves · rvTruncNegZero (true) spec havoc unconfirmed, no-fail REFUTED (−Infinity) · rvFloorNegZero exact REFUTED at −1 (the −0 bug itself is unreachable by replay, never BOUNDED) · rvFloorCeil BOUNDED · rvFloorBelow BOUNDED · rvFloorFix exact REFUTED · rvExhaust (true) havoc unconfirmed · rvNested exact REFUTED `{p:{x:2},xs:[7]}` · rvRecArr exact REFUTED `[{x:4},{x:5}]` · rvOpt (optional field) unknown. No disagreement with Node.
- Rebase onto main 0d1a3ab3: spec/README Change History renumbered 1.165 → **1.168** (1.165–1.167 taken by T-P0-58/T-P0-52/T-P2-35); CCR-EL-165 unique; spec 010 revision 1.3 (main is 1.2).
- Gates on the rebased branch: `pnpm check` → exit 0 (143 files / 4090 tests; load 8.3 → 25.2) · `pnpm tsc -p packages/tsconfig.json` → 0 · check-registries / check-links (176) / check-ccr (164/164) / check-dod-table → OK · `check-plan` → OK (overlap warnings with the stacked T-PS-14 only).
- Residual (precision, filed): no transitivity; a fraction's block excludes every fraction at that position (replay cannot pick another magnitude), so re-solve never tries a second fraction value — see follow-up.

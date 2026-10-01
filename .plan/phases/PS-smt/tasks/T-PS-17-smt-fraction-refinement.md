---
id: T-PS-17
title: "SMT precision after T-PS-15: re-solve cannot try a second fraction magnitude, and order havocs have no transitivity"
phase: PS
lane: smt
status: done
owner: claude-impl-ps17
claimed_at: 2026-09-30T15:06:13Z
size: M
priority: normal
depends_on: [T-PS-15]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/names.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/smt-differential.test.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-C6]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-178
---

# T-PS-17 — Fraction magnitudes in re-solve, order transitivity

> **Status:** `done` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Found by:** the T-PS-15 review (omp-reviewer-2, 2026-09-30). Precision only: every shape below ends `unconfirmed`, never a wrong BOUNDED or REFUTED (pinned in the differential harness).

## Goal

Fewer unconfirmed havoc answers on fraction-heavy properties, with BOUNDED and REFUTED as sound as today.

## Why (measured, depth 3, harness shapes of the T-PS-15 review)

1. **Re-solve blocks every fraction at a position.** `inputClass` reduces a fraction to "is a fraction" + identity pattern (all replay can see), so the first block excludes all fractional values of that input; the next model must use an integer. A property whose only real counterexamples are fractions other than the representatives (`rvRoundNegZero`-style ranges such as `-0.5 < x < 0`, where both representative sets fall outside the requires) is never confirmed. A replay-side choice of magnitude (e.g. picking a representative inside the model's decoded order constraints, or a third representative set derived from the literals the function compares against) would reach them.
2. **No transitivity between order havocs.** `ltCycle` / `rvTrans` (`a < b && b < c && c <= a`) have only unconfirmable havoc models. A bounded transitivity instance over the terms of the query (not a quantifier) is sound: `<=` on finite non-NaN numbers is a total preorder.
3. **Fraction vs integer literal direction.** With `x` an unsafe-integer model value and `-0.5` a literal, `x > -0.5` is a free havoc (rvRoundNegZero decoded `x = -2^53`); relating a fraction's literal value to integers (`-1 < -0.5 < 0`) would prune such models.

## Acceptance criteria

- [x] each item has a harness shape pinning the sharper verdict against Node
- [x] no BOUNDED contradicted by the harness grids; every exact counterexample still confirms
- [x] spec 010 updated with a CCR if the encoding rules change
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:10Z · claude-impl-ps17 · claimed → review
- Did (one change closes all three items): a fraction carries its exact value, `(jsFrac (fint Int) (fpart Real))` = floor + part in (0, 1) (`packages/smt/src/encode.ts`). The uninterpreted order havoc `hv_le` is gone: the `cmpFail` rows (both operands finite, non-NaN, one a fraction, not the same one) compare exact values (`ordLt`/`ordLe`: ints by payload, fraction vs int by its floor, two fractions lexicographically) — total and transitive for free. Fraction literals are their exact binary64 value (`fractionTerm`, part computed over the rationals); negation is exact ((−k−1) + (1−f)); a non-divisible safe quotient gets the floor of a/b with a havoc part `hv_fdiv` in (0, 1); `Math.floor/ceil/trunc/round` of a fraction are exact (`numFloor/numCeil/numTrunc/numRound`, round = k+1 iff f ≥ 1/2). `wf` (part in (0,1), floor in [−2^52, 2^52)) is asserted on every havoc JsNum result and on each input at its first read (numbers, first N array elements, record fields; lazily, so an unread parameter stays unbound and defaulted as before). Model-fail conditions unchanged (fraction comparisons and roundings stay non-exact: the solver's reals need not be doubles).
- Why the split representation: a single Real value made Z3 (native 5.1 and the wasm 5.2 pin) diverge on trivial mixed constraints — `k < p < k + 1` over `to_real` of two Ints does not terminate in 60 s (scratch probes t8/t12); `eqLe` timed out at 60 s. With floor + part, ints and reals never share a constraint and those queries are instant.
- Replay (`packages/smt/src/reify.ts`): `(jsFrac k f)` decodes first to the binary64 number nearest k + f (`fractionValue`, `parseReal`, `rationalToNumber`; refused when that number is an integer), then to the representative sets (`FRACTION_DECODINGS = ["model", …FRACTION_SETS]`); every decoding is tried for a model with fractions. `inputClass` fixes every bound value exactly (fractions by value): the excluded models are exactly those whose every decoding was replayed, so re-solving may keep a position fractional at another magnitude. REFUTED only on a confirming replay (unchanged); an unsat/unknown re-solve leaves the first answer unconfirmed (never BOUNDED); solve.ts's tiers/timeouts untouched.
- Soundness argument (no new axiom is asserted; the new facts are true of every concrete execution): take any JS execution, map each fraction to its floor and exact part, each havoc to its JS value. Then (a) `wf` holds of every JS number; (b) on `cmpFail` rows both operands are finite non-NaN and JS `<`/`<=`/`===` compare exact values, which `ordLt`/`ordLe`/structural equality compute; NaN and ±Infinity rows are decided by the unchanged spec 006 tables, so no order fact ever applies to NaN (`!(a < b)` is not `b <= a`), transitivity is that of the reals restricted to finite non-NaN values; (c) −(k+f) is exact in binary64; (d) for safe a, |b| ≥ 2 non-divisible, fl(a/b) keeps floor(a/b) (distance ≥ 1/|b| > half-ulp of |a/b| < 2^53/|b|; rounding monotone); (e) Math.round(x) = floor(x + 1/2) mathematically (ES spec), floor/ceil/trunc exact; −0 folds as before and zero divisors keep their per-occurrence havoc. So every execution is a model: unsat ⇒ no violating execution (BOUNDED sound). Strings: `<` on strings is still unsupported (unknown), mixed types are never `===` and relational mixes are unsupported, so no order fact covers them.
- Found while implementing: computing a negative literal's part in binary64 (`-0.1 - Math.floor(-0.1)` = 0.9 rounds) misorders `-0.1` against the next double — a false BOUNDED. Fixed (BigInt dyadic arithmetic) and pinned: harness `negLit(x: -0.1)` is red with the binary64 part (grid contradicts BOUNDED), green now; the front end lowers source `-0.1` as `neg(0.1)`, so only literal types reach it; `fraction-value.test.ts` round-trips 400 seeded doubles (subnormals, ±(2^52 − 0.5)) through the literal term and Z3's model text.
- Harness (`packages/cli/test/smt-differential.test.ts`, +10 shapes, grid-checked vs Node): item 1 `roundQuarter` (0.25 < x < 0.5, REFUTED via the model's magnitude), `negZeroBand` (1/Math.round(x) on (−0.5, 0), REFUTED), `fracTenth` (x === 0.1, REFUTED), `fracArr` (fractions in an array element and a record field, REFUTED); item 2 `ltCycle` and `rvTrans` havoc → **BOUNDED** (grids incl. NaN), `mixedCycle` BOUNDED, `leChainNaN` BOUNDED, `transNaN` (only cex has b = NaN; REFUTED — an order axiom over NaN would make it a false BOUNDED); item 3 `roundSmall` and `fracLitInt` BOUNDED (unsafe ints no longer satisfy `x > -0.5`); `unitInterval`, `fracLit` now pinned REFUTED; `negLit` as above. Red on main: 11 of the new/changed cases fail (transNaN and unitInterval pass on both: control and rep-set hit).
- Unit tests: `packages/smt/test/fraction-order.test.ts` (14: transitivity/totality BOUNDED; NaN controls transNaN/totalNaN/leSelfNaN REFUTED; literal vs integer; a model real strictly between two adjacent doubles stays unconfirmed; exact round/floor/ceil/negation/quotient floor; `1/3 > 0.3333333333333333` never BOUNDED — a/b is not the rounded quotient), `fraction-value.test.ts` (exact literals, round-trips, rational parsing, decoding), `precision.test.ts` re-solve block rewritten (exact-value class; new "second fraction magnitude at the same position" test: forced model a = 3.5 on `0.25 < a < 0.5` → REFUTED after 1 round, was unsat), `replay-inputs.test.ts` (model magnitude first; set fallback now forced deterministically). Red check against main's `src/` (encode/reify/names): fraction-order + precision → 10 failed, all precision gains; the NaN/soundness controls pass on both.
- Acceptance: `pnpm vitest run packages/smt` → 13 files, 138 passed (3 runs); `pnpm vitest run packages/cli/test/smt-differential.test.ts packages/cli/test/analyze.test.ts` → 128 passed; `pnpm ts-lean analyze --bench` → 4 confirmed seeded bugs (median 181 ms, load ≈ 60); `pnpm tsc -p packages/tsconfig.json` → 0; spec `check-registries` / `check-links` (176) / `check-ccr` (171/171) → OK; `node scripts/check-plan.mjs` → OK; `pnpm check` → **exit 0** (161 files / 4310 tests + 7; Lean build and axioms clean; tree clean after). A first run failed 2/4310 on 5 s timeouts in `packages/cli/test/extract.test.ts` and `features/idempotent_payment.steps.test.ts` (CLI subprocess tests, load ≈ 100–150); they time out the same way with main's `packages/smt/src` checked out, and passed in the re-run.
- Spec: EL-COMP-010 revision 1.4 (§2 datatype, well-formedness, exact fraction rows, havoc list; §6 model-fail wording; §7 decoding order and block class), spec/README 1.175, CCR-EL-178.
- Touches: added `packages/smt/src/names.ts` (doc comment only: its list of internal symbols named `fid_<n>`/`fid_div`, now gone; no in-flight task holds it). `packages/smt/src/index.ts` not touched (new reify exports are used by tests via the module path). solve.ts unchanged.
- Residual (precision, not soundness): fraction arithmetic (`+ − × %` with a fraction, and a quotient's part) is still havoc; a model real that is not a binary64 value can produce unconfirmable havoc models (`gap` test); record-nested arrays beyond N elements are not asserted well-formed (an ill-formed value only fails the model-magnitude decoding; the representative sets still run).


### 2026-09-30T21:10Z · claude-reviewer-ps17 · review → done
- Verdict: **approved** (soundness-critical review; no false fact found). Rebased three times onto main (T-P2-30, T-P4-05, then T-P3-15 at 87316129): spec/README Change History renumbered **1.179** (the handoff's "1.175" is superseded; append-only rule).
- Facts checked independently against binary64/ECMA-262 (Node, BigInt): (1) quotient floor — 9,026,331 non-divisible safe pairs (exhaustive |a| ≤ 3000, |b| ≤ 300; edges a ∈ {2^53−1, 2^53−2, 2^52±k, …} × b ∈ {±2…±11, ±(2^53−1), ±2^52, 2^26+1, …}; 3M seeded random pairs over 4 magnitude modes, quotients near 1 included): `fl(a/b)` never integral and `floor(fl(a/b)) = floor(a/b)` every time, the negated quotient likewise; the handoff's half-ulp argument is correct (|a/b| < 2^53/|b| ⇒ half ulp < 1/|b| ≤ distance to an integer). (2) literals — 342k seeded doubles (uniform bit patterns: subnormals and ±(2^52 − 0.5) included) plus −0.1, 0.1, ±5e−324, ±(2^52 − 0.5), ±(1 − 2^−53), ±2.2250738585072014e−308, 0.49999999999999994: floor = Math.floor, part in (0, 1), exact round-trip. (3) `rationalToNumber`: 199,980 rationals at 1/4 and 3/4 between adjacent doubles (subnormal to 2^30) decode to the nearest double (only a candidate anyway). (4) `wf`: strict part bounds, floor ∈ [−2^52, 2^52) matches −(2^52 − 0.5) ↦ floor −2^52; lower bound tightness pinned below. (5) rounding: `numRound` is k+1 iff f ≥ 1/2 over exact reals (−2.5 → −2, 2.5 → 3, 0.49999999999999994 → 0, −0.4 → jsInt 0 = folded −0, spec 006 §2; `1 / Math.round(x)` keeps the per-occurrence zero-divisor havoc). (6) order: `ordLt/ordLe` read only under `cmpFail` (both finite non-NaN); ±Infinity and NaN rows are the unchanged tables; `===` of a fraction and a non-fraction is `false` structurally; loose `==` is refused by the front end (TSL-E200). (7) replay: REFUTED still only through a confirming run; an unsat block-and-re-solve returns the first answer unconfirmed, and BOUNDED is decided only by `solveOne`'s havoc tier (untouched). (8) lazy `wf`: every fact is true of every execution, and a missing one (unread parameter, `let` without initializer, record-nested array elements past N) only admits more models — spurious unconfirmed answers, never a false BOUNDED; no encoding row relies on `wf` to compute a value.
- Added (red-then-green by mutation, `packages/smt/test/fraction-order.test.ts`, 7 tests): quotient at (2^53−1)/3 and /−3 BOUNDED plus the false control REFUTED (red with Euclidean `div` for a negative divisor: 2 fail); the fractions nearest ±2^52 REFUTED (red with a strict lower `wf` floor bound: a false BOUNDED); Math.round ties/0.49999999999999994 BOUNDED (red with `>` for `>=`); −5e−324 floor −1 / ceil ±0 BOUNDED, and `x === −5e−324` REFUTED at −5e−324 (red with a truncating literal floor: the ill-formed literal made it a vacuous BOUNDED).
- Spec 010 wording: the model-fail list now says which fraction comparisons fail (order comparisons with a fraction, `===` of two fractions, rounding); `===` of a fraction and a non-fraction is exact.
- Acceptance: `pnpm vitest run packages/smt` → 13 files, 145 passed (×4); `smt-differential` + `analyze` → 128 passed; `pnpm ts-lean analyze --bench` → 4 confirmed seeded bugs (median 196 ms, load ≈ 25–100); `pnpm tsc -p packages/tsconfig.json` → 0; check-registries/links (176)/ccr (173/173)/dod-table → OK; `node scripts/check-plan.mjs` → OK (warnings only). `pnpm check`: first run 2/4331 failed on the documented 5 s timeouts in `packages/cli/test/extract.test.ts` (load ≈ 90; 9/9 pass in isolation), re-run **exit 0** (165 files / 4331 tests); re-run after the second rebase recorded in the merge commit.
- Open: none filed. Residuals are the handoff's (fraction arithmetic havoc, non-double model reals, record-nested arrays past N) — precision only.

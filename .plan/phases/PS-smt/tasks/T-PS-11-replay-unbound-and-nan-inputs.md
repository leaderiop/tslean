---
id: T-PS-11
title: "Replay: unconstrained parameters get a value, and non-integer number models are either replayed or excluded"
phase: PS
lane: smt
status: done
owner: omp-smt
claimed_at: 2026-09-29T20:50:00Z
size: S
priority: normal
depends_on: [T-PS-04]
human_gate: null
touches:
  - "packages/smt/src/reify.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/index.ts"
  - "packages/smt/test/**"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/**"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
kpis: [TSL-S8, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-158
---

# T-PS-11 — Replay: unconstrained parameters get a value, and non-integer number models are either replayed or excluded

> **Status:** `done` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-04](T-PS-04-smt-replay.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

Real counterexamples are confirmed instead of being logged as "encoder bug". Two causes, measured 2026-09-29:

1. **Unbound parameter.** Z3 omits a constant the query never constrains. For `score(a, b) { if (a === 6546435456) { return -1 } else { return 1 } }` the model binds only `l_a`, and `reifyArgs` throws `reify score/b: model has no binding for l_b`. The counterexample is correct (`b` can be anything) but is reported `unconfirmed`.
2. **NaN / non-integer model.** For `if (a === 6546435456) { return -1 } else { return a * a + b * b + 1 }` with `ensures __result > 0`, Z3 picks `b = jsNaN` (so `result = NaN`, and `NaN > 0` is false). That is a **genuine JavaScript counterexample**: `score(1, NaN)` returns `NaN`. `decodeInt` rejects it: `model assigned a non-safe-integer jsNaN to a num input`. The bench's `dropped-negation` entry fails the same way today (`jsInt (- 1)` rejected as non-safe-integer, which also looks like a decoder bug: `-1` is a safe integer).

## Why

Every unconfirmed entry costs a real finding (TSL-S8 keeps it out of the report, which is right, but the bug is then invisible) and drags the TSL-E5 bench: 2 of 4 seeded bugs are confirmed today, and one of the two misses is this decoder.

## Read first

- `packages/smt/src/reify.ts`: `reifyArgs`, `decodeValue`, `decodeInt`, `parseModel`
- `packages/smt/src/encode.ts`: the `JsNum` datatype (`jsInt`, `jsFrac`, `jsNaN`, `jsPosInf`, `jsNegInf`)
- ADR-EL-008 (the five-way number model), ADR-EL-015

## Deliverables

- `reifyArgs`: a parameter with no binding gets a deterministic default of its type (`num` → `0`, `str` → `""`, `bool` → `false`); the replay report records which inputs were defaulted.
- `decodeInt` / `decodeValue` for `num`: parse negative literals in Z3's `(- n)` form; decode `jsNaN`, `jsPosInf`, `jsNegInf` to `NaN`, `Infinity`, `-Infinity` and `jsFrac p q` to `p / q` **when** the parameter type admits them (plain `number` does).
- Choose and document one policy for number inputs (record it in the task handoff and in spec 010 if it changes normative text, with a CCR): **(a)** replay non-integer models as real JS values (preferred: `number` really includes NaN), or **(b)** constrain `num` parameters to `jsInt` in the planner so such models are never produced. Whichever is chosen, the NaN case above must end REFUTED (a) or produce a different, replayable counterexample (b), never `unconfirmed`.

## Acceptance criteria

- [x] `score(a, b)` with the unused `b` → REFUTED, replay input `(6546435456, 0)`, real result `-1`
- [x] the `a * a + b * b + 1` variant with only `ensures __result > 0` → REFUTED (policy a) or a replayable integer counterexample (policy b)
- [x] `pnpm ts-lean analyze --bench`: `dropped-negation` is REFUTED (the `(- 1)` decode); confirmed count ≥ 3 of 4
- [x] a model value the type cannot hold (for example `jsNaN` for a `lit` type `1`) still ends `unconfirmed` with a reason
- [x] `pnpm check` exits 0

## Pitfalls

- Defaulting must not hide a real encoder bug: default only parameters **absent** from the model, never ones present with an undecodable value.
- `-0` is folded into `0` by ADR-EL-008; do not start replaying `-0`.

## Out of scope

- The early-return encoding (T-PS-10).
- The `emod-vs-tmod` bench entry (`numMod` / `numFloorDiv` not defined in the prelude); file separately if not already tracked.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · Claude (owner session) · created
- Found while recording the real run for `docs/tslean-intro.html`. The page's final demo avoids both causes by using two parameters that the answer constrains and `//@ requires a >= 0` / `b >= 0` (which force `jsInt` through `numGe`). Three runs: REFUTED, `(6546435456, 0)`, real result `-1`, 1.06–1.55 s.

### 2026-09-29T21:15Z · omp-smt · claimed → review
- Stacked on `tsl/T-PS-12-wire-spec-annotations` (itself on `tsl/T-PS-10-early-return-encoding`): merge T-PS-10, T-PS-12, T-PS-11 in that order.
- **False-REFUTED found and fixed (TSL-S8):** the DRT TS runner (`packages/drt/src/tsrunner.ts`) reported a module that fails to load as a *thrown* outcome, and replay confirms every throw. `ts-lean analyze --bench` replayed against `bench.ts`, which does not exist — its "confirmed" seeded bugs on main were never executed (`runTs({ modulePath: "/nonexistent/bench.ts" })` → `{"status":"thrown","thrown":"Cannot find module …"}`). The worker now imports in its own try: a load failure is `status: "error"` ("cannot load module"); the bench writes each seeded function to a scratch module and replays the `spec` counterexample against it.
- Policy chosen: **(a)**, with the model's erasure respected. Every JsNum constructor decodes: `jsInt n` / `(- n)` → `n` (an integer no binary64 value represents is an encoder bug; unsafe but representable integers such as 2^61 decode), `jsNaN`/`jsPosInf`/`jsNegInf` → `NaN`/`±Infinity`, strings from their UTF-16 unit sequences, arrays element-wise. `jsFrac id` has no magnitude in the model, so replay does NOT decode `p / q` (the task's deliverable text): each distinct identity gets a distinct representative from `FRACTION_SETS` (`0.5, 1.5, …`, then `-0.5, -1.5, …`), the sets are tried in order, and only an execution that confirms makes REFUTED; the evidence records `fractions`. Unbound parameters get their type's default and are recorded in `defaulted`; a present-but-undecodable value is never defaulted. Documented in EL-COMP-010 §7 (revision 1.2, CCR-EL-158).
- Also: replay checks the requires on the decoded inputs (a counterexample outside the requires is unconfirmed — previously never checked, a false-REFUTED path); `no-fail` counterexamples are confirmed by a non-safe-integer real result (previously they were checked against the ensures); `evalExpr` accepts NaN operands (it threw on `NaN > 0`), value-returning `&&`/`||`, `??`, `assumeCast`, index/field reads; unsafe-integer results decode (`tslToJs`); unconfirmed havoc counterexamples say "not confirmed (havoc over-approximation)" instead of "encoder bug". `analyze` passes the query and the `exact` flag.
- The differential harness now replays through `replayCounterexample` (production decoding) and re-checks every REFUTED with its own evaluator.
- Acceptance: `pnpm vitest run packages/smt/test/replay-inputs.test.ts` → 4 passed (`score(a, b)` REFUTED at `[6546435456, 0]`, `defaulted: ["b"]`, real `-1`; the `a*a + b*b + 1` variant REFUTED on an exact NaN counterexample; `0 < a < 1` REFUTED with representative `0.5`; `-1 < a < 0` REFUTED on the second set with `-0.5`) · `pnpm vitest run packages/smt/test/reify.test.ts` → 25 passed (literal type `1` given `jsNaN` → EncoderBug "the literal type 1 cannot hold"; missing module → unconfirmed, replay status `error`; requires excluded → unconfirmed) · `pnpm vitest run packages/drt/test/tsrunner.test.ts` → 15 passed · `pnpm ts-lean analyze --bench` → 4/4 REFUTED (wrong-arithmetic-op, emod-vs-tmod, off-by-one-bound on an exact `x = NaN`, dropped-negation via `(- 1)`), median 1.35 s (the replay runs a real worker per entry; TSL-E5's soft target is < 1 s — recorded, not tuned) · `pnpm vitest run packages/cli/test/analyze.test.ts` → 7 passed (bench pinned 4/4; score → `REFUTED`) · harness → 28 passed · spec gates OK (152 CCRs) · `pnpm tsc -p packages/tsconfig.json` → 0 · `pnpm check` → exit 0 (129 files / 3662 tests).
- Touches added (none claimed by an in-flight task): `packages/drt/src/tsrunner.ts` + its test (the false-REFUTED root cause), `packages/cli/src/commands/analyze.ts` + `packages/cli/test/**` (bench modules, query/exact plumbing), `packages/smt/src/index.ts` (exports), spec 010 + README (CCR). `encode.ts` needed no change.
- Residual: a havoc counterexample that no representative set confirms stays `unconfirmed`; the driver does not yet block it and re-solve for another model (CEGAR-style retry) — bug-finding only, no verdict soundness impact.

### 2026-09-30T00:45Z · omp-reviewer · review → done (approved with reviewer fixes)
- Rebased onto main c4ba5b2 (after T-PS-10 and T-PS-12): spec/README revision renumbered 1.158 → **1.160**; EL-COMP-010 1.2 kept above the amended 1.1; CCR-EL-158 unique.
- The false REFUTED on main is confirmed: before this task the TS runner reported an import failure as a throw and `analyze --bench` replayed against a `bench.ts` that never existed.
- **Another false-confirmation route found and fixed (reviewer commit 3e53b5f):** the worker posted the call's outcome INSIDE the call's `try`, so a normal return whose value the structured clone rejects (an accessor that throws, a function) came back as `thrown`, and replay confirms throws. Posting is now outside it (`status: "error"`, "cannot post the outcome"). Regression test in `packages/drt/test/tsrunner.test.ts` (fails before: `getterThrows: expected 'thrown' to be 'error'`). Not reachable from today's encodable results (numbers, strings, booleans, arrays, plain records), but it is the same class of defect this task fixed.
- Other replay routes probed: worker `process.exit(0)` → `timeout` (unconfirmed), `process.exit(1)` → `error`, infinite loop → `timeout`, stack overflow → a real `RangeError` throw (recursion is an unsupported form, so the encoder never sends it to replay); requires violated by decoded inputs → unconfirmed (tests); record inputs → EncoderBug → unconfirmed (T-PS-15); fraction representatives only ever confirm through real execution (REFUTED requires the decoded inputs to satisfy the requires AND Node to violate an ensures / return a non-safe integer / throw).
- Reviewer fix 2 (b1: after the T-PS-10 amendment made unsafe-integer inputs non-exact): that model-fail term is recorded at a parameter's first read, so an unused parameter stays out of the script and replay still defaults it (`score(a, b)` → `(6546435456, 0)`, `defaulted: ["b"]`); caught by this task's own acceptance tests on the first gate run.
- Differential harness: **+24 reviewer shapes** (nested loops with labelled break, continue in for/do…while, break in do…while, parameter loop bounds at and past the unroll limit, `%` with negative/NaN/infinite operands, three −0 shapes, `!(a < b)` vs `a >= b` with and without NaN, string concatenation/length, unsafe integers, three shadowing shapes, fraction literal, out-of-bounds escape, try/finally, `Math.random`, `Date.now`, `Math.floor(x)`), NUM_GRID gains −0 and 2^55, and a test pins that BOUNDED(3) does not cover `countToBeyond(4)` (Node: 4 ≥ 4). 53/53 pass; against the pre-review encoder 6 fail (3 BOUNDED contradicted by Node: negZeroDiv(0, −0), negZeroLit, shadow(1); 3 non-confirming exact counterexamples).
- TSL-E5 (soft): `pnpm ts-lean analyze --bench` ×3 on 3e53b5f (load ≈ 20–37 from unrelated processes) → 4/4 REFUTED by real replay, medians 1222 / 1213 / 1185 ms. **Soft-KPI miss** (target < 1 s), recorded per KPI-GATES with remediation task T-PS-14 (filed on main).
- Gates on the tip: `pnpm check` → 0 (133 files / 3827 tests, 285 s, load 14.8 → 22.1; the first run failed on this review's own additions — the two replay pins above and a front-hygiene hit on the word "transfer" in `tsrunner.ts` — both fixed, no gate touched); `pnpm tsc -p packages/tsconfig.json` → 0; goldens ×2 (48) and corpus ×2 (128) byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → OK; axioms clean (4 libs); `check-registries`/`check-links`/`check-ccr` (156/156)/`check-dod-table` → OK; `check-plan` → OK.

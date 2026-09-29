---
id: T-PS-11
title: "Replay: unconstrained parameters get a value, and non-integer number models are either replayed or excluded"
phase: PS
lane: smt
status: in-progress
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

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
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

- [ ] `score(a, b)` with the unused `b` → REFUTED, replay input `(6546435456, 0)`, real result `-1`
- [ ] the `a * a + b * b + 1` variant with only `ensures __result > 0` → REFUTED (policy a) or a replayable integer counterexample (policy b)
- [ ] `pnpm ts-lean analyze --bench`: `dropped-negation` is REFUTED (the `(- 1)` decode); confirmed count ≥ 3 of 4
- [ ] a model value the type cannot hold (for example `jsNaN` for a `lit` type `1`) still ends `unconfirmed` with a reason
- [ ] `pnpm check` exits 0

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

---
id: T-PS-20
title: "`ts-lean analyze` report lists each confirmed counterexample: the inputs and the real result"
phase: PS
lane: smt
status: in-progress
owner: claude-impl-ps20
claimed_at: 2026-09-30T11:37:55Z
size: S
priority: critical-path
depends_on: [T-PS-12]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/replay-inputs.test.ts"
kpis: [TSL-S8, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-20 — `ts-lean analyze` report lists each confirmed counterexample: the inputs and the real result

> **Status:** `in-progress` · **Size:** S · **Lane:** smt · **Priority:** critical-path
> **Depends on:** [T-PS-12](T-PS-12-wire-spec-annotations.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md)

## Goal

A `REFUTED` entry in the `smt-analyze/1` report carries the replayed input values and the real result, so a user reads the failing input from the report instead of re-deriving it.

## Why

The whole value of a counterexample is the input. Measured 2026-09-30 with the plain command on a booking-overlap function:

```
$ pnpm ts-lean analyze --project tsconfig.json
analyze: 1 functions — 1 REFUTED, 0 BOUNDED, 0 unconfirmed, 0 unknown (394 ms)
```

and the `functions[]` entry:

```json
{ "module": "book.ts", "fn": "overlaps", "verdict": "REFUTED", "depth": 1, "query": "spec",
  "reason": "an ensures clause is violated by the real result", "ms": 394 }
```

It says the function is wrong and not how. The replay already has the answer: `replayCounterexample` returns `args` (`[18,19,17,20]`) and the real result (`false`); `analyzeModule` in `packages/cli/src/commands/analyze.ts` reads `evidence.verdict` and `evidence.reason` and drops the rest. Getting the input today needs a script that calls `solveQueries` and `replayCounterexample` directly.

## Read first

- `packages/cli/src/commands/analyze.ts`: `analyzeModule`, `FunctionVerdict`, the stdout summary
- `packages/smt/src/reify.ts`: `ReplayEvidence` (`args`, `replay`, `verdict`, `reason`)
- spec 010 §5–§6 (report shape); the report is deterministic (no timestamps), keep it so

## Deliverables

- `FunctionVerdict` gains, for `REFUTED` and for `unconfirmed`, an `input` object keyed by parameter name (values as tsl-value JSON, `NaN`/`Infinity` spelled as strings) and a `result` (`actual`, and the `expected` where the ensures is an equality with a lowerable right side, otherwise omitted).
- Stdout: one indented line per refuted function, for example `overlaps  REFUTED  input {aStart: 18, aEnd: 19, bStart: 17, bEnd: 20}  returned false`.
- `reportVersion` bumped to `smt-analyze/2` if any existing consumer keys on the shape (check `packages/cli/test` and `scripts/`); otherwise additive under `/1`.
- Tests: the report for a `score`-style function with a magic-number branch contains the magic number; the report stays byte-identical across two runs.

## Acceptance criteria

- [ ] a refuted function's report entry contains the inputs by parameter name and the real result — `pnpm vitest run packages/cli`
- [ ] two consecutive runs produce byte-identical report files (no solver-model noise: sort keys, and pick the model deterministically or record the replayed one)
- [ ] a value that is not JSON-representable (`NaN`, `Infinity`, `-0` folded) is present and unambiguous
- [ ] `pnpm check` exits 0

## Pitfalls

- Z3 chooses any satisfying model; unconstrained parameters get arbitrary values (`b = 281`, or on other runs `9007192708305536`). Determinism matters for the byte-identical report: record what was replayed, and keep the solver's seed fixed.
- Do not print inputs for `unconfirmed` entries as if they were real bugs; label them "unconfirmed model".

## Out of scope

- Claim levels and the multi-source report (T-PS-07).
- Minimising or "prettifying" the counterexample (a shrinking pass would be a separate task).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · Claude (owner session) · created
- Found while re-running the two examples on `docs/tslean-intro.html` through the plain command after T-PS-10/11/12 merged. Both bugs are found (booking 0.36–0.39 s, magic-number `score` 0.92–0.97 s, three runs each) but the input had to be read with a direct engine call.

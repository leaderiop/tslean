---
id: T-PS-08
title: "`ts-lean analyze` CLI, bench and analyze report"
phase: PS
lane: smt
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T08:47:58Z
size: M
priority: normal
depends_on: [T-PS-04, T-PS-05]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - ".reports/tsl/smt/**"
kpis: [TSL-E5, TSL-C6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-08 — `ts-lean analyze` CLI, bench and analyze report

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-05](T-PS-05-smt-inputs.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

`pnpm ts-lean analyze [--bench]` runs the planner over the corpus and writes `.reports/tsl/smt/analyze.json` (per function: REFUTED/BOUNDED(N)/unknown, times). `--bench` reports the TSL-E5 median on the seeded-bug set.

## Why

KPI-GATES PS rows 2–3 used commands no task delivered (review).

## Read first

- `packages/smt/src/*`

## Deliverables

- the subcommand + report + tests

## Instructions

1. —

## Acceptance criteria

- [ ] `pnpm ts-lean analyze` writes a schema-valid report
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T06:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/cli/src/commands/analyze.ts` — the `ts-lean analyze` subcommand (auto-discovered by the dispatcher): runs `solveQueries` over the corpus (default scope `fixtures/tsconfig.json` apps modules; explicit `--project` analyzes everything it contains), replays every counterexample through `replayCounterexample` (T-PS-04), and writes the schema-valid report `.reports/tsl/smt/analyze.json` (`smt-analyze/1`: per function REFUTED (replay-confirmed on real TypeScript) / unconfirmed (encoder bug, TSL-S8) / BOUNDED(N) / unknown + reason, per-function ms, summary counts, NO timestamps — the content is a pure function of the corpus). Flags: `--bench`, `--project/-p`, `--out/-o`, `--depth`, `--timeout`, `--help` (documents flags + exit codes 0/2). `--bench` runs the TSL-E5 seeded-bug set — the 4 T-P4-07 mutation classes representable as scalar-numeric TSIR (wrong-arithmetic-op, emod-vs-tmod, off-by-one-bound, dropped-negation; string/array/evaluation-order classes need the DRT lane and are declared skipped in the report) — and records per-bug verdict, ms, the confirmed count, and the median false-property → confirmed-counterexample time against the soft 1000 ms target. `packages/cli/test/analyze.test.ts` — 6 child-process tests (help; schema-valid report with summary↔rows agreement; nested --out; refused-project exit 2; bench entries/verdict/median contract; --depth flag). `packages/smt/src/index.ts` — the package's public surface re-exported (runCheck/planQueries/solveQueries/enumerateInputs + the T-PS-04 reify API; previously VERSION-only, which blocked CLI imports). `packages/smt/package.json` — `./reify.ts` subpath export. `packages/cli/src/node-cli.d.ts` — `process.hrtime.bigint` added to the ambient stub.
- Acceptance: `pnpm ts-lean analyze` writes a schema-valid report (validated in tests: reportVersion/depth/summary↔functions agreement; smoke run on a real temp project produced BOUNDED/unknown rows and a replay-confirmed REFUTED via the reified jsInt model); `pnpm check` → exit 0 on the branch (81 files / 565 tests; dod-table 27 rows / 14 modules; axiom gates clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-PS-08-analyze-cli`; bench on the seeded set recorded wrong-arithmetic-op REFUTED (replay-confirmed), off-by-one-bound REFUTED, dropped-negation unconfirmed (real result satisfied the ensures — an encoder-bug finding, exactly TSL-S8's target), emod-vs-tmod unknown (encoder `numMod`/`numFloorDiv` constants undeclared — encode-lane gap recorded with reason).
- Deviations: (1) the bench set covers 4 of T-P4-07's 7 classes — the scalar-representable subset; the rest require DRT-lane value kinds and are declared skipped in the report rather than silently missing. (2) `packages/smt/src/index.ts` + `package.json` are outside `touches` — the CLI cannot import `solveQueries`/`reify` from a VERSION-only package index; the additions are pure re-exports of already-public modules. (3) `packages/cli/src/node-cli.d.ts` +1 ambient declaration (hrtime) — same tiny-stub pattern, needed by the new command only. (4) Encode-lane gaps surfaced by the run (numDiv/numMod/numFloorDiv undeclared → honest `unknown` rows; the dropped-negation unconfirmed) are recorded as findings for the encoder owner, not papered over.
- Open: TSL-E5 median currently exceeds the 1000 ms soft target on this machine (z3 wasm init dominates); the encoder gaps above are the follow-ups. T-PS-EXIT can cite TSL-C6 (bounded share tracked per run) and the bench harness.
- Late additions (same session, before review): (1) `decodeInt` now strips the encoder's `(jsInt N)` wrapper and Z3's `(- N)` negative shape — found because the first real-model replay threw EncoderBug on every num input (the merged T-PS-04 tests used bare-integer fixtures and missed it); regression tests added. This amends merged T-PS-04 behavior — reviewer attention flagged. (2) `tslToJs` wired into the replay evidence detail. (3) Bench/analyze vitest timeouts raised (four in-process Z3 solves exceed the 5 s default; flake observed in the full battery).
- Next: T-PS-EXIT unblocked.

---
id: T-PS-21
title: "`analyze --bench` labels an entry BOUNDED only when every query of it is bounded"
phase: PS
lane: smt
status: review
owner: claude-impl-ps21
claimed_at: 2026-09-30T10:59:46Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
kpis: [TSL-E5]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-21 — `analyze --bench` labels an entry BOUNDED only when every query of it is bounded

> **Filed by:** claude-reviewer-ps19 (review of T-PS-19), 2026-09-30.

## Goal

A bench entry of `ts-lean analyze --bench` is `BOUNDED` only when every query the driver answered for it is `bounded`; an entry with an `unknown` query (timeout, solver error, undecided, reachable escape) is `unknown` with that query's reason, and an entry with a `no-fail` counterexample is not `BOUNDED`.

## Why

`runAnalyze` (`packages/cli/src/commands/analyze.ts`, bench loop) decides an entry's label with `solved.find(spec counterexample)` first, then `solved.some((s) => s.kind === "bounded")` → `"BOUNDED"`. So a seeded bug whose `spec` query answers `unknown` (e.g. a solver timeout under load) while its `no-fail` query is bounded is reported `BOUNDED`, and a `no-fail` counterexample beside a bounded `spec` is ignored. ADR-EL-015 / `solve.ts` promise that BOUNDED never comes from a timeout, `unknown` or an error. The per-function verdicts of `analyzeModule` are per query and not affected; `confirmedCount`/`medianMs` count only `REFUTED`, so the KPI figure is not inflated, but the entry label is a false BOUNDED.

## Read first
- `packages/cli/src/commands/analyze.ts` (bench loop in `runAnalyze`; `analyzeModule` for the per-query mapping)
- `packages/smt/src/solve.ts` (result contract at the top)
- `packages/cli/test/analyze.test.ts` (bench assertions)

## Deliverables
- `analyze.ts`: bench label `BOUNDED` iff every solved query is `bounded`; otherwise `unknown` with the first `unknown` reason; a `no-fail` counterexample is reported (replayed like the per-function path, or `unconfirmed` with a reason), never folded into `BOUNDED`.
- A test that fails on today's code: a bench-shaped call where `spec` is `unknown` and `no-fail` is `bounded` must not be `BOUNDED` (factor the label decision into a pure function over `SolvedQuery[]` and test it directly).

## Acceptance criteria
- [x] the new test fails before the change and passes after — `pnpm vitest run packages/cli/test/analyze.test.ts`
- [x] the existing bench entries are unchanged — same test file
- [x] `pnpm check` exits 0

## Pitfalls
- Do not change `confirmedCount`/`medianMs` semantics (TSL-E5 soft KPI).

## Out of scope
- The per-function `analyzeModule` verdicts (already per query).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T11:40Z · claude-impl-ps21 · claimed → review
- Did: `packages/cli/src/commands/analyze.ts` — new exported pure `aggregateVerdict(parts)` (weakest claim the queries support: REFUTED if one query is replay-confirmed — an existential claim one query establishes; BOUNDED only when EVERY query is bounded and there is at least one, depth = smallest; otherwise the first `unconfirmed`, else the first `unknown`, with that query's name and reason; no query → `unknown` "no query planned …") and `benchEntryVerdict(solved, replay)` (decides `spec` first, stops at a REFUTED — later counterexamples are not replayed, so an entry's time is still false-property → confirmed-counterexample — replays a `no-fail` counterexample instead of folding it, then aggregates). The bench loop and `analyzeModule` share one per-query mapping (`queryVerdict`). Bench entries gain `query` (the deciding query). `confirmedCount`/`medianMs` count `REFUTED` entries whose query is `spec` — the same set as before (a `no-fail` REFUTED could not label an entry before; it is not the seeded bug).
- Audit of other aggregation sites (same bug class, fixed here): the `summary` counted per-QUERY rows as functions: a function with a bounded `spec` and a confirmed `no-fail` counted as one BOUNDED of two "functions" (TSL-C6 "bounded share of analyzed functions" 50 % for a function with a real failing input), `totalMs` added a function's time once per query row, and a function with no planned query (no `//@ ensures`, non-number result) had no row and left the TSL-C6 denominator. Now `summary.functions/refuted/unconfirmed/bounded/unknown` are per function via `aggregateVerdict`, `summary.queries` = row count (new key), `totalMs` counts each function once, and a no-query function gets one `unknown` row with the reason. Rows stay per query, in the smt-analyze/1 key order; help text documents the rule. Audited, no bug: `solve.ts` (per query; timeout/error/unknown never bounded), `verify.ts` (verdict `pass` iff EVERY step passes; per-declaration line prints `N PROVEN / M theorems`; `declarationsWithProvenTheorems` is an honestly named existential), `scripts/*-pack.mjs` (`allProven` uses `every`; counts are per item), `tsl-census`/`extract` (per-outcome counts). No golden, digest or spec change (the analyze report is untracked and not specified in spec/): no CCR.
- Acceptance: new tests fail before, pass after — red check: the new file run against the old rules (bench: spec cex else ANY bounded → BOUNDED; summary per row; no-query functions dropped) → 4 failed / 15 passed (the CLI summary test and three bench-verdict tests: spec unknown + no-fail bounded, spec bounded + no-fail unknown, spec bounded + no-fail counterexample); current code → `pnpm vitest run packages/cli/test/analyze.test.ts` 19/19. Existing bench entries unchanged: all four `REFUTED` via `spec`, `confirmedCount` 4 (asserted). `pnpm check` in the worktree → exit 0 (155 files / 4182 tests + 7). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → OK.
- Evidence: commits dd4b1d32, d8cd6899 on `tsl/T-PS-21-bench-bounded-label`; probe (scratch): per-query bench answers are spec cex (exact) + no-fail cex for all four bugs.
- Deviations: `touches` narrowed from `packages/cli/test/**` to `packages/cli/test/analyze.test.ts` (check-plan flagged overlap with T-P2-43's verify/extract tests). The summary fix goes beyond the bench label; it is the same false-aggregation defect (task brief: audit and fix every such site).
- Open: none.
- Next: reviewer re-runs the red check by restoring the old bench rule in `benchEntryVerdict` and row-based summary counts.

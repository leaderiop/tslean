---
id: T-PS-21
title: "`analyze --bench` labels an entry BOUNDED only when every query of it is bounded"
phase: PS
lane: smt
status: claimed
owner: claude-impl-ps21
claimed_at: 2026-09-30T10:59:46Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/**"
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
- [ ] the new test fails before the change and passes after — `pnpm vitest run packages/cli/test/analyze.test.ts`
- [ ] the existing bench entries are unchanged — same test file
- [ ] `pnpm check` exits 0

## Pitfalls
- Do not change `confirmedCount`/`medianMs` semantics (TSL-E5 soft KPI).

## Out of scope
- The per-function `analyzeModule` verdicts (already per query).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

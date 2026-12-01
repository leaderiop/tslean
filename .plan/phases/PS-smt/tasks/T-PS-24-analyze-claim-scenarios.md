---
id: T-PS-24
title: "Acceptance scenarios for the analyze claim levels (BEH-EL-011) and the report refusal (BEH-EL-010)"
phase: PS
lane: smt
status: claimed
owner: wf17-impl-T-PS-24
claimed_at: 2026-12-01T01:35:52Z
size: M
priority: normal
depends_on: [T-PS-09]
human_gate: null
touches:
  - "features/ts_lean_analyze.feature"
  - "features/ts_lean_analyze.steps.test.ts"
  - "features/step-definitions/AnalyzeSteps.ts"
  - "features/README.md"
  - "fixtures/apps/analyze-claims/**"
  - "fixtures/README.md"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-257
---

# T-PS-24 — Acceptance scenarios for the analyze claim levels and the report refusal

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-09](T-PS-09-ps09-normative.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)
> **Found by:** the T-PS-09 review (wf14-rev-T-PS-09, 2026-11-30, finding 1), filed by wf14-impl-T-PS-09 (PROTOCOL §6 step 5).

## Goal

The user-visible half of ADR-EL-015 that `ts-lean verify` does not cover has @REQ-EL acceptance scenarios executed against the real CLI: what `ts-lean analyze` reports for a counterexample, an `unsat` answer and a timeout or `unknown`, and `ts-lean report`'s refusal of a document whose recorded level the judges do not re-derive.

## Why

Harness CC-P3 (template T-5) accepts an ADR only when its behavior, invariant **and** scenario have landed. T-PS-09 landed BEH-EL-010..012 and INV-EL-011/012, but the only scenarios are REQ-EL-012 BDD-S41/S43/S45 (`features/ts_lean_verify.feature`), which cover BEH-EL-012 (PROVEN/UNPROVEN from `ts-lean verify`). BEH-EL-011 and the analyze/report half of BEH-EL-010 are enforced by unit and CLI tests and check-step 90, but have no scenario. T-PS-EXIT's acceptance does not re-check this, so without this task ADR-EL-015 would be flipped without its scenario.

## Read first

- `spec/behaviors/003-claim-levels.md` (BEH-EL-010, BEH-EL-011), `spec/invariants.md` INV-EL-011/012
- `packages/cli/src/claims.ts` (`judgeSpec`, `judgeFidelity`), `packages/cli/src/commands/analyze.ts` (`queryEvidence`, `claimInvariants` at the write), `packages/cli/src/commands/report.ts` (the refusal)
- `features/ts_lean_verify.feature` + `features/step-definitions/VerifySteps.ts` (the CLI-driven scenario pattern, REQ-EL-012)
- `features/README.md` (conventions, the execution-state table), `.harness/20-appendices/templates.md` T-5
- `packages/cli/test/analyze.test.ts`, `packages/smt/test/replay-rules.test.ts` (how the existing tests reach each outcome)

## Deliverables

- `features/ts_lean_analyze.feature` (next free BDD-F and BDD-S ids, a new REQ-EL id registered as REQ-EL-012 was in CCR-EL-172) with `@REQ-EL` scenarios for at least:
  1. a counterexample the replay on the real TypeScript confirms is REFUTED, with its witness;
  2. a counterexample the replay does not confirm is `unconfirmed` with its reason, never REFUTED and never BOUNDED;
  3. a spec whose every planned query is `unsat` is BOUNDED(N) at the smallest depth;
  4. a solver timeout or `unknown` answer stays `unknown` with its reason;
  5. `ts-lean report` (or `analyze`) refuses to write a document whose recorded level the judges do not re-derive (BEH-EL-010).
- the steps file and step definitions, driving the real `ts-lean analyze` / `ts-lean report` CLI (Z3 at `/usr/bin/z3`); fixtures under `fixtures/apps/analyze-claims/` with provenance rows.
- citations: BEH-EL-011 and BEH-EL-010 in EL-BEH-003 name the new scenarios (replacing the "T-PS-24" pointer T-PS-09 left there), INV-EL-011/012 **Enforcement** name them, `spec/traceability.md` §2/§4 rows; a CCR row.

## Instructions

1. Reserve a CCR in the claim commit (PROTOCOL §8).
2. Reach each outcome through the CLI, not by calling the judges directly. If an outcome cannot be produced deterministically through the CLI (e.g. a solver timeout), use a documented, deterministic CLI knob (a tiny timeout on a query that needs more), and record why in the feature's comment; never a scenario that can flake under load.
3. Register the feature in `features/README.md` (execution-state table, change history).

## Acceptance criteria

- [ ] `pnpm vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, every new scenario executes (none `@skip`)
- [ ] mutation: making `judgeSpec` return REFUTED for an unconfirmed replay, or BOUNDED for an `unknown` query, fails a scenario
- [ ] spec gates (`check-registries`, `check-links`, `check-ccr`) exit 0; BEH-EL-010/011, INV-EL-011/012 and traceability cite the scenarios
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A timeout scenario that depends on machine speed flakes under load (PROTOCOL §11.10). Prefer an input that makes the outcome independent of time.
- Read TSL-S8 style counts from `summary.queries.unconfirmed`, not `summary.unconfirmed` (T-PS-21).

## Out of scope

- The ADR-EL-015 flip (T-PS-EXIT). The TESTED/ASSUMED levels of the combined report (CLAIM epic).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

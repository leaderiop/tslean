---
id: T-P3-13
title: "A dedicated TSIR assumption kind for declared exact boundaries (`//@ exact <param>`), recorded today as `cast`"
phase: P3
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P3-11, T-P0-59, T-CLAIM-07]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/specs.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-13 — A dedicated assumption kind for declared exact boundaries

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md) (the `//@ exact` scanner), [T-P0-59](../../P0-front-end/tasks/T-P0-59-tsir-0-1-version.md) (the `tsir/0.1` spelling and the consumers' accepted ranges)

## Goal

T-P3-11 scans `//@ exact <param>` (EL-COMP-007 §6) and records each declared boundary on the module as `a:exact.<fn>.<param>` with the existing kind **`cast`**: the TSIR kinds (EL-COMP-005 §7: `cast`, `nonNull`, `any`, `tsIgnore`, `external`, `numberInput`, `realm`, `compilerOption`) have no better fit, and adding a kind would have touched `packages/tsir` while T-P0-59 held it. A report that groups assumptions by kind then lists an exact boundary among the casts. Add a kind `exact` (an additive change: EL-COMP-005 §8 under the `tsir/0.1` policy the owner chose on 2026-09-30), emit it from `collectExactBoundaries`, and list the boundaries separately in `ts-lean analyze` / the report.

## Acceptance criteria

- [ ] `Assumption.k` admits `exact`; the schema, EL-COMP-005 §7 marker list and `packages/tsir/test/sample.tsir.json` change as one unit (the TSIR suite's marker check passes)
- [ ] `a:exact.<fn>.<param>` carries `k: "exact"`; `ownership-exact.test.ts` pins it
- [ ] the TSIR spelling follows EL-COMP-005 §8 as amended by T-P0-59; goldens regenerated (no corpus module carries `//@ exact` today, so only a version literal may move)
- [ ] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:00Z · omp-own-311 · (new) → todo
- Filed by T-P3-11: the `//@ exact` boundary is recorded as a `cast` assumption for want of a kind (T-P0-59 held `packages/tsir` when T-P3-11 ran).

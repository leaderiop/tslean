---
id: T-P3-11
title: "Enforce R-Exact (TSL-E305) in extraction once H-12 decides simplify/withStoredReceipt"
phase: P3
lane: front
status: needs-human
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P3-08]
human_gate: H-12
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "fixtures/apps/simplify-policy.ts"
  - "fixtures/apps/payment-service.ts"
  - "fixtures/README.md"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-11 — Enforce R-Exact in extraction

> **Status:** `needs-human` (H-12) · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md) (the passes are wired; R-Exact is computed, not enforced)

## Goal

T-P3-08 runs the exactness analysis on every extraction and reports its findings (`ExtractResult.exactnessFindings`); the option `enforceExactness` turns them into `TSL-E305` refusals and is off by default. On `fixtures/apps` enforcement refuses exactly `simplify-policy#simplify` and `payment-service#withStoredReceipt`, and `simplify` is the subject of 25 merged theorems. H-12 decides between (a) enforcing and dropping them, (b) a sixth realm assumption that admits a first-position spread over a non-exact value, and (c) rewriting the input. This task carries the decision out.

## Deliverables

- per H-12: (a) `enforceExactness` on by default, the 25 theorems of `proof/TsLeanProofs/SimplifyPolicy.lean` removed with a record of each; or (b) spec 007 §6/§10 amended (CCR), `exact.ts` admits the first-position spread under the named assumption (a `realm` assumption in every report), enforcement on; or (c) the fixture rewritten (provenance row), the theorems ported with pp.all before/after, enforcement on;
- the `//@ exact <param>` annotation scanner (the analysis option `exactParamNames` exists; `specs.ts` scans `//@ requires`/`ensures` only), with the ASSUMED boundary recorded as an assumption;
- the corpus test of `ownership-integration.test.ts` updated to the decided list (it pins the two findings today).

## Acceptance criteria

- [ ] `enforceExactness` is the default (or the option removed) and the census records every changed declaration
- [ ] merged proofs build unchanged or adapted per the decision, `#print axioms` unchanged
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

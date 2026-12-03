---
id: T-P3-17
title: "External contracts: a `modifies`/`captures` clause on the TSIR external record, read by R-External and the backward function"
phase: P3
lane: front
status: in-progress
owner: wf39-impl-T-P3-17
claimed_at: 2026-12-03T15:09:02Z
size: M
priority: normal
depends_on: [T-P3-10]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/schema.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/generate-sample.mjs"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/**"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
ccr: CCR-EL-285
evidence: []
---

# T-P3-17 — External contracts feed R-External and the backward function

## Goal

An external whose contract declares which argument places it may write (`modifies`) and retain (`captures`) is judged by that contract: a call that hands it a value at a place its contract does not name is accepted by R-External, and a declared `modifies` place is carried like a backward callee's written parameter (written back at the call site) instead of being refused.

## Why

Spec 007 §9 R-External states the precondition on the external's contract record, but the TSIR external record (`TsirExternal`, `packages/tsir/src/schema.ts`) has no contract field and the library registry entry none either, so T-P3-10 enforces R-External with every external uncontracted (`TSL-E309` on any non-fresh writable operand). T-P3-10's Deliverable 1, second half ("contracted `modifies` clauses feed the backward function"), needs that field; editing `schema.ts` is PROTOCOL §7 exception (a), so it was filed here (T-P3-10 handoff, 2026-12-02) rather than done there.

## Read first
- `spec/components/007-ownership-tier1.md` §9 R-External (the T-P3-10 enforcement paragraph) and §13 (backward functions, CCR-EL-216)
- `spec/components/005-tsir-v0.md` §2 (the external record)
- `packages/front/src/ownership/external.ts` (`externalHandOffViolations`, case 1)
- `packages/front/src/registry/index.ts` (`LibraryModelEntry`)

## Deliverables
- a `contract` field on `TsirExternal` (`modifies`, `captures`: argument positions), with a schema version bump and its migration, and on the registry entry that produces it;
- R-External case 1 reads it: an operand at a position the contract neither `modifies` nor `captures` is not refused; a `captures` position stays refused unless the operand is uniquely owned;
- a `modifies` position is carried as a written place of the call (the backward write-back), or refused with a registered code where the translator cannot carry it;
- tests for each, and spec 005/007 text.

## Acceptance criteria
- [ ] a contracted external with `modifies: []` handed a parameter record is extracted; the same external uncontracted is `TSL-E309` — `npx vitest run packages/front/test/external-and-callback-mutation.test.ts`
- [ ] a `modifies` position either agrees with Node in real Lean (written back) or is refused with a registered code
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `readonly` in a declaration file is not a contract (spec 007 §2): only an explicit contract clause is.
- A schema change is §7 exception (a): the implementer runs the full check once.

## Out of scope
- Non-ES receivers (T-P3-10 decided: refused as unmodelled).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf34-impl-T-P3-10 · filed (PROTOCOL §6 step 5)
- Filed from T-P3-10: Deliverable 1's second half needs a TSIR schema field (§7 exception (a)); the orchestrator directed filing it instead of editing `schema.ts` in T-P3-10.

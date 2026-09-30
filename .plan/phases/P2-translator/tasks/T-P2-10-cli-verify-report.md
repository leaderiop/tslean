---
id: T-P2-10
title: "`ts-lean translate` / `verify` commands and the tsl-report/0 skeleton"
phase: P2
lane: evidence
status: in-progress
owner: omp-drt-cli
claimed_at: 2026-09-30T16:20Z
size: M
priority: normal
depends_on: [T-P2-09, T-P2-08]
human_gate: null
touches:
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.json"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - ".plan/phases/P2-translator/tasks/T-P2-43-verify-any-project.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S4, TSL-S5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-166
---

# T-P2-10 — `ts-lean translate` / `verify` commands and the tsl-report/0 skeleton

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md), [T-P2-08](T-P2-08-source-maps.md)
> **Unblocks:** [T-P2-12](T-P2-12-census-e2e-bdd.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md)

## Goal

`ts-lean translate` writes the Lean workspace from TSIR. `ts-lean verify --gate` runs extract → translate → `lake build` → the axiom audit → theorem status, and emits `report.json` (`tsl-report/0`: per theorem PROVEN/failing with axioms, the assumption register, source-mapped failures) plus a short text summary. Exit codes gate CI.

## Why

PRD §58/§113: the verification report and source-level failure messages. It's also the anchor for claim levels (PS-07) and DRT results (P4).

## Read first

- `src/report.ts`, `spec/scripts/verification-report.ts` (the el-report/0 shape to evolve)
- [ARCHITECTURE §6 claim levels](../../../ARCHITECTURE.md)

## Deliverables

- the CLI subcommands + tests
- `spec/components/013-tsl-report.md` (schema; the PROVEN/ASSUMED levels now, the rest reserved) + a CCR row

## Instructions

1. Theorem discovery: the theorems in `proof/TsLeanProofs/**` (by namespace); status via `lake build` + `#print axioms` per theorem (reuse `check-lean-axioms.mjs`).

## Acceptance criteria

- [ ] `pnpm ts-lean verify --gate` on the corpus exits 0 and writes a schema-valid `report.json`
- [ ] a deliberately broken proof (scratch) makes it exit non-zero with the TS source line in the message
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never print PROVEN for a theorem whose axioms include `sorryAx`.

## Out of scope

- BOUNDED/TESTED levels (PS-07, P4)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T14:00Z · omp-own-311 · (note, status unchanged)
- From T-P3-11 (CCR-EL-162, H-12 option b): extraction now records, per declaration, a located reliance on the sixth realm assumption ("declared properties are own, enumerable data properties", EL-COMP-007 §10): `ExtractResult.realmReliances` (`decl`, `assumption: "a:realm.6"`, `id: "a:realm.6.<name>.<n>"`, `span`, `note`), the same entries as `realm` assumptions in the declaration's TSIR module, and `fixtures/golden/tsir/manifest.json` `realmReliances`. The report this task writes must list them per declaration, and mark every theorem about such a declaration as holding under that assumption (on the corpus: `simplify-policy#simplify`, the subject of 25 theorems in `proof/TsLeanProofs/SimplifyPolicy.lean`, and `payment-service#withStoredReceipt`, which has none). Declared exact boundaries (`//@ exact <param>`) are module assumptions `a:exact.<fn>.<param>` (kind `cast` until T-P3-13).


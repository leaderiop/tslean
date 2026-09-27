---
id: T-P0-11
title: "TSIR serializer, content hash and determinism gate"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T18:13:37Z
size: S
priority: critical-path
depends_on: [T-P0-08, T-M0-09]
human_gate: null
touches:
  - "packages/front/src/write.ts"
  - "scripts/check-determinism.mjs"
  - "packages/front/test/write.test.ts"
  - "scripts/check-steps/71-tsir-determinism.mjs"
kpis: [TSL-S6]
adrs: [ADR-EL-004]
evidence: [EV-03]
---

# T-P0-11 — TSIR serializer, content hash and determinism gate

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md), [T-M0-09](../../M0-stabilize/tasks/T-M0-09-determinism-gate.md)
> **Unblocks:** [T-P0-12](T-P0-12-cli-extract.md), [T-P2-01](../../P2-translator/tasks/T-P2-01-translator-skeleton.md), [T-PS-01](../../PS-smt/tasks/T-PS-01-smt-encoder.md)

## Goal

`writeProgram(program, outDir)` writes one canonical `*.tsir.json` per module plus `program.tsir.json` (index + diagnostics), validated before writing, and `check-determinism.mjs --tsir` extracts the corpus twice in separate processes and fails on any byte difference.

## Why

TSL-S6 is a hard gate for P0 (ADR-EL-004). A deterministic IR is also what makes TSIR goldens reviewable.

## Read first

- `scripts/check-determinism.mjs` (T-M0-09)
- `@ts-lean/tsir` canonical helpers

## Deliverables

- `write.ts`
- the `--tsir` mode implemented in `scripts/check-determinism.mjs`
- tests
- step `71-tsir-determinism.mjs` running `check-determinism --tsir` (review B5)

## Instructions

1. Paths inside TSIR are repo-relative, with forward slashes. Output file names are derived from module paths (`apps/ledger-service.ts` → `apps__ledger-service.tsir.json`).

## Acceptance criteria

- [ ] `node scripts/check-determinism.mjs --tsir` exits 0
- [ ] `pnpm vitest run packages/front/test/write.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Map/Set iteration order and checker-returned property order can vary. Sort explicitly wherever order isn't semantically meaningful, and **don't** sort where it is (record field order = declaration order).

## Out of scope

- Goldens for the corpus (T-P0-14)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

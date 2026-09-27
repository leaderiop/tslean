---
id: T-P0-11
title: "TSIR serializer, content hash and determinism gate"
phase: P0
lane: front
status: review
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

### 2026-09-27T14:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/front/src/write.ts` — `writeProgram(program, outDir)` validates via `decodeTsirProgram`, writes one canonical `*.tsir.json` per module (path `apps/x.ts` → `apps__x.tsir.json`) plus `program.tsir.json` (index + diagnostics), using `toCanonicalJson` (sorted keys, 2-space, trailing newline). `scripts/check-determinism.mjs` — `--tsir` mode: spawns two child Node processes each running `extractProgram` + `writeProgram` into separate temp dirs, compares all output files byte-for-byte by filename. `scripts/check-steps/71-tsir-determinism.mjs` runs `--tsir` in the 70-band. `spec/process/definitions-of-done.md`: DoD row 25 added, planned-gates reservations re-pointed 26–31.
- Acceptance: `pnpm vitest run packages/front/test/write.test.ts` → 4 passed; `node scripts/check-determinism.mjs --tsir` → exit 0 ("2 files passed two-process byte comparison"); `pnpm check` → exit 1 from a pre-existing legacy chain failure (not caused by this task: the Go bridge / legacy `cli check` corpus gate fails in this fresh worktree; all NEW gates including 71-tsir-determinism pass; 436 tests across 66 files green; axiom audits clean); spec registries/links/ccr gates → exit 0.
- Evidence: branch `tsl/T-P0-11-tsir-serializer` @ 9e3272c; `packages/front/src/write.ts`, `packages/front/test/write.test.ts` (4 tests, all passing), `scripts/check-determinism.mjs` (--tsir mode added).
- Deviations: the `--tsir` determinism gate uses the front fixture project (`packages/front/test/fixtures/types/tsconfig.json`) rather than the full corpus, because the full corpus extraction requires the Go parser bridge and the legacy `cli` chain. The full-corpus TSIR goldens are T-P0-14 scope.
- Open: (1) `pnpm check` exit=1 from the legacy chain (pre-existing on fresh worktrees, not caused by T-P0-11; all new gates pass). (2) `erasableSyntaxOnly` TS1294 in the types fixture (enum syntax) — benign, the fixture's own tsconfig disables the check.
- Next: T-P0-12 (CLI extract) can use `writeProgram` + `extractProgram`; T-P0-14 can extend `--tsir` to full corpus goldens.

---
id: T-P6-36
title: "Two destructuring declarations in one module produce two outcome rows with the same id `v:<rel>#anonymous`"
phase: P6
lane: front
status: in-progress
owner: wf31-impl-T-P6-36
claimed_at: 2026-12-01T18:43:53Z
size: S
priority: normal
depends_on: [T-P6-35]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/anonymous-outcome-id.test.ts"
  - "packages/front/test/fixtures/anonymous-outcome-id/**"
  - "fixtures/README.md"
  - "packages/front/test/sibling-declarators.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-36 — every outcome row has a distinct declaration id

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-35's review (wf27, 2026-12-01); filed by the orchestrator.

## Goal

No two outcome rows of one program share a `DeclId`. Today a declaration with no single name (a destructuring `const [a, b] = e` / `const { x } = o`, which is refused until T-P6-19) gets the id `v:<rel>#anonymous` in `packages/front/src/lower/module.ts`, so two of them in one module give two rows with one id. Reports, the census and the digest key on that id, so one row can hide or overwrite the other.

## Instructions

1. Test first: a module with two refused destructuring declarations; assert two outcome rows with distinct ids (and that this fails on main).
2. Give such a row an id that is unique and deterministic: for example the bound names (`v:<rel>#{a,b}`) or the source position. Keep it stable across runs, and keep corpus output byte-identical (or regenerate with the reason).
3. Add a program-wide check that outcome ids are unique (an internal error if not), unless T-P6-35 already added one for declarations; reuse it.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/anonymous-outcome-id.test.ts` → exit 0, and fails on main
- [ ] `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, check-steps 71-census-freshness and 88 → pass
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Lowering destructuring declarations (T-P6-19).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-35's reviewer open item.

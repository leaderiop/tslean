---
id: T-P2-08
title: "Source maps: Lean declaration ↔ TS span"
phase: P2
lane: translate
status: claimed
owner: omp-translate-08
claimed_at: 2026-09-29T09:00:00Z
size: S
priority: normal
depends_on: [T-P2-06]
human_gate: null
touches:
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-143
---

# T-P2-08 — Source maps: Lean declaration ↔ TS span

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-06](T-P2-06-emit-functions.md)
> **Unblocks:** [T-P2-10](T-P2-10-cli-verify-report.md)

## Goal

Every generated Lean declaration has an entry `{ lean: <fully qualified name>, ts: SourceSpan, tsirId }` in `<Module>/SourceMap.json`, so proof failures and reports point at TS source lines.

## Why

PRD §113: failures must surface the source-level reason. The legacy pipeline has source maps (spec/components/004). Carry the concept forward.

## Read first

- `spec/components/004-source-maps.md`
- `spec/scripts/check-source-maps.mjs`

## Deliverables

- `sourcemap.ts` + tests
- 004 updated with a 'ts-lean' section + a CCR row

## Instructions

1. Determinism: sort entries by Lean name.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/sourcemap.test.ts` passes
- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Spans must be the TSIR spans (UTF-16), not recomputed.

## Out of scope

- Report rendering (T-P2-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

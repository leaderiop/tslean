---
id: T-P6-59
title: "Per-library realm-reliance column (follow-up to T-P6-33): the census and the `ts-lean verify` summary count extracted declarations with located realm.6/7/8 reliances, next to the score; the TSL-C3 definition and threshold are unchanged"
phase: P6
lane: evidence
status: in-progress
owner: wf121-impl-T-P6-59
claimed_at: 2026-12-21T22:56Z
size: S
priority: normal
depends_on: [T-P6-33, T-P6-52, T-P6-54]
human_gate: null
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/census-generality.test.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-353
---

# T-P6-59 — Per-library realm-reliance column

> **Status:** `in-progress` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P6-33](T-P6-33-tsl-c3-counting-definition.md) (the one counting definition), [T-P6-52](T-P6-52-date-objects-realm-7.md) and [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md) (the realm.7/8 reliances exist)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

TSL-C3 stays honest: the generality census and the `ts-lean verify` summary report, per library, how many extracted declarations rest on located realm.6, realm.7 or realm.8 reliances (`a:realm.6.<name>.<n>`, `a:realm.7.<name>.<n>`, `a:realm.8.<name>.<n>`), next to the score.

## Why

D-17: every report, including semver and zod, gains two module-wide assumptions; claims and census must cite the located entries, not the global block. TSL-C3's definition and threshold do not move (H-15), and no facade or clock model may be added to raise it.

## Acceptance criteria

- [ ] the census table has the per-library column, computed by the T-P6-33 shared definition, and `verify`'s summary prints the same figure — `npx vitest run tests/census-generality.test.ts packages/cli/test/verify.test.ts` → exit 0
- [ ] the TSL-C3 figure of every library is byte-identical before and after (the column adds, never changes, the score)
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Count declarations, not reliances: a declaration with three located realm.7 reliances counts once per realm and once in the total.

## Out of scope

- Any change to the TSL-C3 definition or threshold (H-15).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

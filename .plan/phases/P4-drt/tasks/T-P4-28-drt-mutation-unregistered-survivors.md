---
id: T-P4-28
title: "The full DRT mutation run exits 0 on main again: kill or register the 7 unregistered survivors"
phase: P4
lane: drt
status: claimed
owner: wf90-impl-T-P4-28
claimed_at: "2026-12-16T05:24:22Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - ".reports/tsl/drt/mutation.json"
  - "tests/drt-mutation-survivors*.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-28 — Unregistered DRT mutation survivors on main

## Goal
`node scripts/drt-mutation.mjs` (the full run) exits 0 on main: each of the 7 survivors below is killed by a DRT input that tells the mutant apart from the original, or registered in `EQUIVALENT` with its argument.

## Why
The T-P2-139 reviewer (wave 85, 2026-12-16) found that the full run exits 1 on main. Each survivor reproduces on base 1541df812 without T-P2-139:
- `apps/group-by-head.ts#groupByHead`: `const+1:1`, `const-1:1`, `if-negate:1`
- `apps/json-parse.ts#entryCount`: `drop-right-and:0`
- `apps/json-parse.ts#scoreOf`: `const+1:0`, `const-1:0`
- `apps/number-guard-erasure.ts#isBoundedValue`: `drop-left-and:0`

PROTOCOL §9 has reviewers sample the DRT mutation run. A red full run hides new survivors.

## Read first
- `scripts/drt-mutation.mjs`: the header comment on survivors, `stillborn` and `EQUIVALENT` (around lines 70–90 and 221).
- The three app fixtures under `fixtures/apps/`.
- `git log` of those fixtures and of `packages/drt/src/arbitrary.ts` since the last green full run, to find what changed.

## Deliverables
1. For each survivor, either:
   - **(a) kill:** a generator or input change that reaches the distinguishing case, preferred; or
   - **(b) register:** an `EQUIVALENT` entry with a short argument about this corpus, for example the guard is unreachable for every value of the declared type.

   No blanket entries.
2. Regenerate `.reports/tsl/drt/mutation.json`.
3. A test that pins each kill, or that each `EQUIVALENT` claim is still needed (the existing stale-claim seam).

## Acceptance criteria
- [ ] `node scripts/drt-mutation.mjs` exits 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- An `EQUIVALENT` entry is an argument about the code. If a short counter-input exists, the mutant is not equivalent.
- Changing the fixtures themselves changes what is being tested. Prefer generators and inputs.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 orchestrator: filed
- Filed from the T-P2-139 reviewer finding (wave 85).

---
id: T-P6-01
title: "Select and vendor the generality corpus"
phase: P6
lane: process
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T09:52:25Z
size: M
priority: normal
depends_on: [T-M0-03]
human_gate: H-4
touches:
  - "fixtures/generality/**"
  - "scripts/fetch-generality.sh"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-01 — Select and vendor the generality corpus

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal · Human gate: **H-4** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-M0-03](../../M0-stabilize/tasks/T-M0-03-license.md)
> **Unblocks:** [T-P6-02](T-P6-02-generality-census.md)

## Goal

Three OSS TS libraries chosen by the human (H-4) are vendored at pinned commits under `fixtures/generality/<name>@<sha>/` via a reproducible fetch script, with license notices and a `tsconfig.json` each that type-checks under the ts-lean required options.

## Why

TSL-C3: generality has to be measured on code not written for the verifier (the same principle as the qadi pilot, `.research/09`). Run it as early as H-4 allows (it depends only on the license), so C3 baselines exist at P0/P2/P4 as `.research/09` specifies (review gate consistency).

## Read first

- [DECISIONS-NEEDED H-4](../../../DECISIONS-NEEDED.md)

## Deliverables

- the fetch script (pinned SHAs, checksum verification)
- the vendored sources + notices
- tsconfigs + provenance rows

## Instructions

1. Prefer libraries with pure logic, few dependencies and an existing test suite (useful as extra DRT oracles).

## Acceptance criteria

- [ ] `sh scripts/fetch-generality.sh --verify` exits 0
- [ ] each library passes `tsc --noEmit` under its tsconfig
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick the libraries yourself (H-4).

## Out of scope

- Running the census (T-P6-02)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

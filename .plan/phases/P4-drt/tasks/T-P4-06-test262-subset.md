---
id: T-P4-06
title: "Curated test262 subset for the built-in models"
phase: P4
lane: drt
status: in-progress
owner: wf38-impl-T-P4-06
claimed_at: "2026-12-03T01:22:48Z"
size: M
priority: normal
depends_on: [T-P4-05, T-M0-03]
human_gate: H-1
touches:
  - "scripts/test262-subset.mjs"
  - "fixtures/test262/**"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-S7]
adrs: []
evidence: []
---

# T-P4-06 — Curated test262 subset for the built-in models

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal · Human gate: **H-1** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md))
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md), [T-M0-03](../../M0-stabilize/tasks/T-M0-03-license.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md)

## Goal

A small, curated, license-noticed subset of test262 (≈ 100–300 tests for String.prototype slice/substring/indexOf/includes/startsWith/endsWith/split/trim/repeat/padStart, Array.prototype includes/indexOf/slice/concat/join/sort/at, Number predicates) is re-expressed as input/expected pairs and run against the Lean built-in models.

## Why

test262 is the official ECMAScript conformance suite. Full test262 relies on harness features we refuse (descriptors, Proxies, realms: review R-11), so a curated subset is the realistic, strong external oracle (TSL-S7).

## Read first

- test262 repository layout (`test/built-ins/String/prototype/…`)
- [DECISIONS-NEEDED H-1](../../../DECISIONS-NEEDED.md) (license must be settled)

## Deliverables

- an extraction script (from a pinned test262 commit) + committed pairs + third-party notices
- the runner reporting the pass rate

## Instructions

1. Pin the test262 commit SHA in the script and the notices file.

## Acceptance criteria

- [ ] `node scripts/test262-subset.mjs` reports ≥ 98 % (TSL-S7 target) and lists each failure with a reason
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Many tests check `TypeError` on non-coercible `this` values, which is irrelevant to typed TS. Exclude them with a documented filter, not ad hoc.

## Out of scope

- Full test262

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

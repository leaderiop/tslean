---
id: T-PS-23
title: "specs-wiring SIGKILL test races the spec directory's owner.json under load (reads an empty file): wait for the owner file, not the directory"
phase: PS
lane: smt
status: in-progress
owner: wf9-impl-T-PS-23
claimed_at: 2026-11-30T04:35:07Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-23 — SIGKILL spec-directory test race

> **Status:** `in-progress` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Found by:** the T-P2-56 reviewer (2026-09-30), `pnpm check` at load average ≈ 95–140.

## Goal

`packages/front/test/specs-wiring.test.ts` "SIGKILL cannot be caught: the next extraction of the root sweeps the dead owner's directory" is deterministic under load.

## Why (observed)

`interruptedExtraction` kills the child as soon as a `.ts-lean-specs-*` directory appears; the pass creates the directory, then writes `owner.json`. Killed between the two, the test reads an empty or missing `owner.json`: `SyntaxError: Unexpected end of JSON input` at `specs-wiring.test.ts:250`. It failed once in a full `pnpm check` on the T-P2-56 branch (which does not touch specs) and passed 3/3 when re-run alone, and in two earlier full runs.

## Instructions

1. For the SIGKILL case, wait until `owner.json` exists with complete content (or have the pass write it atomically — a temp file renamed into place — so the test's reading is always of a complete file, which also makes the production sweep robust against the same window).
2. Never raise the test's timeout to hide it.

## Acceptance criteria

- [ ] the test passes 20/20 in a loop under concurrent load
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

---
id: T-P6-500
title: "The canary for new TypeScript versions measures nothing since 7.x has two versions on npm: it asks for a package that does not exist"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-401
claimed_at: 2026-12-28T11:39Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/ts-canary.sh"
  - "tests/ts-canary.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-500 — The TypeScript canary measures again

> **Filed 2026-12-28T11:39Z under PROTOCOL §16** by obj-O1-rev-401, on the coordinator's order. Found while the nightly runs were read for T-P6-313.

## Goal
`scripts/ts-canary.sh` finds the newest TypeScript 7.x, however many versions npm lists, and says truly why it could not measure.

## Why
`npm view typescript@7.x version` prints `7.0.2` while one version matches, and one line `typescript@7.1.2 '7.1.2'` for each when more do. The script takes the last line as the version and asks for `typescript@typescript@7.1.2 '7.1.2'`. It reports that as "skipped (offline)", which it is not. In the nightly run 52269024669 (2026-12-28) nothing was measured, and TypeScript 7.1.2 is untested.

## Instructions
1. Read the versions as JSON (`--json`: one text for one version, a list for more), and take the newest by its numbers.
2. A version that npm lists and that cannot be installed is no "offline": say what the installer said.
3. Run it on 7.1.2 and list what breaks, by shape and by behaviour. Repairing that is not this task.

## Acceptance criteria
- [ ] Rows for one version, for several, for an order that is not the order of the text (7.9.0 and 7.10.0), and for no answer; those for several are red before
- [ ] The result for 7.1.2 stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The upgrade to 7.1.2.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

---
id: T-P6-552
title: "The library census counts a JavaScript file as unchecked although its pragma has it checked"
phase: P6
lane: process
status: in-progress
owner: obj-O9
claimed_at: 2026-12-28T20:08Z
size: S
priority: normal
depends_on: [T-P6-538]
human_gate: null
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "packages/front/src/project.ts"
  - "tests/census-generality.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-552 — The library census reads the pragma of a JavaScript file

> **Filed 2026-12-28T19:03Z under PROTOCOL §16** by obj-O1-rev-262 for O9, found with T-P6-538.

## Goal
The census of the libraries and the front end agree on which JavaScript file nobody checked.

## Why
`uncheckedFile` in `scripts/lib/census-generality.mjs` calls every JavaScript file unchecked when `checkJs` is off. Since T-P6-538 the front end also reads the first comment of the file: `// @ts-check` has it checked although `checkJs` is off, and `// @ts-nocheck` is refused by `TSL-E008`. A declaration of a file with `// @ts-check` is thus extracted rightly, and the census counts it in `uncheckedExtracted`. The error is on the strict side: no unchecked declaration is missed.

## Instructions
1. Let the census ask what the front end asks, and not hold the rule a second time.
2. Do not weaken the count: a file without the pragma, under `checkJs` off, still counts.

## Acceptance criteria
- [ ] A row for a file with `// @ts-check` under `checkJs` off, which does not count, and one without, which does
- [ ] The census of the libraries is made again, and each changed number is explained
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

---
id: T-P6-509
title: "The joint gate says in seconds which branch cannot land, and makes no file twice for one tree"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T13:53Z
size: S
priority: normal
depends_on: [T-P6-443]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-509 — The joint gate refuses before it makes

> **Filed 2026-12-28T12:38Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3.

## Goal
What a branch is refused for without running anything (a conflict, a file outside its touches, commits of another task, packages to install) is said for every branch before the first command that writes files.

## Why
`layer` in `scripts/gate-together.mjs` moves a branch, looks at its touches and runs its makers, then goes to the next one. On 2026-12-28 the fourth of four branches changed four files outside its touches. That was said after 9 minutes (13:11 to 13:20), and the next start made the same files again (13:20 to 13:29).

## Read first
- `scripts/gate-together.mjs`: `stack`, `layer`, `foreign`, `make`, `MAKERS` in `scripts/lib/gate-rules.mjs`

## Instructions
1. Stack all branches once without the makers and ask all that `layer` asks before them. Name every branch that goes out, not the first alone.
2. Then run the makers as today. The answers of the first pass hold only while no maker writes: look again at a branch below which one did.
3. Look whether the answer of a maker can be kept for the next start, by the tree it reads (`reads` and the script). Only if the key holds everything it reads; else leave it and say so in the handoff.

## Acceptance criteria
- [ ] A test with two branches, the second outside its touches, and a maker that the first one asks for: refused, and the maker did not run
- [ ] A conflict, and commits of a task that is not given, are said in the same first pass
- [ ] `npx vitest run tests/gate-together.test.ts tests/gate-together-made.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

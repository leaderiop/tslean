---
id: T-P6-390
title: "One shared tool that compares the output of every program before and after a change"
phase: P6
lane: process
status: in-progress
owner: wf199-impl-T-P6-390
claimed_at: 2026-12-26T20:05Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "tests/compare-outputs.test.ts"
  - "scripts/lib/output-worker.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/output-store.mjs"
  - ".plan/PROTOCOL.md"
  - "scripts/check-extract-callers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-390 — One shared tool that compares the output of every program before and after a change

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
`node scripts/compare-outputs.mjs` says which programs changed their TSIR, their Lean text or their outcome against the commit the branch started from. The "before" side is computed once per commit for all agents.

## Why
Agents write this script themselves in most tasks and run about 600 programs twice. Scripts of agents and their checkers were about a quarter to a third of our processor time in the sample. The "before" side is the same for everybody on the same commit.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. The baseline is stored outside the repository, by the content of what made it: the sources of the packages, the program, the installed packages and the tool versions (the environment part of `scripts/lib/suite-record.mjs`). A changed input means a new baseline; a damaged one is computed again.
2. Programs: every fixture project of `packages/*/test/fixtures` and `fixtures/`. Options: only one package's output, a filter, a number of parallel parts with a safe default, and `--fresh`.
3. Run the changed side only for programs the change can reach when that is certain; otherwise all.
4. Output: the list of changed programs with a short difference, and one line with the count, for the handoff. Exit 0 with no change, 1 with changes.
5. Name the tool in PROTOCOL §7 and §9 in one sentence, so that agents stop writing their own. Run `npx vitest run tests/check-plan.test.ts` before and after.

## Acceptance criteria
- [ ] A one-line change that alters one fixture is reported, and only that one
- [ ] The second agent on the same commit computes no baseline
- [ ] The result is the same as with `--fresh` on 20 recent commits
- [ ] Processor time for one comparison before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

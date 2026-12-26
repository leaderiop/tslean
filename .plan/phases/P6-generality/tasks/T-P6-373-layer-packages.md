---
id: T-P6-373
title: "Turn the layers of the front end and the translator into packages"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-371, T-P6-372]
human_gate: null
touches:
  - "packages/**"
  - "pnpm-workspace.yaml"
  - "package.json"
  - "tsconfig.json"
  - "vitest.config.ts"
  - "tests/import-layers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-373 — Turn the layers of the front end and the translator into packages

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
Each layer has its own `package.json`, its own tests and only the dependencies its layer allows.

## Why
A build tool and a cache see packages, not folders.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Start with the memo: which layers become packages, judged by what each saves in the replay of the last 100 merges. A package that saves nothing is not made.
2. Move files with `git mv`, tests with their code.
3. Do it in a quiet hour: it touches everybody. The orchestrator stops new claims in the package being moved.

## Acceptance criteria
- [ ] The replay before and after is in the handoff
- [ ] No behaviour change: the byte comparison of the splits
- [ ] Every test file still belongs to exactly one project
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

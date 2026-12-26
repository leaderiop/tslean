---
id: T-P6-363
title: "Translator tests read a recorded TSIR document instead of starting the TypeScript front end"
phase: P6
lane: translate
status: claimed
owner: wf198-impl-T-P6-363
claimed_at: 2026-12-26T18:12Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/recorded-tsir.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/record-tsir.mjs"
  - "tests/recorded-tsir-fresh.test.ts"
  - "tests/translate-front-free.test.ts"
  - "tests/translate-front-free.json"
  - "package.json"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/generic-type-declarations.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "scripts/check-extract-callers.mjs"
  - "tests/check-extract-callers.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-363 — Translator tests read a recorded TSIR document instead of starting the TypeScript front end

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
A test asks for the TSIR of its program and gets a committed document, named by the hash of the program and its options. The front end does not run.

## Why
241 translator test files import the front end. They hold most of the package's test time and rerun on every front-end change, although only 6 of 81 front-end tasks changed any of the 53 golden TSIR documents.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. `recorded(program, options)` hashes the source files, the options and the names of installed declarations it needs, and reads `packages/translate/test/recorded/<hash>.json`. No recording: the test fails and prints the one command that makes it. It never falls back to the front end in silence.
2. `node scripts/record-tsir.mjs` makes missing recordings, `--all` regenerates every one, `--check` fails on a difference, a missing file or a recording nobody asks for. File names by hash mean two tasks do not conflict.
3. The freshness test regenerates all recordings in parallel parts and compares them byte for byte. It is part of the full check and of the pre-merge gate of every task that changes `packages/front`, `packages/tsir` or the TypeScript version. Without it a stale recording would make a green test a lie, so its own test plants a stale document and sees red.
4. Move three test files of different kinds as the example: one plain, one with Lean, one with several modules.
5. `tests/translate-front-free.json` lists the 241 files that still import the front end; its test lets the list only shrink.
6. A test about the step from TypeScript to TSIR keeps the front end and says end-to-end in its name; list those with a reason.

## Acceptance criteria
- [ ] A planted stale, missing and unused recording each fail with a message that names the command
- [ ] The three moved files give the same assertions and pass with the front end made to throw
- [ ] The time of the freshness test is in the handoff, and it is under 60 s on a quiet machine
- [ ] Total size of the recordings per file and an estimate for all files are in the handoff; above 50 MB, store them compressed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

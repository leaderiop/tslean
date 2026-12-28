---
id: T-P6-479
title: "Each test file that runs alone translates the same modules to JavaScript again; one gate does it once"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T09:49Z
size: M
priority: critical-path
depends_on: [T-P6-477]
human_gate: null
touches:
  - "tests/support/settings-left-out.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-reuse-answers.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/memory-scope.test.ts"
  - "scripts/lib/shared-modules.mjs"
  - "scripts/lib/shared-modules-run.mjs"
  - "scripts/lib/shared-modules-plugin.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/test-reuse-modules.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-479 — One cache of translated modules for one gate

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. Built after T-P6-477.

## Goal
Within one gate a module is translated to JavaScript once, and a wrong cache can only make the gate red.

## Why
A test file that only loads the front end costs 2.8 processor seconds alone, and 1.1 to 1.5 with vitest's module cache (0.5 is vitest itself). Over eleven landings that is about 650 processor seconds per landing. The estimate takes at most 1.6 per file.

A cache kept BETWEEN runs is decided against (OBJECTIVES, O3): it answered from an older text when a file was changed during a run and changed back. A gate judges one fixed tree and records its hash, so it counts as one call.

## Instructions
1. The cache is made new for each gate and deleted after it, also when the gate is stopped.
2. Its key is the content of the file. Say what vitest's own key holds, and what it lacks: the settings of tsconfig, `imports` and `exports`, a new file that wins an import.
3. The tree is compared again at the end. A tree that is not the one of the start turns the gate red, and nothing of the run is recorded.
4. The recorded inputs of a test file must still name every source it loaded, although the text now comes from the cache. A file with a missing input is a wrong skip later.

## Acceptance criteria
- [ ] For every test file, the recorded inputs with the cache are those without it
- [ ] Rows: a file changed during the gate, and changed back; a wrong entry planted in the cache; a gate that is stopped
- [ ] Processor seconds of one gate before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

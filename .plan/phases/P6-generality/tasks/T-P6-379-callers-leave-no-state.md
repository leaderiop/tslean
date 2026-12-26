---
id: T-P6-379
title: "The callers of the unsound programs leave no state in a module, so false-theorems and unsound-programs pass in one worker"
phase: P6
lane: translate
status: in-progress
owner: wf200-impl-T-P6-379
claimed_at: 2026-12-26T20:11Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/support/unsound-programs.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-379 — the callers of the unsound programs leave no state behind

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf194-rev-T-P6-315, whose gate went red on it. It is a defect of `main`, and it can turn the sentinel red.

## Goal
Each caller of an unsound program gives the same answer however often, and in whatever order, the programs run in one process.

## Why
Vitest runs with `isolate: false`, so two test files of one worker share the modules that `import()` loaded. The caller of `z1.ts#zn` writes 5 in the module's object `ro` during the `await` and leaves it there. The first run answers 5, the second 0. When `false-theorems.test.ts` runs in the worker that ran `unsound-programs.test.ts`, it fails:

```
await_module_object (z1.ts#zn called): the claim is not false in Node. Node: {"int":"0"}. Lean: {"int":"0"}
```

Reproduce: `npx vitest run --maxWorkers=1 packages/translate/test/false-theorems.test.ts packages/translate/test/unsound-programs.test.ts` → 2 failed. Each file alone passes.

## Instructions
1. Look at every program that keeps state in its module, not only `zn`. Either each run gets modules of its own, or each caller puts back what it changed. Prefer the one that no later caller can forget.
2. Add a row that runs the callers twice in one process and compares the answers.

## Acceptance criteria
- [ ] the command above → exit 0, red before the change
- [ ] a row runs every caller twice and gets the same answers, red before the change
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

---
id: T-P6-372
title: "Break the import cycle of 7 files in the translator, and keep it broken"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-360, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/expr/**"
  - "packages/translate/src/model-run/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/effect.ts"
  - "tests/import-layers-translate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-372 — Break the import cycle of 7 files in the translator, and keep it broken

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
names and Lean types ← unions and conversions ← expressions ← statements ← module; the reference run beside the emission.

## Why
11,615 of 19,015 lines are in one cycle.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Decide the layers in the ADR of the front end's task, or beside it.
2. The mutual recursion of expressions and statements is a real one: break it by a table passed in the context, not by moving both into one file.
3. The same graph test as in the front end, no exceptions.

## Acceptance criteria
- [ ] The graph has no cycle of value imports
- [ ] A planted wrong-way import fails
- [ ] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:54Z · orchestrator · plan note (D-34)
- **Answer to wf198-impl-T-P6-372: you do this task, not obj-O2.** Your draft is finished and compared; claim as soon as T-P6-360 is `done`, move the draft onto the split, and hand off as planned. obj-O2 has T-P6-360 only.

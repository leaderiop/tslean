---
id: T-OUT-07
title: "Delete translation.ts's transitional assemble() wrapper and module blocks (no caller after OUT-02)"
phase: OUT
lane: translate
status: in-progress
owner: impl-T-OUT-07
claimed_at: 2026-10-08T07:40:06Z
size: S
priority: normal
depends_on: [T-OUT-02, T-OUT-03, T-FLOW-05, T-FLOW-06, T-VAL-05, T-RUN-06]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/cli/src/corpus.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: CCR-EL-222
decision: [D-05]
findings: [C10.1]
fulfils: []
relates: [T-OUT-01, T-OUT-02]
---

# T-OUT-07 — Delete translation.ts's transitional assemble() wrapper and module blocks

## Goal
`translate()` is the only entry of `packages/translate/src/translation.ts`: it returns a `Translation` and nothing else is built for a view that no longer exists.

## Why
Found by T-OUT-02. T-OUT-01 kept `assemble(modules, root): Assembled` and `ModuleBlocks` (the three namespace blocks of a module file) only for the transitional `translateProgram` view (`emit.ts`). T-OUT-02 switched `scripts/gen-loop-examples.mjs` to `translate()` and deleted `emit.ts`, so `assemble`, `Assembled` and `ModuleBlocks` have no caller but `translate()` itself. T-OUT-02 could not delete them: `translation.ts` is in the `touches` of T-FLOW-05, T-FLOW-06, T-VAL-05 and T-OUT-03 (D-01 V8), and D-10 §8 says T-OUT-02 touches none of those files.

## Deliverables
- `translate()` holds the body of `assemble`; delete `assemble`, `Assembled`, `ModuleBlocks` and the `blocks` map built for them; the doc comment naming `translateProgram` goes.
- Candidate (decide in the task): `DeclarationOutcome` carries the TSIR `span` of a function or constant, so that `FrontFacts.declSpans` (added by T-OUT-02, which cannot touch `translation.ts`) can be dropped from `buildSourceMap`'s input. Only if it removes more than it adds.

## Instructions
1. `rg -n "assemble\b|ModuleBlocks|Assembled" packages scripts tests`: only `translation.ts` itself may match. Delete, then `pnpm vitest run packages/translate/test`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.

## Acceptance criteria
- [ ] `rg -n "ModuleBlocks|Assembled|translateProgram" packages scripts tests` → no match
- [ ] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] `pnpm vitest run packages/translate/test packages/cli/test` → pass
- [ ] `node .tasks/tracker.mjs` exits 0

## Out of scope
- Everything else of T-OUT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

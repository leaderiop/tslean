---
id: T-P6-371
title: "Break the import cycle of 19 files in the front end, and keep it broken"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/**"
  - "packages/front/src/adapters/**"
  - "packages/front/src/lower/**"
  - "packages/front/src/types.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/literal-range.ts"
  - "scripts/check-front-hygiene.mjs"
  - "tests/import-layers.test.ts"
  - "spec/decisions/025-front-layers.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-371 — Break the import cycle of 19 files in the front end, and keep it broken

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
types ← ownership and adapters' facts ← lower ← module: one direction only.

## Why
16,442 of 33,838 lines are in one cycle, so no part can be tested or cached without the rest. 9 of its 71 imports point the wrong way.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the layers down as ADR-EL-025 (check that the number is still free) with one line per layer: what it answers and what it may import.
2. Turn the wrong-way imports: most are `types/*` → `adapters/effect`, a fact about a type that belongs below; the others get a function passed in by the caller.
3. Cut the inner cycles of `types/` and `lower/` too.
4. A test of the import graph fails on any cycle and on any import against the layers. No list of exceptions.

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

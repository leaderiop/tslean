---
id: T-P6-300
title: "`pop`, `push` and other in-place members on a local tuple are emitted as list writes, while its length and members keep the values of the type"
phase: P6
lane: front
status: in-progress
owner: wf193-impl-T-P6-300
claimed_at: 2026-12-26T11:43Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/tuple-builders.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/front/test/fixtures/tuple-builders/**"
  - "fixtures/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-412
---

# T-P6-300 — write to a tuple

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A write in place on a tuple is refused at its place (`TSL-E313`), as EL-COMP-016 says it is.

## Why
```ts
export function tup(): number { const t: [number[]] = [[1, 2]]; t.pop(); return t.length }   // Node: 0, Lean: 1
```

`admittedLocalBuilders` takes a tuple for an owned array. The emitter then writes `t := List.dropLast t` on the only member (a tuple of one is its member in Lean) and answers `t.length` from the type. `t[0] === undefined` and `t[0].length` are wrong too. No cast, and no assumption covers it. On other tuples the same write gives Lean that does not compile, which fails the whole `verify`.

## Read first
- `packages/front/src/lower/receiver-mutation.ts#admittedLocalBuilders`
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W1

## Instructions
1. Red first: every in-place member of `Array` on tuples of one and two members, optional and rest members where they are accepted, through a const, a `let`, an alias and a loop.
2. A member that only reads keeps its answer. An array that was only inferred as an array stays a builder.
3. Look for the same test on a type kind elsewhere (index writes, `length` writes, `Array.isArray` narrowing).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/tuple-builders.test.ts packages/front/test/receiver-mutation.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of tuples that change length.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

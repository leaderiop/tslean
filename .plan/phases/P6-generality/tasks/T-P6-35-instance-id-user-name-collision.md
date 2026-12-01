---
id: T-P6-35
title: "A generic instance's declaration id (`v:<rel>#<generic>__<key>`) is never checked against a user declaration that already has that name"
phase: P6
lane: front
status: in-progress
owner: wf27-impl-T-P6-35
claimed_at: "2026-12-01T09:03:53Z"
size: S
priority: normal
depends_on: [T-P6-28]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/extract.ts"
  - "spec/README.md"
  - "fixtures/README.md"
  - "packages/front/test/instance-id-user-collision.test.ts"
  - "packages/front/test/fixtures/instance-id-user-collision/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-271
---

# T-P6-35 — instance ids cannot collide with user declarations

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-28's review (wf24, 2026-12-01); filed by the orchestrator.

## Goal

Two different declarations never share a `DeclId`. A monomorphised instance is named `${generic.name}__${key}` with id `v:${rel}#${generic.name}__${key}` (`packages/front/src/mono.ts:523-524, 555-556`). T-P6-28 made the key injective over instance types, but nothing stops a user declaration in the same module from being literally named `g__<key>` (for example `g__num` next to a generic `g` instantiated at `number`). Then two declarations share an id, and a reference, an outcome row or a Lean name resolves to the wrong one.

## Read first

- `packages/front/src/mono.ts` (instance naming; the escape rules T-P6-28 added)
- how the front checks DeclId uniqueness today, if it does (search for a duplicate-id check in `extract` / the TSIR validator)

## Instructions

1. Test first: a fixture with `function g<T>(x: T) { return x }`, a use `g(1)`, and a user `function g__<the key g(1) gets>()` in the same module. Show on main what happens (wrong resolution, a duplicate id, or a Lean error) and record it in the handoff.
2. Make collisions impossible or loud: either check every instance id against the module's declared names and refuse the instance at its use site with a located code (allocated in the front block, spec 008 row), or choose a spelling a TypeScript identifier cannot take. Prefer the option that keeps committed corpus output byte-identical; justify the choice.
3. Add a program-wide assertion that DeclIds are unique (an internal error if not), unless one exists.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/instance-id-user-collision.test.ts` → exit 0, and the test fails on main
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → pass (or regenerated with the reason)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Instance key injectivity over types (done in T-P6-28).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-28's reviewer open item (b).

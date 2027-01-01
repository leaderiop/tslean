---
id: T-P6-807
title: "A brand of Effect is recognised by a file path: not from a folder of another name, and from a release that we do not support too"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-01T05:46Z
size: S
priority: critical-path
depends_on: [T-P6-803]
human_gate: null
touches:
  - "packages/front/src/types/brand.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/types/class-shape.ts"
  - "packages/front/test/brand-of-effect.test.ts"
  - "packages/front/test/branded-string-intersection.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection/**"
  - "packages/translate/test/recorded/**"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-820.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-820
---

# T-P6-807 — A brand of Effect is recognised by the adapter

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. Found by the guard of core seams (T-P6-803, CCR-EL-819).

## Goal

`string & Brand<"Id">` is a text when Effect, in a release that we support, declares the brand, whatever the folder is called. The adapter says so, and no file path.

## Why

`packages/front/src/types/brand.ts` looks for `/node_modules/effect/dist/Brand.d.ts`. For `export const f = (s: string & Brand<"Id">): number => s.length`, by extraction:

- `effect` 4.0.0 in a folder of another name: refused TSL-E108, as if it were no brand.
- `effect` 3.10.0 in `node_modules/effect`: extracted. `Branded<string, "Id">` of the same package is refused TSL-E408.
- A package with the name `effect` whose `Brand` has other members: a text too, for only the path and the name `Brand` are asked.

## Plan

1. The adapter says which key marks a brand of Effect. A member of an intersection is a brand when each of its properties has that key, declared by Effect, or is keyed by a `unique symbol`, as today.
2. An intersection with a type of Effect of a release out of range is refused TSL-E408.
3. The guard and a search show that no other place recognises Effect by a path or a spelling, and the spec says that its list is complete.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/brand-of-effect.test.ts packages/front/test/branded-string-intersection.test.ts` → exit 0, the new rows red before the repair
- [ ] qadi (nine packages) and the two fixture projects: the same outcomes and entries before and after
- [ ] No source outside the adapter recognises Effect by a path or a spelling: the guard, and a search written down in the handoff
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

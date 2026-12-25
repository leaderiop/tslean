---
id: T-P6-186
title: "A map keyed by a union of string literals or a string enum is refused TSL-E113"
phase: P6
lane: front
status: in-progress
owner: wf165-impl-T-P6-186
claimed_at: 2026-12-25T06:00Z
size: S
priority: normal
depends_on: [T-P6-181]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/fixtures/union-keyed-maps/**"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/fixtures/collection-constructors-annotated/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-390
---

# T-P6-186 — maps keyed by a union of string literals

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf161-impl-T-P6-181`.

## Goal
`Map<"a" | "b", V>`, `ReadonlyMap<"a" | "b", V>` and a map keyed by a string enum are mapped, as a set of such elements is.

## Why
T-P6-181 gives `m.get(k)` and `new Map(entries)` a form over every key type carried by a string, but the type mapper refuses the map before a form is selected. Extracted at 8a74326fa plus T-P6-181:

```ts
type AB = "a" | "b"
export function getC(m: ReadonlyMap<Color, number>, k: Color): number { return m.get(k) ?? 0 }                          // TSL-E113, Color a string enum
export function local(k: AB): number { const m = new Map<AB, number>(); m.set(k, 5); return m.get("a") ?? 0 }          // TSL-E113
export function entAB(xs: readonly (readonly [AB, number])[]): number { return new Map<AB, number>(xs).size }          // TSL-E205
export function hasAB(s: ReadonlySet<AB>, k: AB): boolean { return s.has(k) }                                           // modelled
```

The row of `TSL-E113` in spec 008 already tells the user to key by "a string-literal union".

## Read first
- the `Map` branch of `mapObject`, `isMapKey` and the `Set` branch in `packages/front/src/types/structural.ts`; `conversionKind` and `mapGetRejection` in `packages/tsir/src/builtins/forms.ts`; `setKey` in `packages/translate/src/facade.ts`; spec 015 §2

## Instructions
1. Admit a key type that maps to an enum declaration (a union of string literals or a string enum). Name every other user of `isMapKey` in the handoff and say whether it changes; a `Record<"a" | "b", V>` is a record, not a map.
2. Check the readers of a map's key type: iteration, `set`, `delete`, the get-then-push rewrite, the `tsl-value/0` codec and the oracle.
3. Run the generators of §7; a corpus or census change is listed in the handoff.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/union-keyed-maps.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Key types no `JsKey` constructor holds.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

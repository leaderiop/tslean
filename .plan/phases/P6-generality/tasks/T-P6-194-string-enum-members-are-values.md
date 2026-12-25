---
id: T-P6-194
title: "The TSIR of a string enum holds its member names, not its values: the codec rejects every real value of `enum Color { Red = \"red\" }`"
phase: P6
lane: front
status: in-progress
owner: wf168-impl-T-P6-194
claimed_at: 2026-12-25T06:58Z
size: S
priority: critical-path
depends_on: [T-P6-186]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/string-enum-values.test.ts"
  - "packages/front/test/fixtures/string-enum-values/**"
  - "packages/front/test/types.test.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-392
---

# T-P6-194 — a string enum's declaration holds its values

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-impl-T-P6-186`.

## Goal
The `members` of an `enum` declaration are the strings its values are, for a TypeScript string enum as for a union of string literals.

## Why
Pass 3 of `collectTypeDecls` registers `{ k: "enum", members: memberNames }`: the names. Every reader takes `members` as values. At c64f22ee4:

```ts
export enum Color { Red = "red", Blue = "blue" }
export function isRed(c: Color, s: string): boolean { return c === s }
export function size(s: ReadonlySet<Color>): number { return s.size }
```

`members` is `["Red","Blue"]`; `valueCodec.encode("red", Color)` throws `expected a member of Color, got "red"`, `encode("Red", Color)` answers `{ k: "str", value: "Red" }`, and `encode(new Set(["red"]), ReadonlySet<Color>)` throws `key "red" is outside the key type`. So DRT draws strings the program never holds, and the oracle's decoder (`KeyKind.strIn`, `decEnum`) rejects those it does. An enum whose names equal its values hides it. Emitted functions are not affected: the carrier is `JsString`.

## Read first
- pass 3 in `packages/front/src/types/collect.ts`; `mapUnion` in `packages/front/src/types/map-type.ts` (a synthesized enum holds the values, sorted)
- the readers of `members`: `keyFormOf`, `build` and `check` in `packages/tsir/src/value.ts`, `slotEnum` in `packages/translate/src/convert.ts`, `packages/front/src/adapters/effect.ts`, `packages/drt/src/run.ts`, the doc comment in `packages/translate/src/type-decls.ts`

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/string-enum-values.test.ts` → exit 0: values that differ from their names round-trip through `valueCodec`, alone, in a set and as a map's key, and a name that is no value is rejected
- [ ] the `--check` of the goldens, corpus and loop generators → exit 0 (a changed output is added to `touches` first)
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- An enum member as an expression (`Color.Red`, `TSL-E213`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

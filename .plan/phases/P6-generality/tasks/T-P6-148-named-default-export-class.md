---
id: T-P6-148
title: "The record of `export default class C` has the id `#default`, and its members look for `#C`"
phase: P6
lane: front
status: claimed
owner: wf149-impl-T-P6-148
claimed_at: 2026-12-24T23:19Z
size: S
priority: normal
depends_on: [T-P6-130]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/named-default-export-class.test.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/literal-range.ts"
  - "packages/front/test/fixtures/panic-packages/rest/index.d.ts"
  - "packages/front/test/fixtures/panic-packages/rest/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-148 — a named class that is the default export

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-130`, which met it in a probe.

## Goal
The record of `export default class C` has the id `t:<file>#C`, the id of the class's outcome row, and the members and the constructor of the class are extracted as they are without `default`.

## Why
Measured on `main` `28a5de1e3`:

```ts
// a.ts
export default class C { readonly v: number
  constructor(v: number) { this.v = v }
  m(): number { return this.v } }
export const f = (c: C): number => c.v
// b.ts
import C from "./a.ts"
export const g = (c: C): number => c.v
```

- The program holds the record `t:src/a.ts#default` and none `t:src/a.ts#C`. `collectTypeDecls` names a declaration by its symbol (`symbolName`), which is `default` here; `lowerClass` names it by its identifier.
- `C.constructor` and `C.m` are refused `TSL-E217` ("uses t:src/a.ts#C, and it is not extracted"), the row `t:src/a.ts#C` is `extracted`, `f` is `extracted` over `#default`, and `g` is refused `TSL-E107` ("its module declares no record for it").
- A refused record is reported as `class default is refused, …`.

No wrong program was seen: the code is refused, or reads the record that is there.

## Read first
- The gathering loop of `collectTypeDeclsOnce` in `packages/front/src/types/collect.ts`; `lowerClass` and `refusedOwnRecord` in `packages/front/src/lower/module.ts`; `isOwnTopLevel` and `recordClassOf` in `packages/front/src/types/classes.ts`

## Instructions
1. Name the collected class by its identifier, and find every cache that is asked with the symbol's name (`ids`, `aliases`): a reference to the class has the symbol `default`. Amend `touches` when a lookup outside `collect.ts` must change.
2. Check `export default interface I` the same way, and record what it does.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/named-default-export-class.test.ts` → exit 0, red before the fix: the example above, from its own module and from another one
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A class without a name (T-P6-130: its row is refused).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

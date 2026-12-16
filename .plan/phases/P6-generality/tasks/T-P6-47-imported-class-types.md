---
id: T-P6-47
title: "A class type used from another module maps to the class lowering's verdict (its record, or TSL-E107 naming the lowering's code), never to its instance type's structure"
phase: P6
lane: front
status: in-progress
owner: wf88-impl-T-P6-47
claimed_at: 2026-12-16T06:28:04Z
size: M
priority: normal
depends_on: [T-P6-05]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/imported-class-types.test.ts"
  - "packages/front/test/fixtures/imported-class-types/**"
  - ".reports/tsl/census/generality/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/fixtures/class-member-kinds/refusals.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: null
---

# T-P6-47 — A class type used from another module maps to the class lowering's verdict

> **Found by:** T-P6-05's implementer (wf54-impl-T-P6-05, 2026-12-13), PROTOCOL §6 step 5.

## Goal

A parameter, field or return type that names a class declared in ANOTHER module of the program maps to what the class
lowering decides for that class (`recordClassShape` in `packages/front/src/types.ts`, T-P6-05): a reference to the record
the lowering emits when it admits the class, and a TSL-E107 refusal naming the lowering's own code when it refuses it. It
never maps to a structural record of the instance type (its methods as function fields).

## Why

T-P6-05 makes the type mapper read the class lowering's verdict, but the type collection is per module
(`collectTypeDecls(types, [file])` in `packages/front/src/lower/module.ts`), so the class records and refusals it caches are
seen only in the class's own module. In another module the instance type falls through to the structural mapper, as on main
before T-P6-05. Probe on the T-P6-05 branch (two files: `p.ts` declares `class Point { readonly x!: number; sum(): number }`,
`q.ts` does `import type { Point } from "./p.ts"; export function xq(p: Point): number { return p.x }`):

- `v:src/p.ts#xp(p: Point)` → `{ k: "ref", decl: "t:src/p.ts#Point" }` (T-P6-05)
- `v:src/q.ts#xq(p: Point)` → `{ k: "ref", decl: "t:src/q.ts#RecordSumX-…" }`, a synthesized record whose field `sum` is a
  function: the method is read as an own data field of the instance, which it is not (it is on the prototype).

So a class the lowering REFUSES (heritage, a mutable field, a private member) is still extracted structurally from any other
module. Imported interfaces map structurally too (a synthesized `Record…` per module), which is sound for an interface but
not for a class (methods, private slots, identity: ADR-EL-012).

## Read first

- `packages/front/src/types.ts`: `recordClassShape`, pass 4 of `collectTypeDeclsOnce` (T-P6-05), the name-keyed lookup at
  the top of `mapType`
- `packages/front/src/lower/module.ts`: where `collectTypeDecls` is called per module; how a cross-module type id would be
  declared (a TSIR `ref` to another module's `t:` id, or a refusal)
- T-P6-05's handoff (the per-module scope of the caches)

## Deliverables

- the type mapper recognises a class declared in another program module (by the type symbol's declaration) and applies
  `recordClassShape` to it: the refusal is TSL-E107 naming the code; the admitted case maps to the record (a cross-module
  `ref` if the program model allows it, else a refusal naming why, never the structural record)
- tests: an admitted and a refused class used from another module at a parameter, a field and a return type

## Instructions

1. Test first: the two-file fixture above, plus a refused class (heritage) imported the same way.
2. In `mapType`, before the structural path, resolve the type symbol's declaration; when it is a user class of another
   module (not an Effect adapter class), decide by `recordClassShape` of that declaration.
3. Regenerate the generality census and list the groups that moved.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/imported-class-types.test.ts` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A class's instance type also carries methods: a structural record of it is never the class's value (ADR-EL-012).
- Name collisions: the name-keyed caches skip enum members since T-P6-05; key a cross-module lookup by declaration, not name.

## Out of scope

- Heritage (T-P6-06), other member kinds (T-P6-09)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

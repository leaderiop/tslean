---
id: T-P6-296
title: "A field write on a `let` of a tagged union is emitted, and Lean rejects the project"
phase: P6
lane: front
status: in-progress
owner: wf191-impl-T-P6-296
claimed_at: 2026-12-26T19:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/accepted-then-rejected.test.ts"
  - "packages/translate/test/fixtures/accepted-then-rejected/**"
  - "fixtures/README.md"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/007-ownership-tier1.md"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-424
---

# T-P6-296 — accepted programs lean rejects

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
Each of these programs builds in Lean, or is refused at its place.

## Why
```ts
const b = Object.assign({ ...a }, { n: 2 }); return a.n * 10 + b.n          // Lean: Invalid field notation
let s: Sh = { kind: "c", r: 1 }; s.r = 4; return s.r                        // Lean: Union_Sh is not a structure
```

The first has an external whose result type Lean cannot infer. The second is admitted because `admittedInteriorAssignments` asks only for a `ref` type, and the emitter writes `{ s with r := 4 }` on a union. Each one fails the whole `verify`. The same happens for `Reflect.getPrototypeOf(o) === null`, which T-P6-241 can cover: its rule is the type of a result no argument fixes.

## Read first
- `packages/front/src/lower/receiver-mutation.ts#admittedInteriorAssignments`
- T-P6-241

## Instructions
1. Red first: the programs above in real Lean, and the write on each member of the union, on a field two members share, and after a narrowing.
2. The result of `Object.assign`: use the rule of T-P6-241 (it depends on that task), not a second one.
3. A write on a union value whose variant is known rebuilds that variant; where it is not known, refuse it.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/accepted-then-rejected.test.ts` → exit 0, red before the fix, and the fixture builds in real Lean
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Object.assign`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T19:51Z · wf191-impl-T-P6-296 · plan amendment with the claim (PROTOCOL §6.3)
- Scope: the union write only. The `Object.assign` program (the first of *Why*, instruction 2) goes to T-P6-241, whose rule it needs; that task waits on T-P6-360, so `depends_on` is empty here and `externals.ts` leaves `touches`.
- `touches` += the front test of the same rule and the `TSL-E314` row of EL-COMP-008; CCR-EL-424 reserved. EL-COMP-007 is held by T-P6-337 and is not edited; `packages/front/src/lower/stmt.ts` for the known variant.

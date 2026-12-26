---
id: T-P6-296
title: "A field read of an `Object.assign({ ...a }, …)` result and a field write on a `let` of a tagged union are emitted, and Lean rejects the project"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-241]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/accepted-then-rejected.test.ts"
  - "packages/translate/test/fixtures/accepted-then-rejected/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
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

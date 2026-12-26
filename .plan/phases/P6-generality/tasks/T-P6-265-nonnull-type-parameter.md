---
id: T-P6-265
title: "An optional field typed by a type parameter (`interface Box<T> { readonly f?: T }`) and `NonNullable<T>` refuse the generic function that uses them (TSL-E108)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-253, T-P6-212, T-P11-21]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/translate/test/nonnull-type-parameter.test.ts"
  - "packages/translate/test/fixtures/nonnull-type-parameter/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-265 — a type parameter without its nils, as a declared type

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-253, from the probes of that task. Loud: a located refusal.

## Goal
In an instance of a generic function, `T & {}` is what `T` is bound to, without its nils.

## Why
```ts
interface Box<T> { readonly f?: T }
function gb<T>(o: Box<T>, d: T): T { return o.f !== undefined ? o.f : d }
export function ugb(o: Box<string>): string { return gb(o, "d") }
function gp<T>(o: NonNullable<T>): NonNullable<T> { return o }
export function ugp(o: string): string { return gp<string | undefined>(o) }
```

Both instances are refused TSL-E108 ("intersection with a non-object member"). `f: T | undefined`, a required field, is admitted (T-P6-253). The type mapper maps an optional field through the checker's `nonNullable`, which gives `T & {}` for a type parameter, and `mapIntersection` refuses an intersection with a member that is no object.

## Read first
- `packages/front/src/types/map-type.ts`: `mapIntersection`; `packages/front/src/types/naming.ts`: `mapPropertyField`
- `packages/front/src/lower/expr.ts`: `admitsNil` (T-P6-253), the same question asked of a read
- T-P6-71 (`string & {}`)

## Instructions
1. Red first: the two forms, `T` bound to a text, a record, a union, and each of them with a nil.
2. The rule is of the intersection with `{}`, not of the two spellings: the empty object type takes the nils away and nothing else.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nonnull-type-parameter.test.ts` → exit 0, the first red before the fix, Node against real Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An intersection of a type parameter with members of its own (`T & { z: number }`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-21, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-21 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-21. When that is done, this task needs only a short review that its own acceptance holds.

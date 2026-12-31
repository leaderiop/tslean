---
id: T-P6-265
title: "An optional field typed by a type parameter (`interface Box<T> { readonly f?: T }`) and `NonNullable<T>` refuse the generic function that uses them (TSL-E108)"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T15:50Z
size: S
priority: normal
depends_on: [T-P6-253, T-P6-212]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/brand.ts"
  - "packages/front/test/nonnull-type-parameter.test.ts"
  - "packages/front/test/fixtures/nonnull-type-parameter/**"
  - "packages/translate/test/nonnull-type-parameter.test.ts"
  - "packages/translate/test/fixtures/nonnull-type-parameter/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-786.md"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/fixtures/substitution-base/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/fixtures/present-by-claimed-intersection/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-786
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

### 2026-12-31T15:50Z · obj-O5 · todo → claimed
- Branch `tsl/T-P6-265`, on the approved head of T-P6-766 (d95717aa9), which changes the same two files of the type mapper.
- The dependency on T-P11-21 is gone: the repair is a rule of the type mapper and needs nothing of the generic definitions; that task takes the samples of this one as rows.
- The `Box<T>` line of O5 in OBJECTIVES.md is gone too: T-P6-740 repaired it (row in `generic-type-declarations.test.ts`).

### 2026-12-31T16:24Z · obj-O5 · touches
- `packages/front/test/literal-or-record-union.test.ts` kept `number & {}` refused (TSL-E108); it is `number` now.

### 2026-12-31T17:14Z · obj-O5 · touches
- `NoInfer<Foo | null>` in an optional field was kept refused by `substitution-base.test.ts` (TSL-E108); its `null` is a value of the field now. `spread-merge.ts`: the rule of T-P6-787, which lands first, asks the argument of a type parameter too.

### 2026-12-31T18:08Z · obj-O5 · touches
- `lower-panic-sweep.ts` (shared with T-P6-327, local lines): the fixture of this task becomes a target, since no other reaches `boundType`. `present-by-claimed-intersection.test.ts` kept `T | undefined` with a `T` that has `undefined` untranslated (TSL-E500).

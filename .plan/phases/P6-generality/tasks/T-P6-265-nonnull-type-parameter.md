---
id: T-P6-265
title: "An optional field typed by a type parameter (`interface Box<T> { readonly f?: T }`) and `NonNullable<T>` refuse the generic function that uses them (TSL-E108)"
phase: P6
lane: front
status: done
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
- [x] `npx vitest run packages/translate/test/nonnull-type-parameter.test.ts` → exit 0, the first red before the fix, Node against real Lean
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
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

### 2026-12-31T18:16Z · obj-O5 · claimed → review
- Did: `T & {}` is what `T` is bound to without its nils (`mapIntersection`, `isEmptyObject` in `brand.ts`); the field `f?: T` keeps the nils of the argument and those within `NoInfer` (`hiddenNils` in `naming.ts`); `T | undefined` with a `T` that has `undefined` is `T`; the rule of the spread (T-P6-787) asks the argument of a type parameter. Spec: the block of TSL-E123.
- Repaired in the review, none of it was on main: a mapped type beside `T` (`T & Partial<V>`, `Required`, `Readonly`, `Record`, `Pick`, `Omit`, one of the program's own) passed as `T & {}` and lost fields, now TSL-E108; `f?: NoInfer<T | null>` lost its `null`; `{ f: d, ...b }` with `b: Box<T>` gave `d` where Node gives `undefined`, now TSL-E216.
- Kept refusals that changed: `number & {}` is `number` (`literal-or-record-union`); `NoInfer<Foo | null>` in an optional field is accepted, and the merge of `NoInfer<Foo | undefined>` is TSL-E216 (`substitution-base`); `orElse<string | undefined>` is translated (`present-by-claimed-intersection`).
- Acceptance: `npx vitest run packages/translate/test/nonnull-type-parameter.test.ts` → exit 0, 47 functions with 4 cases each, Node against Lean, and a control. `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `verify --gate`, `drt --profile pr --pin` → exit 0, no change. The three censuses written again → exit 0, no change. The four `lower-panic` files with `TMPDIR=$PWD/.tmp` → exit 0, 575 passed.
- **Not finished at this entry:** the 75 or so related test files on this base, `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents`. On the base before (T-P6-787 alone) 72 of 73 were green; the red one is `present-by-claimed-intersection`, repaired since and green alone.
- Recordings: `record-tsir --check` on this base named one stale file (`f12ab02a`, `null-undef`: the new base writes `instanceOf` into the outcomes). It is made again; the whole check has not run since.
- Tree: 8a1150c755c24bc480f95e0392388e13e72cbc1a (before this entry); base tsl/P-F495 (5b2925898)
- Baseline-only: no
- Probes: 8 mutants by hand of the conditions added in the review, each killed. A ninth survived and its condition is removed, since `unionMembers` already finds a `null` within `NoInfer`.
- Regenerated artifacts: recordings only.
- Panic sweep: the fixture of this task is a target now, because no other reaches `boundType`. `callSignatures`, `constructSignatures`, `indexInfos` and `properties` leave the row of `types`: `panic-survivors` and `hardening` ask the same lines first, and `types` still reaches them.
- Flakes: none
- Deviations: none
- Open: `T | undefined` with `T = string | null | undefined` stays TSL-E123, though it is `T` as well. The result of `lower-panic-fixtures` depends on TMPDIR: in /tmp four pairs of `panic-packages/rest` are red, on any task.
- Next: the row for `again<B | undefined, string>` and `chain<T | undefined>` (51f528803) needs the self-calls of T-P6-327 and lands with it.

### 2026-12-31T18:35Z · landing-2 · review → done (head d8a1e70bf)
- **Verdict:** approved. I read all source and rows at 0228d51df. After it come one recording, the lists of the panic sweep and this file; no source file differs. The recording `f12ab02a` gains five `instanceOf` and nothing else.
- **Found in the review and repaired:** a mapped type beside `T` passed as `{}` and lost fields; `f?: NoInfer<T | null>` lost its `null`; `{ f: d, ...b }` with `b: Box<T>` gave another value than Node. None was on main.
- **Compared with Node by programs of mine:** 245 of 245 agree (on 51f528803, which has T-P6-327 too), and 140 of 140 for the forms with `T | undefined` (on 0228d51df). The mapped forms are all TSL-E108.
- **Mutants of mine, on d8a1e70bf:** 10, all killed: each of the four uses of `hiddenNils` and `admitsUndefined`, the `undefined` within `NoInfer`, the test for a mapped type, the nil named twice, and the three conditions of `withoutNils`.
- **Run by me on d8a1e70bf, exit 0:** both `nonnull-type-parameter` files, `substitution-base`, `spread-merge`, `literal-or-record-union` (53 tests); `record-tsir --check` (592, the whole check that the handoff names as not repeated); `gen-tsir-goldens --check` (54); `gen-corpus-lean --check` (161). `check-plan --touches-diff` names no file of this task; those it names are of T-P6-495 and T-P6-787, in the base.
- **From the author, not run by me:** the four `lower-panic` files (575), the 74 related test files (3957 tests), `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents`, the censuses, `verify` and `drt`. The run of the 74 files began on 0228d51df. **Run by nobody yet:** the gate and the whole suites (the landing) and `pnpm check` (the sentinel, PROTOCOL §9.2).
- **Open:** as in the handoff. The rows of 51f528803 land with T-P6-327.

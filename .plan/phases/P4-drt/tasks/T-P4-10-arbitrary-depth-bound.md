---
id: T-P4-10
title: "Arbitrary deriver: a depth-exhausted `ref` generates `undefined`, an ill-typed value (records, unions and enums at the bound)"
phase: P4
lane: drt
status: review
owner: omp-drt-cli
claimed_at: 2026-09-30T15:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/translate/test/oracle.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-10 — Arbitrary deriver: depth-exhausted refs generate ill-typed `undefined`

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** critical-path (blocks a meaningful T-P4-05 gate)
> **Found by:** T-P4-02 (the Lean DRT oracle rejects the samples as malformed), 2026-09-29, omp-drt-p402.

## Goal

Every sample `arbitraryFor(ty, ctx)` produces inhabits `ty`: at the depth bound a `ref` yields a value of the referenced declaration (a non-recursive variant / empty collections), never `undefined`.

## Why

`packages/drt/src/arbitrary.ts` returns `fc.constant(undefined)` for `case "ref"` when `level <= 0` (both `buildTypeAt` and `fromType`). For a required field of record/union/enum type that is not a value of the declared type: with seed `0x5eed4020` and 12 samples per corpus function, 92 of the samples (`PNode.children[i]`, `Policy` in `AllOf.policies`, `Rule.condition`, `RNode.inherits[i]`, `SimplifyPolicy.fieldStrategy`) carried `undefined` where a record, variant or enum member is required. The Lean oracle rejects them (`{"error":"malformed argument: expected a record, got {\"undef\":true}"}`), while Node runs them and throws `TypeError`s. Fed to the T-P4-05 comparator these are **false disagreements** (or, worse, get filtered as harness noise and hide real ones).

Probe: `packages/translate/test/oracle.test.ts` ("agrees with Node on every exported corpus function") type-checks every derived sample with `inhabits` and counts the ill-typed ones; today it skips them and records the count — after this task the count must be 0 (flip the assertion there).

## Deliverables

- `arbitrary.ts`: at the bound, a record ref builds the record with its recursive fields cut (optional → absent, arrays/sets/maps → empty, options → none); a union picks among variants whose record is finite at the bound; an enum/alias ref builds its declaration; a required, unavoidably recursive field is a refusal (a thrown `tsl-value:` error), never `undefined`.
- tests: a property over every corpus TSIR param type: every sample inhabits its type (the `inhabits` checker from `oracle.test.ts` moved into `@ts-lean/drt`).

## Acceptance criteria

- [x] `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` passes, with the ill-typed-sample count asserted `0`
- [x] `pnpm check` exits 0

## Pitfalls

- Mutually recursive unions (`RulePolicyMutual.Policy` ↔ `Rule`): the "finite at the bound" check is a fixpoint over the declaration graph, not a one-step look.

## Out of scope

- The comparator (T-P4-05).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:10Z · omp-drt-cli · in-progress → review
- Did: `packages/drt/src/arbitrary.ts`: a least-fixpoint **finite-inhabitant rank** per declaration (record = 1 + max over REQUIRED fields, union = 1 + min over variants, alias = 1 + target, enum = 1; primitives/options/collections 0; Kleene iteration from ∞, so mutual recursion such as `Policy` ↔ `Rule` is a fixpoint, not a one-step look). A `ref` at the depth bound yields the declaration's **smallest values** (`smallestDecl`: required fields only, each smallest; empty arrays/sets/maps, fresh per sample; options none; the lowest-ranked variants; an enum's members), which descends strictly in rank and terminates. A part whose type has no finite value is never generated (array/set/map empty, option none, optional field absent, variant excluded); a type with no finite value at all is **refused** (`tsl-value: type <T> has no finite value …`), never sampled. The dead `fromType` duplicate removed. `inhabits` (JS value vs TSIR type, moved from the oracle test) and `encodingInhabits` (tsl-value/0 encoding vs TSIR type, mirroring the Lean oracle decoders: declared fields only, each once, required present, declared variant tag, enum member) exported from `@ts-lean/drt`.
- Tests: `packages/drt/test/arbitrary.test.ts` +12: every sample at depths 0..3 of a record with recursive required fields, a recursive union, mutually recursive unions/records, an enum, an array of records, a record whose optional/array fields have no finite value, a union with a non-finite variant inhabits its type as a value, passes the strict JSON decoder (`fromJson`), inhabits it as an encoding, and decodes back well-typed; smallest variant at the bound; fresh empty collections; refusals with a reason; and a property over **every corpus TSIR parameter type** (modules strictly decoded with `decodeTsirModule`, seed 20260927, 40 samples each). 12 of these fail on the old deriver (checked by swapping `main`'s arbitrary.ts back in).
- `packages/translate/test/oracle.test.ts`: the skip-and-count workaround is gone: every sample is compared; ill-typed samples are recorded and asserted `[]` (was `< verdicts/4`, 92 skipped).
- Acceptance: `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` → 2 files, 41 passed (ill-typed count asserted 0); `pnpm check` → exit 0 (140 files / 4000 tests + 7); `pnpm tsc -p packages/tsconfig.json` → 0; `node scripts/check-plan.mjs` → 0. No Lean, spec or generated output changed.
- Differential (seed 0x5eed4020 = 1592606752, 24 cases per function, `TSL_ORACLE_REPORT`): 1995 cases over 86 exported corpus functions/constants, 0 ill-typed, **0 disagreements**, 0 oracle `error`s: agree 1628 · outside:fail:nonIntegral 188 · outside:fail:unsafeNumber 25 · outside:none:external 154 (all documented model boundaries, EL-COMP-009 §7.4: fractional/unsafe inputs where the model fails instead of guessing; opaque externals of number-guard-erasure, field-path-shape, visible-fields answer `none`). The formerly skipped `PNode`/`AllOf.policies`/`Rule.condition`/`RNode.inherits`/`SimplifyPolicy.fieldStrategy` samples are now compared and agree.
- Touches: the three listed paths only. Overlap note: T-P0-52 (in progress) appends one test at the END of `oracle.test.ts`; this task edits the section-2 differential and the removed helper: disjoint hunks, a rebase merges them.
- Open: none.

- Rebased onto main 9436f3d2 (after T-P0-58, tsir/0.2): `pnpm vitest run packages/drt/test/arbitrary.test.ts packages/translate/test/oracle.test.ts` → 42 passed, differential unchanged (1995 cases, 0 ill-typed, 0 disagreements); `pnpm check` → exit 0 (142 files / 4028 tests + 7); `pnpm tsc -p packages/tsconfig.json` → 0.

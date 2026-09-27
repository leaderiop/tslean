---
id: T-P4-03
title: "Arbitrary deriver: TSIR types → fast-check"
phase: P4
lane: drt
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T05:46:35Z
size: L
priority: normal
depends_on: [T-P4-01]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/package.json"
  - "pnpm-lock.yaml"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-03 — Arbitrary deriver: TSIR types → fast-check

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md), [T-PS-05](../../PS-smt/tasks/T-PS-05-smt-inputs.md), [T-P5-07](../../P5-adapters/tasks/T-P5-07-schema-inputs.md)

## Goal

`arbitraryFor(type)` builds fast-check arbitraries for every TsirType: numbers weighted toward special and boundary values (0, −0, ±1, ±2^53−1, ±2^53, 0.5, NaN, ±∞), strings including astral characters and lone surrogates, records, discriminated unions, options (undefined vs present), arrays/maps/sets with size bounds, recursive types via `fc.letrec` with a depth bound, and a **heap-shaped** mode that deliberately shares sub-objects (to exercise the P3 refusals and identity handling).

## Why

Generator quality decides what DRT can find. Cedar's paper documents generators that produced 35.5 % trivial cases and missed bugs until they were improved (review T10a; R-10).

## Read first

- fast-check docs (`fc.letrec`, `fc.oneof` weights, `fc.constantFrom`)
- TsirType schema

## Deliverables

- `arbitrary.ts` + tests (distribution sanity: ≥ 10 % of generated numbers are special values; recursive depth respected)
- `fast-check` pinned **exactly** (latest 4.x) as a dependency of `@ts-lean/drt`

## Instructions

1. Seeds: every run logs its seed and case count, so failures are reproducible.

## Acceptance criteria

- [ ] `pnpm vitest run packages/drt/test/arbitrary.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Pin `fast-check` as a **direct** dependency of `@ts-lean/drt`. It isn't in `pnpm-lock.yaml` today (an orphan copy sits in `.pnpm`; review I13).

## Out of scope

- Precondition-aware generation (PS-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T09:05Z · omp-lean-p1-04 · in-progress → review
- Did: bootstrapped `packages/drt` (`@ts-lean/drt`, following the front-package pattern; fast-check pinned exactly 4.10.2, latest 4.x, as a direct dependency; lockfile updated). `packages/drt/src/arbitrary.ts`: `arbitraryFor(ty, ctx, options)` — weighted number arb (≥ 30 % specials: 0/−0/±1/0.5/NaN/±Inf/±(2^53−1)/±2^53), weighted strings (plain/astral/lone-surrogate), bool/undef/null/void/lit, size-bounded array/tuple/option/map/set, records via `fc.record` with `requiredKeys` (optional fields: absent key AND undefined-value corners), unions via tag-prefixed variant records, enums as member strings, `{ref}` types tied per depth level through `fc.letrec` so each hop consumes one level (nesting provably ≤ `maxDepth`), and refusals for fn/lib/opaque/bigint (bigint has no tsl-value/0 form yet). `heapShapedFor` aliases array elements by identity. `packages/tsir/src/index.ts` now re-exports `./value.ts` so drt consumes `encodeValue/decodeValue/toJson/fromJson` (§6.3 deviation). Tests (`packages/drt/test/arbitrary.test.ts`, 19 tests, fixed seed 20260927 logged per run): special-number distribution ≥ 10 % (measured ≈ 30 %), corner firing (−0/NaN/±Inf), depth bound ≤ 3 with depth-2 chains present, absent-vs-undefined optional corners both > 0, union tags both fire, round-trip oracle over 11 type shapes through `encodeValue → toJson → fromJson → decodeValue → re-encode` (canonical string stability), heap aliasing `Object.is` invariant, refusal tests.
- Acceptance: `pnpm vitest run packages/drt/test/arbitrary.test.ts` → 19 passed (fixed seed, double-run identical); `pnpm check` → exit 0 (vitest 58 files / 323 tests, lake TsLean + TsLean.Tests + TsLean.Examples green, axiom audits clean, step 60 typecheck green with the new package discovered by `packages/tsconfig.json` include); `git diff --stat main...HEAD` → 7 files, all in touches except `packages/tsir/src/index.ts` (deviation below); no spec/ changes → no CCR.
- Evidence: branch `tsl/T-P4-03-arbitraries`; `packages/drt/src/arbitrary.ts` (320 lines), `packages/drt/test/arbitrary.test.ts` (216 lines), `pnpm-lock.yaml` fast-check@4.10.2.
- Deviations: `packages/tsir/src/index.ts` gained `export * from "./value.ts"` — drt cannot reach the tsl-value/0 codecs through the barrel otherwise (§6.3: no in-flight task touches tsir's barrel; value.ts itself untouched). Also: `arbitraryFor` refuses `bigint` types — the merged EL-COMP-009 encoder has no bigint form, so generated bigint cases would all be rejected by the oracle; flagged for P4-05 if DRT needs bigint-typed programs. Note for reviewers: fast-check 4.x removed `fc.frequency` (use weighted `fc.oneof`), moved sampling to `fc.sample(arb, {numRuns, seed})`, and `fc.record(model, {requiredKeys})` omits non-required keys — all three verified against the pinned 4.10.2.
- Open: none for this task. Follow-up candidate (not created): bigint digit-encoding in tsl-value/1 if P4-05 requires it.
- Next: reviewer re-runs §7; T-P4-05 can build the gate on `arbitraryFor` + `encodeValue`.

---
id: T-P6-75
title: "The result of a user call as an owned local: a callee whose every return is a fresh, unshared value hands the caller an owned `Date` (tempo's `const d = date(x); d.setDate(…)`)"
phase: P6
lane: front
status: claimed
owner: wf114-impl-T-P6-75
claimed_at: 2026-12-18T19:20:24Z
size: M
priority: normal
depends_on: [T-P6-53]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/call-result-provenance*.test.ts"
  - "packages/front/test/fixtures/call-result-provenance*/**"
  - "packages/translate/test/call-result-provenance*.test.ts"
  - "packages/translate/test/fixtures/call-result-provenance*/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/fixtures/date-setters-local/input.ts"
  - "packages/front/test/fixtures/date-setters-local/tempo-shape.ts"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/fixtures/date-setters-local/alias/input.ts"
  - "packages/front/src/effects.ts"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-345
---

# T-P6-75 — The result of a user call as an owned local

> **Status:** `todo` · **Size:** M · **Lane:** front (ownership) · **Priority:** normal
> **Depends on:** [T-P6-53](T-P6-53-date-setters-on-a-local-receiver.md) (a `Date` setter on an owned local, the §4a builder rule)
> **Filed by:** T-P6-53 (wf113-impl-T-P6-53), from its Goal: tempo's `addDay` and `monthEnd` start with `const d = date(inputDate)`, a call of tempo's own `date()` (`fixtures/generality/tempo@e80e7f2/src/date.ts`), whose every path returns a new `Date` (`new Date(date)`, or `fromISO`'s local `d = new Date(str)`). Spec 007 §1 reads a call result as a value of unknown origin, so the setter on `d` stays `TSL-E313` ("the local `d`") even once realm.8 (T-P6-54) admits `setDate`; the same holds for a record field write (`const o = mk(); o.n = 1`, `TSL-E314`).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A local initialised by a call to a user function of the program whose result is provably fresh and unshared at every return (`isUniquelyOwned` storage, a local builder it returns by `return d`, or the result of another such function) is an owned local of the caller, so §4a admits its builder updates (a `Date` setter, `push`, `set`) exactly as for `const d = new Date(x)`. Every other call result keeps its refusal.

## Why

D-17 decision 4 (ownership enforced, not assumed) admits tempo's setters only through the §2-§4 machinery; T-P6-53 delivered the local-builder half. The call-result half is a separate interprocedural fact (a "fresh result" summary, the dual of `retains`), with its own soundness argument: the callee must keep no reference to what it returns (no store into module state, a capture, a parameter or a thrown value), on every path, including recursion.

## Read first

- spec 007 §1 (fresh storage, uniquely owned), §3 (escape), §4a (*The owned local builder*, *The `Date` setter*); `packages/front/src/value-sources.ts` (`isFreshStorage`, `isUniquelyOwned`); `packages/front/src/ownership/local.ts` (the `retains` fixpoint); `packages/front/src/lower/receiver-mutation.ts` (`admittedLocalBuilders`)
- T-P6-53's handoff (the alias grid, the conservative refusals)

## Instructions

1. Under its own CCR, state in spec 007 §1/§4a when a user call's result is fresh storage: a program-wide fixpoint over the callees' returns (every `return` expression uniquely owned, or a local the callee owns and only returns; a recursive callee is fresh only at the greatest fixpoint that is sound), never across an external, a lambda value or a method.
2. Implement it as a fact read by `admittedLocalBuilders` and the escape analysis, not a new list of node kinds.
3. Grid: tempo's shapes with a fresh-returning `date()`; refused rows for a callee that also stores the value (module array, captured cell, parameter field), returns a parameter on some path, or returns a module constant; Node vs Lean.

## Acceptance criteria

- [ ] tempo's `addDay` and `monthEnd` pass the ownership stage once `date()` extracts (their remaining refusals named in the handoff with codes) — `pnpm vitest run packages/front/test/call-result-provenance*.test.ts` → exit 0
- [ ] every refused row of the grid stays refused with its code; no row is modelled as a copy — `pnpm vitest run packages/translate/test/call-result-provenance*.test.ts` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Front-core mutation scope (D-16): `ownership/**`, `lower/receiver-mutation.ts`, `value-sources.ts`. Mutants are runner jobs (deferred by D-21); §7 implementer mutations are hand-applied.
- A callee that returns `cache ?? (cache = new Date())` or stores its result anywhere is NOT fresh; a callee refused at extraction contributes no fact (its body is not verified).

## Out of scope

- Local-time setters (T-P6-54); `date()`'s own refusals (clock T-P6-60, parse T-P6-55, `string | Date` T-P6-57, `undefined | null` T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

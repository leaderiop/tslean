---
id: T-P0-18
title: "Thrown-type unions, catch policy and built-in throws"
phase: P0
lane: front
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T23:34:53Z
size: M
priority: normal
depends_on: [T-P0-07, T-P0-10]
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/throws.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-004]
evidence: []
ccr: CCR-EL-126
---

# T-P0-18 — Thrown-type unions, catch policy and built-in throws

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-07](T-P0-07-lower-statements.md), [T-P0-10](T-P0-10-effects-trust.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-P0-19](T-P0-19-monomorphization.md)

## Goal

Every TsirFunction's `throws` is a **type** (the union of thrown value types, computed from `throw` statements, callees' `throws`, and built-in throws such as `reduce` on empty → TypeError, `repeat` negative → RangeError), and `catch (e)` is accepted only when the handler just rethrows or the thrown union is known and handled by tag. Otherwise it's refused (`TSL-E2xx`).

## Why

T-P2-06 needs the thrown type to instantiate `JsResult ε` (review I9). 08 D-7 decided the catch policy, but no task implemented it.

## Read first

- [08 D-7](../../../../.research/08-review.md)
- [JsString/Array reference](../../../reference/JSSTRING-ARRAY-semantics.md) (built-in throws)

## Deliverables

- `throws.ts` (fixpoint over the call graph, reusing T-P0-10's machinery) + tests

## Instructions

1. Built-in throws come from the registry entries (add a `throws` field to registry entries).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/throws.test.ts` passes
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- An external (opaque) callee throws `unknown`. A `catch` around it can only rethrow.

## Out of scope

- The Lean side (T-P2-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T02:05Z · omp-proc-m0-06 · in-progress → review
- Did: New `packages/front/src/throws.ts` — thrown-type fixpoint over the call graph (body `throw` value types, callee merge, opaque externals → `unknown`, registry `throws` field → named opaque errors such as `lib:es/Array#prototype.reduce` → `es/TypeError`); sets `TsirFunction.throws` per function and removes refusals with diagnostics. Catch policy (review D-7 / TSL-E239): a `catch` in a function whose thrown union contains `unknown` is refused — the D-7 rethrow-only escape is unrepresentable in v0 because the catch binding is unknown-typed and `throw e` already refuses at value level (TSL-E101), so only catches over known unions are accepted (see `knownCatch`). TSL-E240 refuses functions throwing several distinct types (v0 single-thrown-type limit; monomorphized sums are T-P2-06). Registry gains `throws?` on `LibraryModelEntry`; `Array#prototype.reduce` → TypeError. `extract.ts` wires analysis + refusal diagnostics into the annotate hook. Registered `TSL-E239`–`TSL-E240` in spec/components/008 revision 1.5 (CCR-EL-126) + spec/README Change History 1.128.
- Acceptance: `pnpm vitest run packages/front/test/throws.test.ts` → 7 passed (0 failed); `pnpm vitest run packages/front/test/` → 13 files / 131 tests passed; `pnpm check` → exit 0 (includes check-plan 150 tasks valid, front hygiene ok, tsir-determinism 2 files byte-identical, fixture types + Lean steps green); CCR reservation `ccr: CCR-EL-126` (re-pointed from EL-125 per §M0-17 at 53b95ee) — check-plan CCR gate green.
- Evidence: branch `tsl/T-P0-18-thrown-unions`, work commit + review flip commit on branch; spec/components/008-tsl-diagnostics.md (rev 1.5), spec/README.md (1.128), packages/front/test/throws.test.ts.
- Deviations: D-7's "rethrow-only" acceptance is refined to "known unions only" (documented in throws.ts header + 008 row): `throw e` on an unknown-typed binding cannot lower in v0 (TSL-E101, pre-existing), so a rethrowing handler is never extractable; refusing all catches over unknown unions is the honest equivalent. Touches grew beyond the listed four by: registry/index.ts + registry/es.ts (task Instruction 1 requires the `throws` field), diagnostics.ts (E239/E240 codes), fixtures/throws/* (test fixture, same pattern as fixtures/effects/).
- Open: T-P2-06 consumes single thrown types; multi-type functions resurface when throw sums monomorphize.
- Next: Reviewer — rebase onto main before merge; Change History keeps both my 1.128 and T-PS-02's 1.129 per §8 append order. The corpus contains no try/catch and no multi-throw functions, so no golden or census churn.

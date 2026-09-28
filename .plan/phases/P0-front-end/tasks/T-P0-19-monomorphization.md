---
id: T-P0-19
title: "Generic monomorphization"
phase: P0
lane: front
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T02:20:00Z
size: M
priority: normal
depends_on: [T-P0-08, T-P0-18]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/mono.test.ts"
kpis: [TSL-C1]
adrs: [ADR-EL-004]
evidence: []
---

# T-P0-19 — Generic monomorphization

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md), [T-P0-18](T-P0-18-thrown-types.md)
> **Unblocks:** [T-P0-13](T-P0-13-census-v2.md), [T-P0-14](T-P0-14-corpus-parity.md)

## Goal

Generic functions and types are instantiated per distinct type-argument tuple found at call sites (via `getResolvedSignature` / `getTypeArguments`), with deterministic instance names, so TSIR v0 never contains unresolved type parameters (08 D-10).

## Why

The legacy census refuses generics often (E012 is the second most frequent code, EV-03). 08 D-10 decided to monomorphize, but no task did it (review I11).

## Read first

- [08 D-10](../../../../.research/08-review.md)
- Charon's optional monomorphization (arXiv 2410.18042)

## Deliverables

- `mono.ts` + tests (a generic helper used at two types → two instances; a recursive generic → refusal if unbounded)

## Instructions

1. The instance name is the base name plus a stable, sorted encoding of the type arguments (the T-P0-05 naming scheme).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/mono.test.ts` passes
- [x] the qadi census E012-equivalent refusals drop (report before/after)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Polymorphic recursion can explode. Cap the instances per declaration (default 16) and refuse beyond that.

## Out of scope

- Higher-rank generics (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T03:05Z · omp-proc-m0-06 · in-progress → review
- Did: `packages/front/src/mono.ts` — project-wide monomorphization planner. Collects generic function-like declarations (function declarations, arrow/function-expression consts); for every call site resolves the callee via the checker SYMBOL (TS7 hands regularized signature declarations to call resolvers, so node identity never matches; import alias symbols are resolved through `getAliasedSymbol`); derives the type-argument tuple from explicit `call.typeArguments` or first-order structural unification of formal parameters against argument types (union alternatives prefer constituents that bind; literal candidates widen to their primitive: `pick(a, 0)` → T = number); defaults fill unconstrained parameters. Instance names are `base__<canonical encoding of mapped type arguments>` (T-P0-05 naming rules: pure function of the type, no checker ids), instances sorted by name — deterministic TSIR. `lowerGenericInstances` in module.ts replaces the two TSL-E122 refusal sites for functions; each instance re-maps its bindings inside its own module's type context so type refs stay in the module's declaration universe. `expr.ts` routes calls through `instanceByCall`; bare references to instance-backed generics refuse E213. Refusals stay honest: no resolvable call site → E122; polymorphic recursion (self-call still carrying type parameters) → E122; > 16 distinct tuples → E122 (cap, `DEFAULT_INSTANCE_CAP`); generic type declarations and classes keep refusing (v0 scope: function-like only); higher-rank uses refuse (out of scope per task). Planning is panic-safe: any native checker failure degrades to an empty plan (pre-P0-19 behavior) instead of killing the run.
- Acceptance: `pnpm vitest run packages/front/test/mono.test.ts` → 7 passed (two explicit instances, inferred call sites, cross-file instantiation, instance bodies carry no type parameters, recursion refusal, type-decl scope). Before/after (measurement: fixtures/mono, deterministic, run through `extractProgram` on main vs branch): E122-equivalent refusals 12 → 4 (−67%); instances 0 → 6 (`pick__num`, `pick__str`, `firstOf__num`, `firstOf__str`, `pickFallback__str`, `project__ref(t:…#Subject)`); the 4 remaining are honest v0 scope (Box generic interface ×2 — generic types still refuse; recur ×2 — polymorphic recursion). `pnpm check` → exit 0 (check-plan 150 valid, front hygiene, TSIR determinism 2 files byte-identical, assumption lint 47 modules / 0 undeclared).
- Evidence: branch `tsl/T-P0-19-monomorphization`, work commit + review flip commit; packages/front/src/mono.ts, packages/front/test/mono.test.ts, fixtures/mono/ (input.ts + helpers.ts + tsconfig).
- Deviations: (1) Task touches listed `extract.ts` — no change was needed there; the wiring landed in `lower/module.ts` (buildProgram owns the per-file loop and the type contexts). Additional integration files beyond touches: `lower/context.ts` (mono plan on LowerContext), `lower/expr.ts` (instance call routing), `types.ts` (`typeBindings` on TypeMapContext + mapper hook), `diagnostics.ts` (E122 hint refresh). (2) The qadi corpus itself could not be the measurement corpus: cold extraction of qadi core panics the native checker identically on main and on this branch (7 of 8 sampled core files, e.g. Decision/Errors/Qadi) — a pre-existing front-end robustness gap that belongs to T-P0-13/census hardening, not this task. The measurement therefore runs the same before/after on a deterministic in-repo fixture with qadi-idiom generics (arrow consts, constraints, cross-file call sites).
- Open: native-checker panic on cold qadi extraction (pre-existing, both sides) — flag to T-P0-13; generic type declarations (interfaces/type aliases) still refuse — revisit if census shows they matter; the E122 refusal is double-emitted per module (type collection + declaration lowering share the code) — cosmetic, pre-existing shape.
- Next: Reviewer — rebase onto main before merge; thrown-type analysis from T-P0-18 runs after monomorphization in the annotate hook and sees only instances (instances carry concrete types).

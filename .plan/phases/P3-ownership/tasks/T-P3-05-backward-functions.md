---
id: T-P3-05
title: "Owned-parameter mutation as backward functions"
phase: P3
lane: translate
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T11:05Z
size: L
priority: normal
depends_on: [T-P3-02, T-P2-06]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/translate/src/backward.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/translate/test/backward.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-05 — Owned-parameter mutation as backward functions

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md)
> **Unblocks:** [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

A function that mutates a parameter is accepted only if every call site passes a **uniquely owned** argument (a fresh allocation, or a local whose last use is this call) **and** the callee can't throw after the first mutation. The translator emits the callee returning `(result, updatedParam)`, and the caller rebinds the argument.

## Why

This is Aeneas's `&mut` technique adapted to JS (`.research/07 §2`). The throw-path restriction exists because JS keeps partial mutations on throw, while `ExceptT` would drop the updated state (review T5c).

## Read first

- `spec/components/007-ownership-tier1.md`
- [07 §2 backward functions](../../../../.research/07-aeneas-for-typescript.md)

## Deliverables

- front: call-site uniqueness + the throw-after-mutation check
- translate: the backward emission
- tests on both sides

## Instructions

1. Whole-program: uniqueness needs all call sites. Exported functions with unknown callers are refused (`TSL-E3xx`) unless a `//@ owns <param>` annotation is present, which becomes an ASSUMED contract.

## Acceptance criteria

- [ ] both test files pass
- [ ] a translated example builds in Lean, with a small proof that the caller sees the update
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Callbacks: a lambda that mutates its parameter, passed to `arr.forEach`, is refused in v0 (T-P3-06).

## Out of scope

- Aliased mutation (P8)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T12:10Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/front/src/ownership/params.ts` (new) — the whole-program call-site
  analysis: every `call` site (across all modules) of a function whose
  `EffectSummary.mutatesParams` is non-empty must pass, per mutated parameter, a
  uniquely owned argument — a fresh allocation (object/array literal, spreadUpdate) or a
  local whose LAST use in the caller is this call (last-use computed over span order,
  with the call site's own argument references excluded from the competition). Exported
  functions with unknown callers refuse (TSL-E301) unless the parameter is declared
  through the `//@ owns <param>` boundary (analysis option until the annotation scanner
  lands at T-P3-08): the boundary is an ASSUMED contract recorded in
  `assumedContracts`. Throw-path rule (spec 007 §8): a `throw` — or a call to a
  same-module function that throws — positioned after the first parameter mutation
  (span order) refuses with TSL-E307; throwing BEFORE the first mutation is accepted.
  `packages/translate/src/backward.ts` (new) — the backward emission: the signature
  becomes `TsLean.JsResult ε (result × updatedParam…)`, the mutated parameter is a
  do-mutable rebind (`let mut p := p`), checked ops bind monadically, and every `return`
  pairs the result with the parameters' final values; `emitBackwardCall` emits the
  caller's tuple binding plus the argument rebinding. The v0 subset is bare-rebind
  bodies (`let`, bare assigns, `return`); field-deep parameter writes and other forms
  THROW (never silently mis-emit). Backward functions carry REAL parameter types (not
  the forward `Value`) because the tuple and the proof consume them. Tests: 6 in
  `ownership-params.test.ts` (fresh allocation, last-use accept + reuse refuse, exported
  refuse + owns boundary, throw-after refuse, throw-before accept, determinism) and 4 in
  `backward.test.ts` (tuple signature/monadic bind/pairing, caller rebinding lines,
  unsupported shapes throw, and the Lean build).
- Acceptance: `pnpm vitest run packages/front/test/ownership-params.test.ts` → 6 passed;
  `pnpm vitest run packages/translate/test/backward.test.ts` → 4 passed — INCLUDING the
  translated example building in Lean: the emitted `bump` compiles via
  `lake build TsLean && lake env lean` with the #guard proof that the caller rebinds and
  sees the update (`bump (.int 41)` → the rebound name is `.int 42`); `pnpm check` exit
  0 (plan lint 156 tasks, front hygiene, tsc clean, goldens byte-identical, 0 undeclared
  assumptions); diff confined to the four deliverable files + the task file.
- Evidence: branch `tsl/T-P3-05-backward-fn` @ the review flip; commits "call-site
  uniqueness ..." and the hygiene fix.
- Deviations: (1) the `//@ owns <param>` scanner is T-P3-08's (specs.ts/extract.ts
  outside these touches); the boundary semantics live here as an analysis option. (2)
  No 008/CCR change: E301 and E307 are already registered (EL-COMP-008 rev 1.6,
  CCR-EL-132) and this task emits them without changing registered meanings.
  (3) Exposed two PRE-EXISTING forward-emitter defects while Lean-verifying (out of
  these touches, flagged for the T-P2-06 owners): `expr.ts` renders num ops as
  `TsLean.Num.add` but the library defines them in `TsLean.JsNum`, and its num-literal
  path emits a nonexistent `TsLean.Num.ofInt "1"` (string argument). The backward
  emitter renders its own expressions with the correct namespace and `(.int n)`
  literals. (4) The v0 backward subset is bare-rebind bodies; field-deep parameter
  mutation (the record-update encoding) and callback parameter mutation (T-P3-06) are
  the recorded frontiers.
- Open: the front-emitter namespace/ofInt defects (3) need a T-P2-06 follow-up before
  any Lean-compiled corpus translation.
- Next: T-P3-08 integrates both analyses and the annotation scanner; T-P3-06 owns the
  callback/capture refusals.

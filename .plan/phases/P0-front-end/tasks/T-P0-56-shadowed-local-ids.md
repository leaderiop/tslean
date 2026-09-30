---
id: T-P0-56
title: "Shadowed bindings share one LocalId: the per-function analyses keyed by LocalId conflate an inner binding with the outer one"
phase: P0
lane: front
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P0-54]
human_gate: null
touches:
  - "packages/front/src/ownership/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P0-56 — Shadowed bindings share one `LocalId`

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29), audit of the name-keyed tables of the lowering.

## Goal

The analyses that key facts by `LocalId` (the effect summary's `mutatesParams`, the ownership passes of spec 007: owned/borrowed/escaping locals, R-Alias, R-Exact, receiver mutation `refuseInPlaceMutation`, the lambda `foreignWrite` check) never merge the facts of two distinct bindings.

## Why

A `LocalId` is spelled from the source name (`l:<name>`, EL-COMP-005 §5.1), so a block-level `const x` that shadows a parameter `x` has the same id as the parameter. The emitted Lean is right (a Lean `let` shadows exactly like JavaScript), and T-P0-54 made the front-end's RESOLUTION symbol-based, but every analysis that walks the TSIR and keys by id treats the two bindings as one local. Merging is an over-approximation for "is this parameter mutated" (a write to the inner `x` counts as a write to the parameter: an over-refusal), but it is not known to be conservative for every rule: an owned inner binding and a borrowed parameter of the same spelling may yield an owned verdict for the parameter's writes. Also `scanCaptureMutations` (ownership/captures.ts) matches captured locals by NAME inside the lambda body, so a lambda-local binding spelled like a capture that the lambda assigns is refused TSL-E302 (an over-refusal).

## Instructions

1. Probe each analysis with a parameter shadowed by a block-level binding (field writes, element writes, aliasing, escape through return/record/closure) and measure every verdict against Node; record the probes and verdicts.
2. Fix by making the analyses scope-aware (walk with the §5.1 scopes, as `packages/front/src/tsir-scope.ts` does) or by giving shadowing bindings distinct ids (a TSIR-visible change: `l:x`, `l:x#2`… and the translator's `localName`); decide with the probes, record the decision.
3. Make `scanCaptureMutations` symbol-based (the checker's symbol of each assignment target against the captured bindings), like `lateCapturedWrite`.

## Acceptance criteria

- [ ] a probe per analysis (parameter shadowed by an inner binding): verdict recorded, Node-vs-model where a program extracts
- [ ] no verdict merges two bindings (regression tests that fail on `main` at T-P0-54 where one did)
- [ ] goldens regenerated with the generators, changes listed per declaration
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T14:40Z · omp-front-58 · todo → dropped (absorbed by T-P0-58)
- T-P0-58 gives every binding of a declaration its own `LocalId` (`l:x`, `l:x#2`…, EL-COMP-005 §5.1, CCR-EL-163) and the well-scopedness check rejects a second binding of an id on every extraction, so no analysis keyed by `LocalId` can merge two bindings (instruction 2, option "distinct ids"). Instruction 3: the lambda capture-write check is by the checker's symbol of each assignment target (`lower/expr.ts`), `scanCaptureMutations` is no longer used by the lowering.
- Probes and verdicts are in the T-P0-58 handoff (`innerOwned`: owned+borrowed on one id on main → disjoint; `lambdaCaptureAndLocal`: TSL-E302 over-refusal on main → extracted, Node-checked). Regression tests: `packages/front/test/scope.test.ts` ("T-P0-56: facts keyed by id never merge…"), fails on main.

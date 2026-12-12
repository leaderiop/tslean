---
id: T-P0-75
title: "An explicit-stack walk with an identity-keyed visited set (`while (stack.length > 0) { stack.pop() … }`) is refused TSL-E313: extract roleNames and flattenPermissions"
phase: P0
lane: front
status: in-progress
owner: wf54-impl-T-P0-75
claimed_at: 2026-12-12T20:40:37Z
size: L
priority: normal
depends_on: [T-P0-31, T-P0-74, T-P0-79]
human_gate: null
touches:
  - "packages/front/src/lower/**"
  - "packages/front/src/ownership/**"
  - "packages/front/test/explicit-stack-walk.test.ts"
  - "packages/front/test/fixtures/explicit-stack-walk/**"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-304
---

# T-P0-75 — Explicit-stack walks (TSL-E313)

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Found by:** wf43-impl-T-P0-31 (2026-12-11), after T-P0-31 made `Role<string>` a declaration.

## Goal

`apps/iterative-role-names.ts#roleNames` (and `#flattenPermissions` once T-P0-74 lifts its TSL-E110) walk a role graph with `const stack: Array<Role> = [self]; while (stack.length > 0) { const current = stack.pop(); … stack.push(parent) }` and a `seen = new Set<Role>()` keyed on object identity. Since T-P0-31 the parameter maps (`Role__str`), and the body is refused TSL-E313 (`Array#pop` mutates its receiver, the local `stack`). Extract the idiom soundly, or refuse it with a code that names the exact gap, and record why.

## Why

The legacy pipeline extracted this exact idiom by a narrow recognizer (`iterativeRoleSetWalk` in the retired `src/extract.ts`, CCR-EL-083/084): the result is a `Set`, so the visiting order is unobservable and the identity-keyed `seen` set only skips redundant work. T-P2-24 (the 15 IterativeRoleNames theorems) waits on these functions. Under value semantics `seen.has(current)` compares structurally, not by identity: that the result is still the same needs its own argument (two distinct same-shaped roles are visited once instead of twice, which a `Set` result does not observe).

## Read first

- `fixtures/apps/iterative-role-names.ts` (its header comment); the TSL-E313 refusal (`packages/front/src/ownership/`), T-P3-05 backward functions; T-P0-31 handoff.

## Acceptance criteria

- [ ] `apps/iterative-role-names.ts#roleNames` and `#flattenPermissions` absent from `refused` in `fixtures/golden/tsir/manifest.json`, with the soundness argument for the identity-keyed set recorded; or refused with a code that names the gap, with T-P2-24 re-planned
- [ ] `packages/front/test/receiver-mutation.test.ts`'s corpus census updated
- [ ] regenerated TSIR goldens → Lean corpus → digest (R3), qadi census (check-step 71) and DRT pin (check-step 80) in the same change
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T19:00Z · wf54-impl-T-P0-79 · todo → todo (re-plan note; depends_on += T-P0-79)
- T-P0-79 (branch `tsl/T-P0-79-unknown-stack-frame`, in review) implements the TAKING call of an owned local builder (`const x = b.pop()` / `b.shift()`, front `receiver-mutation.ts` `TAKING_MEMBERS`, translator `builders.ts` `TAKEN_ELEMENTS`, EL-COMP-007 §4a, CCR-EL-301), which T-P2-31 did not admit (statement form only).
- Measured on that branch: `apps/iterative-role-names.ts#roleNames` and `#flattenPermissions` move from TSL-E313 (`Array#pop` on the local `stack`) to TSL-E304 (the identity-keyed `seen = new Set<Role>()`). This task's pop/push part is therefore delivered by T-P0-79; what remains is the identity-keyed visited set (TSL-E304) and its soundness argument.
- Edge added: `depends_on` += T-P0-79 (same code paths, `packages/front/src/lower/**`). The planner should rewrite the Goal and acceptance once T-P0-79 is `done` (title and E313 wording are stale after it).

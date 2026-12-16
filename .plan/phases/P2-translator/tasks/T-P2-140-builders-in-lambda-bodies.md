---
id: T-P2-140
title: "Admit owned local builders declared inside a lambda body (its own frame), as T-P2-31 admits them in a function body"
phase: P2
lane: translate
status: claimed
owner: wf90-impl-T-P2-140
claimed_at: 2026-12-16T05:24Z
size: S
priority: normal
depends_on: [T-P2-31, T-P2-139]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/lambda-builders*.test.ts"
  - "packages/translate/test/fixtures/lambda-builders*/**"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/input.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-321
---

# T-P2-140 — Local builders in lambda bodies

> Filed by wf54-impl-T-P2-31 (PROTOCOL §6 step 5) from T-P2-31's open candidates (handoff deviation 5: the `insideLambda` fixture stays `TSL-E313`).

## Goal
`xs.map((x) => { const out = []; out.push(x); return out })`: a builder declared, updated and returned inside one lambda body, never captured from outside it, extracts as a rebinding inside the lambda's emitted body, with the same conditions as spec 007 §4a applied to the lambda's own frame.

## Read first
- `admittedLocalBuilders` and `localBuilderRebindings` (`packages/front/src/lower/receiver-mutation.ts`, `packages/translate/src/builders.ts`); the `insideLambda` / `readByClosure` fixtures

## Deliverables
- the admission run per frame (function body and each lambda block body), the translator's rebinding inside lambda bodies (`let mut` in a `do` block of the lambda);
- `insideLambda` moves to the extracted list with a Node `#guard`; `readByClosure` (a capture from an outer frame) stays `TSL-E313`;
- spec 007 §4a updated, with a CCR.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/lambda-builders.test.ts` exit 0; the frame-check mutation is killed by `readByClosure`
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A builder of an outer frame captured by the lambda must stay refused (the lambda may run any number of times, or never).

## Out of scope
- `genBlock` bodies (Effect generators) and the map write-back inside lambdas.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; `depends_on` += T-P2-139 (§8.1 rule 3: same-function overlap, ordered, not shared); acceptance test path moved to the task-prefixed file. Reason (judge): Gets a task-prefixed test file. Add `depends_on` T-P2-139: both change the same `REBINDINGS` functions in `builders.ts` and `receiver-mutation.ts`, a genuine same-function overlap.

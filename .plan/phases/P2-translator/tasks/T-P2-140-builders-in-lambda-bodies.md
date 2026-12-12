---
id: T-P2-140
title: "Admit owned local builders declared inside a lambda body (its own frame), as T-P2-31 admits them in a function body"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-31]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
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
- [ ] `npx vitest run packages/translate/test/local-builder-rebinding.test.ts` exit 0; the frame-check mutation is killed by `readByClosure`
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A builder of an outer frame captured by the lambda must stay refused (the lambda may run any number of times, or never).

## Out of scope
- `genBlock` bodies (Effect generators) and the map write-back inside lambdas.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

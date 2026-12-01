---
id: T-P0-57
title: "A module's externals omit the opaque external a modelled library entry falls back to"
phase: P0
lane: front
status: in-progress
owner: wf31-impl-T-P0-57
claimed_at: 2026-12-01T23:43:48Z
size: S
priority: normal
depends_on: [T-P0-54]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/fixtures/externals-from-lowered-calls/**"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/lower-module.test.ts"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/drt/pr.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P0-57 — Externals from the lowered calls

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29): the first draft of the TSIR well-scopedness check also required every `extCall.ext` to be declared by its module, and it failed on the corpus.

## Goal

Every `extCall` of a module names an external that module declares (`TsirModule.externals`), and the scope check of `packages/front/src/tsir-scope.ts` enforces it.

## Why

`collectExternals` (`lower/module.ts`) walks the SOURCE calls and skips every callee whose origin has a registry entry. A `modelled` entry whose call SHAPE the facade does not model (`xs.every((s, i) => …)`: the callback observes the index) is lowered to the opaque external instead (`unmodelledCallShape`, T-P0-29/T-P0-30), so the TSIR calls `x:es/ReadonlyArray#prototype.every` while the module's `externals` does not list it: `fixtures/golden/tsir/apps__field-path-shape.tsir.json` (`samePath`, `isStrictPrefix`) lists only `x:es/ReadonlyArray#prototype.slice`. The Lean corpus is unaffected (`gen-corpus-lean.mjs` derives `External.lean` from the call sites), but a consumer that reads `module.externals` (signatures, trust assumptions, reports) misses the external.

## Instructions

1. Derive a module's externals from the lowered TSIR `extCall`s (one entry per id, the signature from the call site as today), or add the fallback's external where the fallback is chosen.
2. Add the check to `scopeViolations`: an `extCall.ext` not declared by its module is a violation.
3. Regenerate the goldens; list the changed `externals`.

## Acceptance criteria

- [ ] `apps__field-path-shape` lists `x:es/ReadonlyArray#prototype.every`
- [ ] the scope check rejects an undeclared external (unit test) and passes on the corpus
- [ ] `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` after regeneration
- [ ] `pnpm check` exits 0
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/externals-from-lowered-calls.test.ts`, `packages/front/test/fixtures/externals-from-lowered-calls/**`, `packages/front/test/scope.test.ts`, `packages/front/test/lower-module.test.ts`, `packages/front/test/externals-register.test.ts`

### 2026-12-01T23:43Z · wf31-impl-T-P0-57 · todo → claimed (plan amendment, PROTOCOL §6.3)
- touches narrowed at claim: `packages/front/test/externals-register.test.ts` removed. Reason: it is in the `touches` of T-P3-10 (claimed, wf23-impl-T-P3-10), so §3 rule 4 made this task ineligible with it; this task does not need to edit it (the register is already derived from the lowered `extCall`s since T-BUG-06, 36969c51).

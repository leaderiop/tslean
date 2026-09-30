---
id: T-P3-11
title: "Enforce R-Exact (TSL-E305) in extraction under a sixth realm assumption (H-12 option b): declared properties are own, enumerable data properties"
phase: P3
lane: front
status: in-progress
owner: omp-own-311
claimed_at: 2026-09-30T12:00Z
size: M
priority: normal
depends_on: [T-P3-08]
human_gate: H-12
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/front/test/fixtures/ownership-integration/**"
  - "fixtures/golden/tsir/**"
  - "proof/TsLeanProofs/SimplifyPolicy.lean"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "scripts/gen-tsir-goldens.mjs"
  - "packages/front/test/spread-merge.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - ".plan/reports/P2-proof-port/T-P2-11f.md"
  - ".plan/phases/P2-translator/tasks/T-P2-10-cli-verify-report.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-13-exact-assumption-kind.md"
  - ".plan/phases/P3-ownership/tasks/T-P3-14-widening-flow-guard.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-162
---

# T-P3-11 — Enforce R-Exact in extraction under a sixth realm assumption

> **Status:** `todo` (H-12 resolved 2026-09-29, option **b**) · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-08](T-P3-08-ownership-integration.md) (the passes are wired; R-Exact is computed, not enforced)

## Goal

T-P3-08 runs the exactness analysis on every extraction and reports its findings (`ExtractResult.exactnessFindings`); the option `enforceExactness` turns them into `TSL-E305` refusals and is off by default. On `fixtures/apps` enforcement refuses exactly `simplify-policy#simplify` (the subject of 25 merged theorems in `proof/TsLeanProofs/SimplifyPolicy.lean`) and `payment-service#withStoredReceipt`: both spread a parameter-derived record (`{ ...rule, condition: … }`, `{ ...state, payments }`), and a spread copies OWN enumerable properties only (Node: `Object.create({ effect: "Deny" }, …)` loses `effect`).

The human owner resolved H-12 with **option (b)** ([DECISIONS-NEEDED](../../../DECISIONS-NEEDED.md), resolution log 2026-09-29): add a **sixth named realm assumption** to spec 007 §10, *"declared properties are own, enumerable data properties"*, under a CCR. Spreads over declared-shape values stay extracted and their theorems stay, **conditional on the stated assumption**. R-Exact is then **enforced** for everything the assumption does not cover. This task carries that decision out.

## Deliverables

1. **Spec (CCR reserved in the claim commit, PROTOCOL §8).** EL-COMP-007 §10 states SIX realm assumptions verbatim, the sixth being "declared properties are own, enumerable data properties" (the exact wording is fixed here and reused byte for byte by `realm.ts` and every report); §6 states the admitted case: a spread (object spread, and the spread sources of `spreadMerge`) whose source is a non-exact value of a declared record type is admitted under realm assumption 6 when it is in FIRST position (every later explicit field overrides it), as H-12 option (b) states it; any wider admission (a later-position spread) needs its own soundness argument written into the CCR, or stays refused. The result of such a spread is still NOT exact (its runtime key set may carry the source's excess own keys), so reflection over it (`Object.keys`/`values`/`entries`/`getOwnPropertyNames`/`getOwnPropertyDescriptors`, `Object.assign` sources, `JSON.stringify`, a further spread into a reflected value) stays refused with `TSL-E305`. §13 moves R-Exact to "enforced". EL-COMP-008: `TSL-E305` is produced (no longer only under an option). EL-COMP-005 §7 if it counts the realm assumptions. The Node counterexample (the `Object.create` witness) is recorded in §10 as what the assumption excludes.
2. **Front-end.** `realm.ts`: `REALM_ASSUMPTIONS` gains the sixth entry, `a:realm.6`; every TSIR module carries `a:realm.1`…`a:realm.6`. `exact.ts`: the first-position spread over a declared-shape non-exact value is no longer a finding; every other R-Exact finding is unchanged. `extract.ts` / `integrate.ts`: enforcement ON by default (remove `enforceExactness`, or keep it only as a test-only opt-OUT pinned like `reportOwnershipOnly` in `receiver-mutation.test.ts`, never set by production code).
3. **Explicit reliance, per declaration.** A declaration whose extraction depends on assumption 6 is NAMED in the output, not only covered by the module-wide `a:realm.6`: extraction records, for each admitted spread, a located, deterministic reliance on `a:realm.6` for its declaration (e.g. a `realm` assumption at the spread's span whose note names the rule, or an `ExtractResult` field the report consumes; pick one, specify it in the CCR, keep `tsir/0` per EL-COMP-005 §8 or bump it with the justification). On `fixtures/apps` exactly `simplify-policy#simplify` and `payment-service#withStoredReceipt` carry it. `proof/TsLeanProofs/SimplifyPolicy.lean`: the module docstring states that the 25 theorems about `simplify` (listed in the H-12 row) hold under realm assumption 6 (and the other five); theorem statements stay byte-identical, `#print axioms` unchanged. `withStoredReceipt` has no theorem; its TSIR reliance is its report entry. (When T-P2-10's `tsl-report/0` lands it lists these per-declaration reliances; note it in T-P2-10's handoff log if it is not done by then.)
4. **`//@ exact <param>`.** The annotation scanner (`exactParamNames` exists in `exact.ts`; `specs.ts` scans `//@ requires`/`ensures` only), with the ASSUMED boundary recorded as an assumption. `specs.ts` is also in T-PS-12's `touches`: claim after T-PS-12 is done (PROTOCOL §3.4), or split this deliverable into its own task if that blocks you, and log it.

## Acceptance criteria

- [ ] spec 007 §10 lists six realm assumptions verbatim, §6 the admitted first-position spread and the still-refused reflection over its result; CCR row in `spec/README.md` cited in 007 (and 005/008 where changed); `check-registries`/`check-links`/`check-ccr` exit 0
- [ ] every TSIR module (goldens regenerated) carries `a:realm.1`…`a:realm.6`; `ownership-integration.test.ts` / `ownership-realm.test.ts` pin the six notes verbatim against `REALM_ASSUMPTIONS`
- [ ] enforcement is the default; the census (`fixtures/apps`, all outcomes vs `main`) records every changed declaration: expected none (`simplify`, `withStoredReceipt` stay extracted), and `exactnessFindings` on `fixtures/apps` is empty; any other change is listed with its reason
- [ ] `simplify-policy#simplify` and `payment-service#withStoredReceipt` carry the located, per-declaration reliance on `a:realm.6`, and no other `fixtures/apps` declaration does (test)
- [ ] negative tests (each fails before the change where applicable): a spread over a non-exact value followed by `Object.keys`/`JSON.stringify`/`Object.assign` of the result → `TSL-E305`; a non-first-position spread over a non-exact value → `TSL-E305` (unless the CCR admits it with its argument); a first-position spread over a parameter → extracted with the reliance; the `Object.create` witness documented as outside assumption 6 (Node shows the divergence; the test names it)
- [ ] `lake build TsLeanProofs` exit 0, `SimplifyPolicy.lean` statements byte-identical (docstring change only), `check-lean-axioms TsLeanProofs` clean
- [ ] `pnpm check` exits 0; generators `--check` twice byte-identical; PROTOCOL §7 satisfied

## Pitfalls

- The assumption covers how DECLARED properties are stored (own, enumerable, data), not WHICH keys exist: excess own keys from structural typing are still possible, so a spread result is never exact.
- Do not widen R-Exact's admitted set beyond the decision silently; every admitted shape is named in §6 and has a test.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T22:50Z · omp-reviewer · needs-human → todo (H-12 resolved, option b)
- The human owner resolved H-12 with option (b) (DECISIONS-NEEDED resolution log, 2026-09-29): a sixth realm assumption "declared properties are own, enumerable data properties" in spec 007 §10 under a CCR; spreads over declared-shape values stay extracted, their theorems conditional on the stated assumption; R-Exact enforced for everything else. Task text rewritten to implement (b) (the (a)/(c) branches are gone); size S → M (spec + analysis + per-declaration reliance + goldens + proof docstring). `human_gate: H-12` kept for traceability (resolved, so it does not block eligibility). CCR not reserved yet: reserve it in the claim commit.

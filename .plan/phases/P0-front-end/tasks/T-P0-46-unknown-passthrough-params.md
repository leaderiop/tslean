---
id: T-P0-46
title: "`unknown`-typed parameter/field that is only passed through (hasCustom) is refused (TSL-E101): carry it as a `TsLean.Unknown` value (T-P0-45's carrier, option (a)) or keep the refusal with a documented reason"
phase: P0
lane: front
status: in-progress
owner: wf77-impl-T-P0-46
claimed_at: 2026-12-15T18:16Z
size: M
priority: normal
depends_on: [T-P0-45, T-P0-79]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/unknown-passthrough*.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough*/**"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/fixtures/unknown-passthrough-params/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "proof/TsLeanProofs/PolicyRelationshipSignature.lean"
  - ".plan/reports/P2-proof-port/T-P2-11d.md"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/record-field-accounting.test.ts"
  - "packages/front/test/fixtures/record-refusal/input.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/unknown-holder-records.test.ts"
  - "packages/front/test/fixtures/unknown-holder-records/refused.ts"
  - "packages/front/test/unknown-inspection.test.ts"
  - "packages/front/test/fixtures/unknown-inspection/input.ts"
  - "packages/front/test/fixtures/unknown-inspection/refused.ts"
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S2]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-315
---

# T-P0-46 — `unknown`-typed passthrough parameter (`hasCustom`) is refused

## Goal

`fixtures/apps/policy-relationship-signature.ts#hasCustom(name, params?: unknown, options?)` (declaration `v:apps/policy-relationship-signature.ts#hasCustom`, `manifest.json` `refused`, code `TSL-E101`) either extracts, so its three legacy theorems (`hasCustom_params_preserved`, `hasCustom_omitted_params_is_none`, `hasCustom_fields_preserved`, INV-PILOT-012, `proof/Proof/PolicyRelationshipSignature.lean`) can be ported, or the refusal is kept and the reason recorded here as the decision.

## Why

Found by T-P2-11d: the three theorems are the only ones of 21 in that task that cannot be claimed. `unknown` is refused wholesale (`types.ts`: `TypeFlags.Unknown` -> `TSL-E101`), even where the value is never inspected. The legacy proof made the same point with an uninterpreted `Unknown` type: passthrough needs no structure on the payload.

## Read first

- `packages/front/src/types.ts` (the `TSL-E101` site), `lean/TsLean/Value.lean` (`TslValue`, `TslValue.undef`), `fixtures/apps/policy-relationship-signature.ts` lines 96-115.
- `.plan/reports/P2-proof-port/T-P2-11d.md` (Refused section).

## Instructions

1. Decide: (a) map `unknown` to `TslValue` (the value model already has `undef`, so `params === undefined` is decidable and `null`/`undefined` conflation must be checked against T-P0-37) with every use other than passthrough/`=== undefined` still refused; or (b) keep the refusal (record why in spec 008/016).
2. If (a): tests for parameter, field, optional-field positions (extract + real Lean), census before/after, then a proof-port follow-up restating the three theorems over the emitted `hasCustom` (`params` field value, never the record's Lean type).

## Acceptance criteria

- [ ] `hasCustom` extracts and builds in `TsLeanCorpus.Apps.PolicyRelationshipSignature` (or the refusal is documented as final and the three theorems are recorded obsolete)
- [ ] the three legacy theorems (`hasCustom_params_preserved`, `hasCustom_omitted_params_is_none`, `hasCustom_fields_preserved`) are restated and proved over the emitted `hasCustom` in `proof/TsLeanProofs/PolicyRelationshipSignature.lean` (or recorded obsolete with the final-refusal reason in `.plan/reports/P2-proof-port/T-P2-11d.md`); this task gates T-P2-EXIT (reviewer amendment: it is the counterpart obligation T-P2-11d could not meet)
- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] `pnpm check` exits 0

## Out of scope

- Inspecting/narrowing `unknown` (`typeof`, `instanceof`): still refused.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo (plan amendment, PROTOCOL §6.3: re-scoped as a dependent slice of the one `unknown` construct)
- H-14 (owner, 2026-12-01): `unknown` is one ADR-EL-001 construct with one carrier, `TsLean.Unknown`, owned by T-P0-45. This task becomes the **passthrough slice on that carrier** (its option (a), on `TsLean.Unknown` instead of `TslValue`); the `TslValue` / opaque-payload option is **withdrawn** (`TslValue` is the DRT wire view: no `null`, no `other` case). Option (b), keeping the refusal with a recorded reason, stays available if the carrier cannot express `params === undefined` faithfully.
- `depends_on` += T-P0-45 (the carrier); title amended accordingly; `adrs` += ADR-EL-001. Instruction 1's choice (a) now reads "map `unknown` to `TsLean.Unknown`, with every use other than passthrough and `=== undefined` refused unless T-P0-45 admits it". The "Out of scope: inspecting/narrowing `unknown`" line now means: narrowing is T-P0-45's, not this task's.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/unknown-passthrough-params.test.ts`, `packages/translate/test/fixtures/unknown-passthrough-params/**`

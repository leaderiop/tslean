---
id: T-P5-22
title: "Specify the schema input-domain discharge (EL-COMP-005 manifest, EL-COMP-009 §8.6, EL-COMP-013 §4)"
phase: P5
lane: adapters
status: claimed
owner: wf113-impl-T-P5-22
claimed_at: "2026-12-18T12:35:22Z"
size: S
priority: normal
depends_on: [T-P5-12, T-P6-52]
human_gate: null
touches:
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: [ADR-EL-016, ADR-EL-014]
evidence: []
ccr: CCR-EL-343
---

# T-P5-22 — Specify the schema input-domain discharge (EL-COMP-005 manifest, EL-COMP-009 §8.6, EL-COMP-013 §4)

> **Status:** `claimed` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-12](T-P5-12-schema-domain-report-wiring.md), [T-P6-52](../../P6-generality/tasks/T-P6-52-date-objects-realm-7.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

The normative specs describe what T-P5-12 shipped: the golden manifest's `schemaDomains` rows, the DRT report's `inputDomains` discharges and schema-drawn inputs, and the verify register's `input-domain` entries with their `discharge`.

## Why

T-P5-12 wired schema input domains through extraction, DRT and `verify` without a spec change, because its `touches` named no spec doc and EL-COMP-013 was held by T-P6-52 (filed by wf109-impl-T-P5-12, PROTOCOL §6 step 5). What the code does now and the specs do not say:

- the golden manifest (`tsir-goldens/1`, `packages/tsir/src/goldens.ts`) has an optional `schemaDomains` array: `{decl, param, paramName, schema: {module, name, exported}, span}` per parameter of an extracted function declared with an Effect schema's decoded type, sorted by declaration then parameter; decoded strictly;
- `tsl-drt-report/1` has `inputDomains`: one `InputDomainDischarge` (`decl, param, schemaId, before: "ASSUMED", after: "validated" | "ASSUMED", cases, outside, reason`) per domain of a declaration the run read, sorted; a parameter whose schema loads is drawn from the schema (`schemaArgumentsArbitrary`: no directed pool and no correlation for the tuple), every other one from its TSIR type with the module's literal pools; a not-run declaration's domain is ASSUMED;
- `tsl-report/1` register: kind `input-domain`, id `s:<module>#<fn>.<param name>`, scope `declaration`, with an optional `discharge: {before, after, reason, schema, evidence}`; `evidence` is the DRT record `verify` read (for the corpus, `.reports/tsl/drt/pr.json`: profile, seed, verdict, freshness by `tsirHash`, the discharge record, the declaration's divergences and harness count) or `null`; `after` is `claims.judgeInputDomain(evidence)` and `claimInvariants` re-judges it; the entry's level stays ASSUMED (D-08).

## Read first

- `packages/cli/src/claims.ts` `judgeInputDomain`, `dischargeViolations`; `packages/cli/src/commands/verify.ts` `inputDomainEvidence`, the `schemaDomains` block of `assembleReport`
- `packages/drt/src/run.ts` `caseArbitrary`, `inputDomainDischarges`, `DrtReport.inputDomains`
- the T-P5-12 handoff

## Deliverables

- EL-COMP-005: the manifest's `schemaDomains` key (§8 goldens);
- EL-COMP-009 §8.6: `inputDomains` and the schema-drawn generator (§8.7 if the generator section lists draws);
- EL-COMP-013 §4: the `input-domain` kind row and the `discharge` field with its rule; §6: `validateReport` and `claimInvariants` check it;
- EL-COMP-011 §6: "ASSUMED unless validated" points at the mechanism;
- one CCR-EL row (reserve in the claim commit) cited in each doc's Change History.

## Instructions

1. Describe the shipped behaviour; change no code. If the code and a spec disagree, follow PROTOCOL §10.

## Acceptance criteria

- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- EL-COMP-013 is in T-P6-52's touches: claim only after it is `done`.

## Out of scope

- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

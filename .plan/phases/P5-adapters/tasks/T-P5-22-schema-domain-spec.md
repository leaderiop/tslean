---
id: T-P5-22
title: "Specify the schema input-domain discharge (EL-COMP-005 manifest, EL-COMP-009 §8.6, EL-COMP-013 §4)"
phase: P5
lane: adapters
status: review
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

> **Status:** `review` · **Size:** S · **Lane:** adapters · **Priority:** normal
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

- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- EL-COMP-013 is in T-P6-52's touches: claim only after it is `done`.

## Out of scope

- Any code change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
26a96793c plan(claim): T-P5-22 [wf113-impl-T-P5-22] (CCR-EL-343 reserved)

### 2026-12-18T13:45Z · wf113-impl-T-P5-22 · claimed → in-progress → review
- Did (specification only, no code; every statement checked against the shipped code: `packages/tsir/src/goldens.ts` `decodeManifest`, `packages/cli/src/corpus.ts` `tsirGoldenFiles`, `packages/drt/src/run.ts` `caseArbitrary`/`inputDomainsOf`/`finalizeReport`/`mergeReports`, `packages/drt/src/schema.ts`, `packages/cli/src/pipeline/drt-corpus.ts` `withSchemaDomains`, `packages/cli/src/claims.ts` `judgeInputDomain`/`dischargeViolations`, `packages/cli/src/commands/verify.ts` `inputDomainEvidence`/`assembleReport`/`validateReport`), CCR-EL-343:
  - EL-COMP-005 1.33 §8.2: bullet *The golden manifest's schema input domains*: the optional `schemaDomains` key, row shape, sort, strict decoding, absence = none; a manifest key, no TSIR version step.
  - EL-COMP-009 1.24 §8.6: paragraph *The input domains*: `inputDomains` `{decl, param, schemaId, drawn, cases, outside}`, sorted, raw evidence with no level, not-run / type-drawn = 0 cases, merge, not pinned, the `drt` print line; §8.7: bullet *Schema-drawn parameters* (`schemaArgumentsArbitrary`, no directed pool, no tie).
  - EL-COMP-013 1.17 §4: register row `input-domain` (`s:<module>#<fn>.<param name>`, scope declaration) and paragraph *Input-domain discharge* (the `discharge` record, the evidence record and its source `.reports/tsl/drt/pr.json`, the `judgeInputDomain` rule, level stays ASSUMED, `verify --project` reads none, the text-summary line); §6: `validateReport` admits `discharge` with exactly its keys, `claimInvariants` re-judges every discharge and refuses one on another kind.
  - EL-COMP-011 1.14 §6: "ASSUMED unless validated" points at the mechanism.
  - `spec/README.md` 1.347: CCR-EL-343 entry.
- Code vs spec: one difference with the task text, not with any spec: the task's *Why* describes the DRT report's `inputDomains` as `InputDomainDischarge` (`before`/`after`/`reason`); T-P5-12's final commit 138b578cf changed it to raw evidence (`drawn`, `cases`, `outside`, no level) with the judgement in `claims.judgeInputDomain`. The spec describes the shipped code (Instructions 1). No PROTOCOL §10 conflict.
- Acceptance:
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 288 active links OK; 337 registered, 337 cited, coverage OK)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b) applies: spec docs and the task file only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (756 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P5-22` → exit 0. No generator's output can change (no code or fixture changed).
- Pre-review gate: no `packages/<pkg>/` file changed and no check-step input changed (no check-step reads these spec docs). The tests that read spec docs: `npx vitest run packages/cli/test/report.test.ts packages/front/test/t-p5-17-effect-sequential-assumption.test.ts packages/tsir/test/schema.test.ts tests/check-plan.test.ts tests/mutation-ledger.test.ts` → 5 files, 382 passed (load 3.2).
- Implementer mutations: none applicable (no guard, branch, refusal or fallback added; specification text only).
- Open: none. / Next: T-P5-EXIT.

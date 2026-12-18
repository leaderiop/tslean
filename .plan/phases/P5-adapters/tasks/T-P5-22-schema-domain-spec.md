---
id: T-P5-22
title: "Specify the schema input-domain discharge (EL-COMP-005 manifest, EL-COMP-009 §8.6, EL-COMP-013 §4)"
phase: P5
lane: adapters
status: done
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

> **Status:** `done` · **Size:** S · **Lane:** adapters · **Priority:** normal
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-18T14:30Z · wf113-rev-T-P5-22 · review → approved (train)
- §9 step 1: diff = 4 spec docs + `spec/README.md` + the task file; no code, golden or report (Out of scope held). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P5-22` → exit 0 (6 paths inside touches on main). No §8.1 hub held. Every new statement checked against the code, independently of the implementer's log: `packages/tsir/src/goldens.ts` (`GoldenSchemaDomain`, strict `record(...)` decoding of `schemaDomains`, optional key), `packages/cli/src/corpus.ts` `tsirGoldenFiles` (extracted-only filter, decl-then-param sort, key always written; also used by `extract --out`), `packages/front/src/adapters/effect.ts` `schemaInputDomains` (span = the parameter node), `packages/drt/src/run.ts` `caseArbitrary`/`inputDomainsOf`/`finalizeReport`/`mergeReports`, `packages/drt/src/schema.ts` (`schemaArgumentsArbitrary`, `loadSchema`, `dischargeInputDomain`), `packages/cli/src/pipeline/drt-corpus.ts` `withSchemaDomains`, `packages/cli/src/commands/drt.ts:430` print line, `packages/cli/src/claims.ts` `judgeInputDomain`/`dischargeViolations`, `packages/cli/src/commands/verify.ts` `inputDomainEvidence`/`assembleReport`/`validateReport`/`textSummary` and `DRT_EVIDENCE` (corpus layout only, `--project` → null → "no DRT report to rest on"). All match.
- Deviation judged: the task's *Why* lists `before`/`after`/`reason` on the DRT report's `inputDomains`; reproduced that the shipped `DrtInputDomain` is `{decl, param, schemaId, drawn, cases, outside}` and the judgement is `claims.judgeInputDomain`; the spec follows the code (Instruction 1). Accepted; no §10 conflict.
- Non-blocking notes (no change requested): (1) the front end records `typeof X.Type` (directly or through a non-generic alias) for any top-level initialised const X, not only an Effect schema; EL-COMP-009 §8.6 already covers the non-schema case (`Schema.isSchema` fails → `drawn: type`). (2) EL-COMP-011 §6 summarises the `validated` rule without the no-divergence/no-harness conditions; the full rule is normative in EL-COMP-013 §4.
- §9 step 2 (acceptance, rebased tree): `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 288 links OK; 337 registered, 337 cited).
- §9 step 3 probes (each restored with `git checkout -- spec/`): CCR-EL-343 citations removed from the four component docs → check-ccr FAIL "CCR-EL-343 registered but never cited" (killed); README entry id corrupted → check-ccr FAIL "CCR-EL-343 cited but not in the Document History register" (killed); README entry names T-P5-99 → check-plan error "CCR-EL-343 is already registered by T-P5-99" (killed). 3/3 killed, 0 survivors.
- §9 step 4/5 (pre-merge gate, rebased onto main 57cfc50e1; load 8.2): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (757 tasks valid); no generator output can change; no `packages/<pkg>/` file touched and no check-step input changed; spec-reading tests `npx vitest run packages/cli/test/report.test.ts packages/front/test/t-p5-17-effect-sequential-assumption.test.ts packages/tsir/test/schema.test.ts tests/check-plan.test.ts tests/mutation-ledger.test.ts` → 5 files, 382 passed.
- R4: the task lists no regenerated artifact; nothing to regenerate.
- Full gate: not run (merge train §9.1; not a solo exception). baseline-only: n/a until the train's run.
- Verdict: approved (train)
train: ready

### 2026-12-18T14:13Z · wf113-train-1 · review → done
- Merge train wf113-train-1 (§9.1), carrying T-P5-22 then T-P6-53; not the reviewer of either task. Boarded on main 0a20ec5d1 with head 39f7adb11 (handoff ends `train: ready`). Stack position 1: the two commits cherry-picked cleanly onto main 0a20ec5d1; branch head becomes the stack commit d571ecf5c, then this entry.
- R4 applied once on the stack top (T-P6-53's branch, see its handoff): TSIR goldens, Lean corpus and generality census fresh (`--check` exit 0), nothing regenerated; this task lists no regenerated artifact.
- full gate: train wf113-train-1, `pnpm check` exit 0 on the stack top 47adf6d75 (run-check: all steps passed; vitest 17421 passed, 3 failed = the 3 known `evaluate-decision.differential` KNOWN-FAILURE tests; baseline-only: yes). Load during the run: 1-min peak about 29, 8.2 at the end.
- `pnpm check` exits 0 ticked from that run. Main did not move during the gate.

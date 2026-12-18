---
id: T-P5-12
title: "Wire schema input domains into the DRT run and the verify report (ASSUMED → validated)"
phase: P5
lane: adapters
status: done
owner: wf109-impl-T-P5-12
claimed_at: 2026-12-18T01:42:44Z
size: M
priority: normal
depends_on: [T-P5-07, T-P5-11]
human_gate: null
touches:
  - "packages/drt/src/run.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "fixtures/apps/schema-input-domain.ts"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/index.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/tsir/src/goldens.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: [ADR-EL-016, ADR-EL-014]
evidence: []
ccr: CCR-EL-337
---

# T-P5-12 — Wire schema input domains into the DRT run and the verify report (ASSUMED → validated)

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-07](T-P5-07-schema-inputs.md), [T-P5-11](T-P5-11-effect-drt-gate-wiring.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

`pnpm ts-lean drt` draws every parameter the front end records as a schema input domain from its schema, and the verify report lists that parameter's input-domain assumption as **validated** (with the DRT evidence) instead of ASSUMED, for at least one VERIFIED corpus function.

## Why

T-P5-07 delivered the two halves inside its `touches`: `schemaInputDomains` (`packages/front/src/adapters/effect.ts`: a parameter declared `typeof S.Type`, directly or through same-module aliases: a syntax-only candidate keyed by same-module names; whether the const is an Effect Schema is checked at load by `loadSchema` (`Schema.isSchema`) in `packages/drt/src/schema.ts`) and `packages/drt/src/schema.ts` (Effect's unstable Arbitrary behind a fast-check adapter, `schemaArgumentsArbitrary`, `dischargeInputDomain` / `describeDischarge` producing `ASSUMED → validated`). It could not reach "the report": (1) no corpus function with a schema-typed parameter is extracted today (the eight the recognizer finds, `describeRole`, `describeObligation`, `describeSignature`, `eq`/`neq`/`valueRefKind`, `refText`/`isPathRef`, are refused TSL-E108/E106/E103/E101 by the type mapper, `.reports/tsl/verify/report.json`), so a corpus fixture whose schema maps (a `Schema.Struct` of scalar fields does: `typeof Order.Type` extracts as a record) is needed; (2) `caseArbitrary` lives in `packages/drt/src/run.ts`, which T-P5-11 owns; (3) the register and its claim level are `packages/cli/src/claims.ts` (`judgeAssumption` is ASSUMED for every entry) and `verify.ts` (`assembleReport`), with the `tsl-report/1` invariants of D-08.

## Read first

- `packages/drt/src/schema.ts` and `packages/drt/test/schema.test.ts` (T-P5-07)
- `packages/front/src/adapters/effect.ts` `schemaInputDomains`
- `packages/drt/src/run.ts` `caseArbitrary`, `DrtFunction`, `DrtReport`; `packages/cli/src/claims.ts` `judgeAssumption`; `packages/cli/src/commands/verify.ts` `assembleReport`
- `.tasks/decisions/D-08-claim-levels.md` (claim levels; a new level or a discharge field changes the report schemas)
- EL-COMP-011 §6 (the decode boundary is ASSUMED unless validated)

## Deliverables

- a corpus fixture with a verified function whose parameter is an exported schema's decoded type (provenance row in `fixtures/README.md`), and the regenerated TSIR goldens, Lean corpus and digest;
- `DrtFunction` carries the function's schema domains (loaded schema values); `caseArbitrary` uses `schemaArgumentsArbitrary` for them; the DRT report records one `InputDomainDischarge` per domain;
- the verify report records the input-domain assumption of that parameter and its discharge (`validated`, with the DRT evidence it rests on), with the claim-level rule and the report invariant that a `validated` entry needs a passing DRT run whose cases were drawn from the schema.

## Instructions

1. Decide with D-08 whether `validated` is a new judgement of a register entry or a discharge field beside ASSUMED; if it needs a superseding decision, follow PROTOCOL §10.

## Acceptance criteria

- [x] `pnpm ts-lean verify --gate` on the corpus lists the fixture's schema-typed parameter with `ASSUMED → validated`; the digest's claims change is justified in the handoff (PROTOCOL §8 R3)
- [x] a mutation that draws that parameter from its TSIR type instead of its schema leaves it ASSUMED
- [x] `pnpm check` exits 0 on the branch (full gate: train wf109-train-4, exit 0), and PROTOCOL §7 Definition of Done is satisfied (implementer part: see handoff)
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the TSIR goldens and Lean corpus and before the digest, which reads the pin (TSIR goldens → Lean corpus → re-pin → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- `effect/unstable/arbitrary` is imported only by `packages/drt/src/schema.ts`, pinned (`PINNED_EFFECT_VERSION`); keep it that way.
- A schema that is not exported has no runtime value the harness can reach: it stays ASSUMED (`dischargeInputDomain`).

## Out of scope

- Making the currently refused schema shapes extract (`Schema.Union`-backed `typeof X.Type`, branded refinements): type-mapper work.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-18T02:55Z · wf109-impl-T-P5-12 · claimed → review
- Did: D-08 decision (Instructions 1): `validated` is a **discharge field beside ASSUMED**, not a new claim level. Every register entry stays `level: "ASSUMED"`, so no superseding decision is needed (§10 not triggered). Data path, mirroring `realmReliances`:
  - front `schemaInputDomains` is exported from `packages/front/src/index.ts`;
  - the CLI extraction door captures it in `onLoaded` (`packages/cli/src/pipeline/extract.ts`);
  - `tsirGoldenFiles` (`packages/cli/src/corpus.ts`) writes the manifest's optional `schemaDomains` (`{decl, param, paramName, schema:{module,name,exported}, span}`), keeping only extracted in-scope functions, sorted by decl then param; `packages/tsir/src/goldens.ts` decodes it strictly;
  - `ts-lean drt` loads the exported schemas (`withSchemaDomains`, `packages/cli/src/pipeline/drt-corpus.ts`) into `DrtFunction.schemaDomains`;
  - `caseArbitrary` (`packages/drt/src/run.ts`) draws from `schemaArgumentsArbitrary` when any domain's schema loaded, and otherwise keeps the type/literal-pool path;
  - the DRT report gains `inputDomains`: one **raw evidence record** per domain, `{decl, param, schemaId, drawn: "schema"|"type", cases, outside}`, sorted, deduped by `mergeReports`, with not-run declarations included. It holds no claim-level word, because check-step 90 refuses one in the DRT report (D-08: the DRT report is raw evidence);
  - `verify` (`packages/cli/src/commands/verify.ts`) registers one `input-domain` entry per manifest row of an extracted declaration (`s:<module>#<fn>.<param>`, scope declaration, source at the parameter) with `discharge {before: "ASSUMED", after, reason, schema, evidence}`. The evidence is read from the committed pin `.reports/tsl/drt/pr.json` (corpus layout only) and is fresh only when its `tsirHash` matches the verified module;
  - `claims.judgeInputDomain` is the one judge. `validated` only when the run passed, the record is fresh, the parameter was drawn from the schema, cases ≥ 1, 0 outside, and the declaration had no divergence or harness error. `claimInvariants` (`dischargeViolations`) re-judges every discharge and refuses a discharge on another kind, a missing discharge, `before` ≠ ASSUMED, a malformed evidence, or a recorded after/reason that differs from the re-judgement. `validateReport` checks the field.
  - Tests: new `packages/drt/test/schema-gate.test.ts` (13) and `packages/cli/test/schema-domain-report.test.ts` (22), both classified spawning in `vitest.config.ts` `SPAWNING_TESTS` (rule (d): fake oracle spawn; toolchain import).
- Acceptance:
  - `node --experimental-strip-types packages/cli/src/main.ts verify --gate --report .tmp/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` exit 0, verdict pass, printing `verify: input domain s:apps/schema-alias-widening.ts#describeRole.role: ASSUMED → validated (200 cases drawn from apps/schema-alias-widening.ts#RoleName in .reports/tsl/drt/pr.json (profile pr, seed 1592606800), every one accepted by Schema.is)`. The other 6 domains print `ASSUMED → ASSUMED (the run drew it from its TSIR type: the schema is not exported or not an Effect schema)`.
  - Mutation "draw from the TSIR type": `schema-gate.test.ts` "the mutation that draws the parameter from its TSIR type ..." (outside > 0 → judged ASSUMED). Mutants R1/R2 (schema branch removed or inverted) and C4 (drawn ignored) are killed (Probes).
  - `pnpm check`: deferred to §9 step 5 (§7 amended: no implementer full check; this change touches no scripts/**, and its vitest.config.ts change is SPAWNING_TESTS membership only, exception (b)).
  - Re-pin: `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/drt-repin2` exit 0, PASS, 141 functions, 27404 cases, 0 divergences/flaky/harness; only `pr.json` copied.
  - Check-step 80 exit 0 (`141 declaration(s) held ..., 0 rise(s), 0 stale module(s), 0 unpinned`; re-run after the final re-pin: exit 0, PASS).
  - `npx vitest run packages/cli/test/drt-gate.test.ts -t "the committed pin is fresh"`: 1 passed.
  - Cheap gates:
    - `pnpm -s typecheck:packages` exit 0
    - `node scripts/check-front-hygiene.mjs` exit 0
    - `node scripts/check-plan.mjs` exit 0 (755 tasks valid, 25 pre-existing warnings)
    - `node scripts/check-plan.mjs --touches-diff T-P5-12` exit 0 (all paths inside touches on main)
    - `npx vitest run tests/vitest-projects.test.ts packages/cli/test/schema-domain-report.test.ts packages/drt/test/schema-gate.test.ts` exit 0 (41 passed; §7 exception (b))
  - Pre-review gate, whole suites:
    - `npx vitest run packages/tsir` 2079 passed
    - `packages/front` 8898 passed
    - `packages/drt` 483 passed (re-run on the final tree)
    - `packages/cli` 40 files, 921 passed (re-run on the final tree)
  - Pre-review gate, check-steps (`TSL_PARTIAL_OK=1`, run one module at a time): 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 71-census-freshness 0, 80-drt-pr 0, 90-report-claims 0 (`ok (409 declarations, 52 module hashes ...)`).
  - Step 90 first failed (exit 1) on the original record shape (`before`/`after: "ASSUMED"` in the DRT report is a claim-level word). That failure is why the report now records raw evidence.
- Tree: 83b71805a58c4952eef9225ccf0fb172cb4bb0a7 (code commit 60019f5c1); base dadc6a81a.
- Baseline-only: no.
- Probes: 42 hand-applied mutants (D-21: no Stryker), all killed; mutation → killing test:
  - drt `run.ts`:
    - R1 schema branch removed, R2 condition inverted → "every `role` drawn is a RoleName ..."; R3 literal pools dropped → "the parameters not drawn from a schema keep the module's literal pools"
    - R4 ill-typed decoded anyway → "an ill-typed case's argument is checked as undefined"
    - R5 not-run records dropped → "runDrt records a not-run declaration's domain ..."; R6 run record dropped → "the report records the run's evidence ..." (fake-oracle runDrt)
    - R7 sort removed, R8 dedupe removed → "merging shard reports ..."
    - R9 drawn always schema → "a domain whose schema did not load ..."
  - `claims.ts`:
    - C1 fresh, C2 verdict, C3 no record, C4 drawn type, C5 cases<1, C6 outside, C7 divergences, C8 harness, C9 null evidence → the judgeInputDomain table (C1 also "a pin that tested another TSIR ...", C4/C6 also the corpus test)
    - C10–C14 dischargeViolations (check removed, other kind allowed, missing allowed, before unchecked, reason not compared) and C15 evidence shape (fresh unchecked) → "claimInvariants re-judges every discharge ..."
  - `verify.ts`:
    - V1 hash ignored → stale-pin test
    - V2 non-DRT doc accepted, V3 record matched by decl only → inputDomainEvidence test
    - V5 not attached to row → corpus test; V6 refused rows registered → "a domain of a declaration the front end refused ..."; V7 drawn not read → corpus test
  - `corpus.ts`: K1 extracted filter, K2 scope filter, K3 sort → tsirGoldenFiles test
  - `goldens.ts`: G1 param index, G2 exported, G3 extra key → strict decode test
  - `drt-corpus.ts`: D1 unexported loaded → "a domain the manifest records as not exported is never imported"; D2 always copied → same-object check
  - `drt.ts`: W1 withSchemaDomains not called, W2 manifest domains dropped → "--only describeRole draws `role` from RoleName ..." (in-process `runDrtCommand` with a fake oracle)
  - `extract.ts`: X1 domains not captured → check-step 72 (`stale golden: fixtures/golden/tsir/manifest.json`) and verify.test.ts (digest)
  - V4 (a redundant null check) was equivalent, so the check was removed.
  - Survivors: none.
- Regenerated artifacts: changed.
  - TSIR goldens: `fixtures/golden/tsir/manifest.json` only (+`schemaDomains`, 7 rows).
  - Lean corpus: unchanged.
  - Digest: R3 `jq '{verdict, steps, summary, register, theorems}'` diff is exactly 7 new register ids of kind `input-domain` (matcher-union eq/neq, describeRole, describeObligation, describeSignature, isPathRef, refText); no theorem, verdict, step or summary change.
  - pr.json re-pin vs main, every change justified:
    - (1) new `inputDomains` (7 records; describeRole drawn schema 200/0 outside; 6 drawn type, schema not exported);
    - (2) describeRole `distinctInputs` 178→200: its `role` is now drawn from the RoleName schema (pattern `^[a-z]+$`), which repeats fewer values than the type-derived string draw; `ok` stays 200, nothing rises;
    - (3) 19 Effect functions moved from `notRun` ("DRT gate does not run an Effect function yet (T-P5-11)") to run, all 0 divergences. They are authorize, lookupName, resolveAttribute, transfer, checkout, processPayment, activate and the workflow-effect-rows allRow, catchRow, catchTagRow, failRow, flatMapRow, genRow, lookup, mapRow, optionRow, resultRow, succeedRow, syncRow. This is main's drift: T-P5-11 merged without re-pinning. Their outside counts are new rows (unpinned before), not rises;
    - (4) T-P5-11's Effect blind-spot line added, for the same reason;
    - `modules` unchanged.
- Flakes: none (suites at load 14–24, steps at load 22–34).
- Evidence: `.reports/tsl/drt/pr.json` (re-pinned, commit 60019f5c1); the verify report went to `.tmp/verify/report.json` (not committed, see Deviations 2).
- Deviations:
  1. No new fixture `fixtures/apps/schema-input-domain.ts` (`fixtures/README.md` untouched). The Why's premise no longer holds: `describeRole(role: RoleName, …)` in the existing `fixtures/apps/schema-alias-widening.ts`, where RoleName is an exported branded `Schema.String.check(isPattern(…))`, is extracted today and is the corpus witness. A new corpus module would also change T-P6-52's `packages/cli/test/verify.test.ts` module counts. Accepted (smaller change, same acceptance).
  2. `.reports/tsl/verify/report.json` was not regenerated: T-P6-52 holds it. It is stale relative to the digest until T-P6-52 or the next holder regenerates it; no gate compares the two. Follow-up: the reviewer or the train regenerates it after T-P6-52 merges.
  3. Touches amended on main (dadc6a81a, before editing): +front/src/index.ts, cli extract.ts, corpus.ts, tsir goldens.ts, drt-corpus.ts, commands/drt.ts, cli/test/schema-domain-report.test.ts. This was an estimate miss: the manifest is the only door from extraction to the DRT command.
  4. No spec change: EL-COMP-013 is held by T-P6-52, and the touches named no spec. Follow-up T-P5-22 was filed on main (6f951c62b): it specifies the manifest key, `inputDomains` and the `input-domain` register kind with its discharge, and T-P5-EXIT depends on it.
  5. The DRT report records raw evidence (`drawn`, `cases`, `outside`) instead of T-P5-07's `InputDomainDischarge` (`before`/`after`/`reason`), because step 90 forbids claim-level words in the DRT report. `dischargeInputDomain` is still used for the counting; `describeDischarge` and `InputDomainDischarge` are no longer re-exported from `run.ts` (they remain in `schema.ts`).
- Open: T-P5-22 (spec). Risk: schemas that are not exported stay ASSUMED by design (6 of 7 corpus domains).
- Next: reviewer runs `pnpm check` (§9 step 5) or the train (§9.1). On a rebase onto a main that changed corpus TSIR or `pr.json`, regenerate the goldens, then the digest, then re-pin `pr.json` on the rebased tree (never merge it by hand).


### 2026-12-18T04:40Z · wf109-rev-T-P5-12 · review → in-progress (changes requested)
- Reviewed head 4b39f8840 (base dadc6a81a; main since then has only plan commits). §9 steps 1-4 done; step 5 not run (not approving).
- Step 1: diff inside touches on main (`node scripts/check-plan.mjs --touches-diff T-P5-12` → 16 paths, all inside); tracker diff empty; `vitest.config.ts` hunk is SPAWNING_TESTS membership only. Deviations 1-6 judged against reproduced evidence and accepted: describeRole is extracted, translated, built, with 1 theorem, and its `role` is ASSUMED → validated (deviation 1); no gate reads `.reports/tsl/verify/report.json` (deviation 2, only check-plan's generator table names it); a passing DRT verdict implies 0 divergences and 0 harness for every function (`finalizeReport`), so the pin's 19 Effect rows and describeRole's 178→200 do not hide a failure (deviation 6).
- Step 2 (re-run, clean branch checkout):
  - `node --experimental-strip-types packages/cli/src/main.ts verify --gate --report .tmp/rev/report.json --digest .tmp/rev/digest.json` → exit 0, verdict pass, `input domain s:apps/schema-alias-widening.ts#describeRole.role: ASSUMED → validated (200 cases …)`, the 6 others ASSUMED → ASSUMED; the digest is byte-identical to the committed golden.
  - `npx vitest run packages/cli/test/schema-domain-report.test.ts packages/drt/test/schema-gate.test.ts` → 34 passed (the handoff says 13 + 22; schema-gate.test.ts has 12).
  - check-step 80-drt-pr → exit 0 (PASS, 27404 cases); check-step 90-report-claims → exit 0; `npx vitest run packages/cli/test/drt-gate.test.ts -t "the committed pin is fresh"` → 1 passed.
- Step 4 cheap gates: `pnpm -s typecheck:packages` 0, `node scripts/check-front-hygiene.mjs` 0, `node scripts/check-plan.mjs` 0 (26 warnings, pre-existing), `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Step 3 reviewer mutations (16 hand-applied, independent of the implementer's list). Killed: judge drops the divergence check; ill-typed argument not checked as undefined; caseArbitrary drops the literal pools; mergeReports dedupes by decl only; corpus keeps refused functions' domains; freshness ignores the hash; evidence record matched by param only.
  - Equivalent on reachable inputs: verify ignores the pin's `fn.divergences` or `fn.harness` (a `pass` verdict implies both are 0); `inputDomainsOf` sort removed (`finalizeReport` sorts again); a project run reading the DRT evidence path (no pin under a project root, so the same "no DRT report" reason).
  - **Survivors**: these 5 survive the new test files and also `verify.test.ts`, `cast-assumption-report.test.ts`, `report.test.ts`, `claims.test.ts`, `main.test.ts` and `packages/tsir/test` (2360 passed under each).
- Findings (each needs a killing test; record `mutation → killing test` in the next handoff):
  - [ ] **B** `packages/cli/src/commands/verify.ts` `validateReport`: delete the line `if (a.discharge !== undefined && !keys(…discharge…, ["before","after","reason","schema","evidence"])) return`. Nothing fails, so a discharge with an extra or missing key passes schema validation. Add a test where `validateReport` refuses a discharge with an undeclared key and one with a missing key.
  - [ ] **C** `verify.ts` `textSummary`: replace `if (a.kind !== INPUT_DOMAIN_KIND || d === undefined) continue` with `continue`. Nothing fails, so the `verify: input domain <id>: ASSUMED → validated (…)` line is untested, even though acceptance 1 is about what `verify --gate` lists and the line is new user-visible behaviour (§7 DoD). Add a test that pins the printed line for describeRole (validated, with the evidence detail) and for one ASSUMED domain (with its reason).
  - [ ] **G** `packages/cli/src/claims.ts` `inputDomainEvidenceOf`: delete the `drawn` shape check. Nothing fails. Add a `claimInvariants` case with `evidence.drawn: "bogus"` that expects `drawn is not schema, type or null`.
  - [ ] **H** `claims.ts` `inputDomainEvidenceOf`: drop `"verdict"` from the string keys. Nothing fails. Add a case with a non-string `verdict` (and ideally one that covers the `nums` loop, e.g. `cases: "200"`).
  - [ ] **N** `packages/tsir/src/goldens.ts` `decodeManifest`: delete the `schemaDomains` entry's `span(\`${p}.span\`, o.span)`. Nothing fails. Extend the strict-decode test with a malformed `schemaDomains[0].span` (e.g. `line: "x"`).
  - [ ] **Generator order** (process, no code): since verify now reads `.reports/tsl/drt/pr.json`, the digest depends on the pin. The order is now TSIR goldens → Lean corpus → **re-pin pr.json → digest**. The handoff's "Next" line (goldens → digest → re-pin) and acceptance 4's literal order would leave the digest stale whenever a TSIR change flips `fresh`: describeRole would be ASSUMED in the digest and validated after the re-pin, and `verify.test.ts` would fail. Correct the Next line in the handoff. Name the dependency in T-P5-22's scope or in a note for T-P6-52, which changes every module's TSIR hash (realm.7) and will need both the re-pin and the digest after it.
- Baseline-only: n/a (no full gate run). Load during review: 10-24.

### 2026-12-18T05:10Z · wf109-impl-T-P5-12 · in-progress → review
- Did: one test per review finding, in `packages/cli/test/schema-domain-report.test.ts`; `textSummary` is exported from `verify.ts` so its printed lines can be pinned (no behaviour change). Code commit 61f732f2e.
  - [x] **B**: "validateReport refuses a discharge with an undeclared key or a missing key" expects `report.assumptions[i].discharge.extra: undeclared key` and `….discharge.schema: missing`.
  - [x] **C**: "verify prints each input domain's discharge …" pins `verify: input domain s:apps/schema-alias-widening.ts#describeRole.role: ASSUMED → validated (200 cases drawn from apps/schema-alias-widening.ts#RoleName in .reports/tsl/drt/pr.json (profile pr, seed <pin seed>), every one accepted by Schema.is)`, pins describeSignature's `ASSUMED → ASSUMED (the run drew it from its TSIR type: …)`, and expects one line per manifest domain.
  - [x] **G, H**: the claimInvariants case adds `drawn: "bogus"` (expects `drawn is not schema, type or null`), `verdict: 1` (`verdict is not a string`), `cases: "200"` and `outside: NaN` (`… is not a number`).
  - [x] **N**: the strict-decode test adds `schemaDomains[0].span.line = "x"` (`schemaDomains[0].span.line: not an integer`) and a span with no `file`.
  - [x] **Generator order**: since `verify` reads `.reports/tsl/drt/pr.json`, the digest depends on the pin. The order is **TSIR goldens → Lean corpus → re-pin pr.json → digest**. Acceptance 4's parenthetical now states this order; it previously read "goldens → corpus → digest", which was the wrong order. Note for **T-P5-22** and **T-P6-52**: T-P6-52's realm.7 changes every module's TSIR hash. That makes every pin record stale, so describeRole reads ASSUMED until the re-pin. The holder must therefore re-pin pr.json on the final tree **before** regenerating the digest. Otherwise `verify.test.ts` fails on the digest, and the digest records describeRole as ASSUMED.
- Mutation → killing test (each hand-applied, run against `npx vitest run packages/cli/test/schema-domain-report.test.ts`, then reverted):
  - B: `validateReport` discharge keys line deleted → "validateReport refuses a discharge with an undeclared key or a missing key" (1 failed / 24)
  - C: `textSummary` input-domain guard → `continue` → "verify prints each input domain's discharge …" (1 failed / 24)
  - G: `inputDomainEvidenceOf` drawn check deleted → "claimInvariants re-judges every discharge …" (1 failed / 24)
  - H: `"verdict"` dropped from the string keys → same test (1 failed / 24)
  - H2: the `nums` loop emptied → same test (1 failed / 24)
  - N: `decodeManifest` schemaDomains `span(…)` deleted → "is decoded strictly …" (1 failed / 24)
  - Survivors: none.
- Gates (load 8-14):
  - `npx vitest run packages/cli/test/schema-domain-report.test.ts` → 24 passed
  - `npx vitest run packages/cli` → 40 files, 923 passed, exit 0
  - `pnpm -s typecheck:packages` → exit 0. The first run failed TS4104 on a test helper's return type, fixed before the commit.
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0: 755 tasks valid, 26 pre-existing warnings, and the tracker is stale on the branch by design.
  - `node scripts/check-plan.mjs --touches-diff T-P5-12` → exit 0, 16 paths, all inside.
- Unchanged by this round, so not re-run:
  - No generator input changed: the report, digest, goldens, Lean corpus and pin are byte-identical, and `verify.test.ts` passed within the cli suite.
  - The other packages' suites and check-steps 71-74/80/90 stand from the previous entry, because only test code and one `export` keyword changed.
- `pnpm check`: deferred to §9 step 5.
- Baseline-only: n/a.
- Next: the reviewer or train runs `pnpm check`. On a rebase onto a main that changed corpus TSIR or `pr.json`, regenerate in this order on the rebased tree: TSIR goldens → Lean corpus → re-pin `pr.json` (copy only `pr.json`) → digest. Never merge any of them by hand.

### 2026-12-18T04:55Z · wf109-rev-T-P5-12 · review (approved (train))
- Reviewed 80f933936 (rebased onto main 3de431481; main since dadc6a81a moved by plan commits only, none touching T-P5-12's files or code). §9 steps 1-5 (train form, §9.1; not a solo exception: no §7 (a)/(b) diff, not an exit task, priority normal).
- Step 1: this round's diff is the test file plus `export` on `textSummary` (no behaviour change) and the handoff/acceptance-4 order wording. The wording edit (TSIR goldens → Lean corpus → re-pin → digest) is the correction I asked for, accepted. Deviation 3 (note for T-P5-22/T-P6-52 kept in this handoff) accepted: it reaches main with the merge, and T-P6-52's own plan commit 3de431481 already records the re-pin dependency. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P5-12` → 16 paths, all inside touches on main; `vitest.config.ts` hunk is SPAWNING_TESTS membership only. No §8.1 hub touched.
- Step 2 (acceptance, re-run on the rebased tree):
  - `node --experimental-strip-types packages/cli/src/main.ts verify --gate --report .tmp/rev2/report.json --digest .tmp/rev2/digest.json` → exit 0, verdict pass, `verify: input domain s:apps/schema-alias-widening.ts#describeRole.role: ASSUMED → validated (200 cases drawn from apps/schema-alias-widening.ts#RoleName in .reports/tsl/drt/pr.json (profile pr, seed 1592606800), every one accepted by Schema.is)`; the 6 others ASSUMED → ASSUMED.
  - Re-pin `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out .tmp/rev-repin` → exit 0, PASS, 27404 cases; `cmp` with `.reports/tsl/drt/pr.json` → byte-identical.
  - `npx vitest run packages/cli/test/schema-domain-report.test.ts packages/drt/test/schema-gate.test.ts` → 36 passed; drt-gate "the committed pin is fresh" passed within the cli suite.
- Step 3, finding-specific mutations (hand-applied, reverted, against schema-domain-report.test.ts): the five earlier survivors B (discharge keys line deleted), C (guard → `continue`), G (drawn check deleted), H (`verdict` dropped), N (schemaDomains span call deleted) → each now 1 failed / 24. Independent probes, all killed: M1 textSummary `validated` condition inverted → "verify prints each input domain's discharge …"; M2 reason replaced by "" → same; M3 `Number.isFinite` dropped from the nums check → "claimInvariants re-judges every discharge …"; M4 drawn `"type"` rejected → that test and the corpus test (2 failed); M5 schemaDomains span checked for keys only (not types) → "is decoded strictly …"; M6 discharge `schema` made optional in validateReport → "validateReport refuses a discharge …"; M7 string-key list emptied → "claimInvariants …". Survivors: none.
- Step 4 cheap gates: `pnpm -s typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (756 tasks valid, 25 warnings, trackers stale on the branch by design); `npx vitest run tests/vitest-projects.test.ts` 7 passed.
- Step 5 pre-merge gate (rebased tree 32da88dce):
  - R4: `scripts/gen-tsir-goldens.mjs` → 53 goldens, no diff; `scripts/gen-corpus-lean.mjs` → 158 files, no diff; re-pin byte-identical (above); digest regenerated by `verify --gate --digest` → byte-identical to the committed golden. Claims part (`jq '{verdict, steps, summary, register, theorems}'`) vs main: exactly the 7 new `input-domain` register ids, as the implementer's handoff justifies; no theorem, verdict, step or summary change.
  - Whole suites: `npx vitest run packages/cli` 923 passed; `packages/drt` 483 passed; `packages/tsir` 2079 passed; `packages/front` 8898 passed.
  - Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 71-tsir-determinism 0, 71-census-freshness 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 80-drt-pr 0, 90-report-claims 0 (`ok (409 declarations, 52 module hashes …)`).
- Flakes: none (load 8-44 during the suites).
- `pnpm check`: not run by the reviewer (merge train, §9.1); the train's full gate ticks acceptance 3.
- Baseline-only: n/a (no full gate here).
- Verdict: approved (train).
train: ready

### 2026-12-18T04:26Z · wf109-train-3 · review → in-progress (changes requested)
- Merge train wf109-train-3 (§9.1), carrying T-P5-12 alone. Board: `.git/tsl-train` with head 84ff14c05. Stack: cherry-picked onto main 4272e189c with no conflicts, top 191d07a04. R4 on the top: TSIR goldens (53) no diff, Lean corpus (158) no diff, re-pin `pr.json` byte-identical, digest byte-identical.
- Full gate: `pnpm check` on 191d07a04 → exit 1. Vitest totals: 3 files failed out of 578, 5 tests failed out of 17344. Three of the failures are the known baseline (KNOWN-FAILURE evaluate-decision.differential). The other two are not baseline:
  - [ ] `tests/t-p5-08-adapter-boundary.test.ts` › "only the closed list of core seams reaches Effect (imports the adapter, spells its ids, codes or name)": `packages/front/src/index.ts` now reaches Effect. Its new re-export `export { schemaInputDomains, type SchemaInputDomain, type SchemaRef } from "./adapters/effect.ts"` imports the adapter, and that file is not in the test's closed list `EFFECT_SEAMS` (received 20 entries, expected 19). Two fixes are possible. One is to keep the core free of the adapter import, for example by importing `schemaInputDomains` from the adapter where it is used. The other is to add the seam to the closed list with its reason. That second option is an INV-EL-021 decision, and the test file is outside this task's touches (§6.3).
  - [ ] `tests/test-tree-purity.test.ts` › "no test-side file writes a repository-relative path (static tripwire)" › "holds for every test-side .ts file": the offender is `packages/cli/test/schema-domain-report.test.ts:252  writeFileSync(oracle`. The static tripwire does not accept the `join(dir, …)` temp path. Write through an absolute temp path in a form the tripwire accepts, as other spawning tests do.
- Bisect with targeted reruns (`npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts`): on main 4272e189c alone, 41 passed. On the stack top, 2 failed. On this unrebased branch 84ff14c05, the same 2 failed (35 tests, the older tripwire). So both failures belong to this branch and are not caused by the rebase. The §9 review ran no root `tests/` file, which is why it missed them. Load: 2.74 5.08 6.84 2/2930 317517.
- Next: fix both, run root `tests/t-p5-08-adapter-boundary.test.ts` and `tests/test-tree-purity.test.ts` as well as the package suites, then return to review. A re-review should run the root `tests/*.test.ts` files that scan `packages/**`.

### 2026-12-18T05:55Z · wf109-impl-T-P5-12 · in-progress → review (train wf109-train-3 findings fixed)
- Plan commit on `main` (under the §5 lock, primary checkout): `1dcac918d` `plan(amend): T-P5-12 touches +tests/t-p5-08-adapter-boundary.test.ts +spec/behaviors/007-p5-library-adapters.md +spec/invariants.md +spec/traceability.md +spec/README.md, ccr CCR-EL-337`; no active task held any of them (checked against every claimed/in-progress/review task on `main`); `--check-trackers` exit 0. CCR-EL-337 = max(register 336, reserved 336) + 1. Estimate miss: no (no `src` file added). Branch rebased onto `main` 1dcac918d, no conflict.
- Finding 1 (adapter boundary): `packages/front/src/index.ts` re-exports the adapter's `schemaInputDomains` for the CLI (`packages/cli/src/pipeline/extract.ts`), so it reaches Effect by the BEH-EL-025 criterion (i). BEH-EL-025 says "Adding a seam SHALL be a change of this behavior", so the barrel joins the closed list as a reviewed change (as T-P5-11 did for `drt/src/run.ts`, CCR-EL-334), not by routing the import through a package subpath the scan cannot see: `EFFECT_SEAMS` in `tests/t-p5-08-adapter-boundary.test.ts` gains it with its reason; BEH-EL-025 (EL-BEH-007 rev 1.3), INV-EL-021 (`spec/invariants.md` rev 1.18), the BEH-EL-025 traceability row (rev 1.12) and the `spec/README.md` Change History (rev 1.340, CCR-EL-337) name it (twenty seams).
- Finding 2 (test-tree tripwire): the earlier test in `packages/cli/test/schema-domain-report.test.ts` bound `dir = join(REPO, "fixtures/golden/tsir")`, so the scope-unaware tripwire tracked `dir` and every `join(dir, …)`, including the temp `oracle` path. Renamed it `goldenDir`; the temp `dir` and `oracle` are no longer repository-relative.
- Mutations: seam entry for `packages/front/src/index.ts` deleted → `tests/t-p5-08-adapter-boundary.test.ts` "only the closed list of core seams reaches Effect" fails; `goldenDir` reverted to `dir` → `tests/test-tree-purity.test.ts` "holds for every test-side .ts file" fails (`schema-domain-report.test.ts:252 writeFileSync(oracle`). Both reverted.
- `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts` → 41 passed.
- Spec: `node spec/scripts/check-registries.mjs` 0 (5 registries OK); `check-links.mjs` 0 (288 links OK); `check-ccr.mjs` 0 (330 registered, 330 cited; 329 before the edit).
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (756 tasks valid, 24 warnings); `node scripts/check-plan.mjs --touches-diff T-P5-12` 0 (21 paths, all inside its touches on main).
- Generators on the rebased tree: `scripts/gen-tsir-goldens.mjs` (53) and `scripts/gen-corpus-lean.mjs` (158) → no diff.
- Pre-review gate (whole suites): `npx vitest run packages/cli` 923 passed; `packages/drt` 489 passed; `packages/front` 8922 passed; `packages/tsir` 2079 passed; root `tests` 1321 passed, 3 failed = the 3 known KNOWN-FAILURE `evaluate-decision.differential` tests (baseline).
- Check-steps (`TSL_PARTIAL_OK=1`, one module at a time): 71-tsir-determinism 0, 71-census-freshness 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 80-drt-pr 0, 90-report-claims 0 (`ok (409 declarations, 52 module hashes …)`).
- Flakes: none (load 4-8).
- `pnpm check`: deferred to §9 step 5 (the train's full gate).
- Baseline-only: n/a (no full gate here).
- Next: re-review; run the root `tests/*.test.ts` files that scan `packages/**` (as the train asked), then the train.

### 2026-12-18T06:25Z · wf109-rev-T-P5-12 · review (approved (train), re-review after wf109-train-3)
- Reviewed 98be9bea4, based on main 1dcac918d (main has not moved; merge-base = main, so no rebase was needed). §9 steps 1 to 5 in train form (§9.1). This is not a solo exception: the diff has no §7 (a)/(b) path (the `vitest.config.ts` hunk adds SPAWNING_TESTS entries only), it is not an exit task, and its priority is normal.
- Step 1: this round's diff is commit 0168b2208.
  - The `EFFECT_SEAMS` entry for `packages/front/src/index.ts` is in place, with its reason. BEH-EL-025, INV-EL-021, the BEH-EL-025 traceability row and the `spec/README.md` Change History (CCR-EL-337) name it. No body text still states a seam count.
  - The rename `dir` → `goldenDir` is in place.
  - Deviation (touches amendment by plan commit 1dcac918d, CCR-EL-337 reserved) accepted. BEH-EL-025 requires that adding a seam be a reviewed spec change. T-P5-11 / CCR-EL-334 is the precedent. Routing the import around the scan would have hidden a real reach into the adapter.
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - `node scripts/check-plan.mjs --touches-diff T-P5-12` → 0 (21 paths, all inside its touches on main).
  - No §8.1 hub touched.
- Step 2: `node spec/scripts/check-registries.mjs` 0; `check-links.mjs` 0 (288); `check-ccr.mjs` 0 (330 registered, 330 cited). `npx vitest run tests/t-p5-08-adapter-boundary.test.ts tests/test-tree-purity.test.ts tests/vitest-projects.test.ts` → 48 passed. The earlier acceptance runs (verify --gate, re-pin, digest) stand: no generator input changed (see R4 below).
- Step 3: independent probes, each hand-applied and then reverted. All were killed:
  - the barrel re-export line removed from `packages/front/src/index.ts` → the adapter-boundary "closed list" test fails, because a stale seam is caught as well;
  - the seam key renamed to `packages/front/src/indexx.ts` → the same test fails;
  - the temp `dir` of the drt-wiring test replaced by `join(REPO, "fixtures/probe")` → test-tree-purity flags `schema-domain-report.test.ts:252` and `:266`.
  - Survivors: none.
  - Note, outside this task: the tripwire does not flag `join(REPO, ".tmp-probe")`, because it keys on repository directory names.
- Step 4, cheap gates: `pnpm -s typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (756 tasks valid, 24 warnings).
- Step 5, pre-merge gate on 98be9bea4:
  - Whole suites: `npx vitest run packages/cli` 923 passed; `packages/drt` 489 passed; `packages/tsir` 2079 passed; `packages/front` 8922 passed; root `tests` 1321 passed, 3 failed. All 3 failures are the known KNOWN-FAILURE `evaluate-decision.differential` tests (baseline).
  - Check-steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time): 71-tsir-determinism 0, 71-census-freshness 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 80-drt-pr 0 (pin fresh), 90-report-claims 0.
  - R4: `scripts/gen-tsir-goldens.mjs` 0 and `scripts/gen-corpus-lean.mjs` 0, with no diff (`git status` clean). The digest is checked by `verify.test.ts`, which passed within the cli suite.
- Flakes: none (load 7-11).
- `pnpm check`: not run by the reviewer (merge train, §9.1). The train's full gate ticks acceptance 3.
- Baseline-only: n/a (no full gate here). The root suite's only failures are the baseline.
- Verdict: approved (train).
train: ready

### 2026-12-18T07:00Z · wf109-train-4 · review → done
- Merge train wf109-train-4 (§9.1), carrying T-P5-12 alone. Board: `.git/tsl-train` with head 51aaf0415 on main 1dcac918d. Stack: the branch already sits on main (merge-base = main), so the stack top is 51aaf0415, with no rebase and no conflict.
- R4 on the top: `scripts/gen-tsir-goldens.mjs` (53) and `scripts/gen-corpus-lean.mjs` (158) gave no diff. `verify --gate --digest .tmp/r4/digest.json` gave verdict pass and a digest byte-identical to `packages/cli/test/golden/corpus.report.digest.json`. No generator input changed, so the pin was not re-run; check-step 80 inside the full gate confirms it is fresh. No regeneration commit.
- full gate: train wf109-train-4, `pnpm check` on 51aaf0415 → exit 0, `run-check: all steps passed`. Vitest reported 1 failed file out of 578 and 3 failed tests out of 17344. All 3 are the known baseline KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only). Load 9-22 during the run.
- main did not move during the gate.
- Status: done. The train merges it with `--ff-only` from the primary checkout.

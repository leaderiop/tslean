---
id: T-P5-21
title: "The Lean DRT oracle and the Node stubs run an Effect computation whose port record has a data (non-function) field"
phase: P5
lane: drt
status: done
owner: wf110-impl-T-P5-21
claimed_at: 2026-12-18T05:49Z
size: M
priority: normal
depends_on: [T-P6-72]
human_gate: null
touches:
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/effect-oracle-port-data*.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/effect-oracle-port-data*.test.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/run.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/cli/test/fixtures/effect-oracle-port-data/**"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/drt/test/effect-oracle-port-data*.test.ts"
  - "lean/TsLean/Lib/EffectOracle.lean"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - ".reports/tsl/drt/pr.json"
  - "packages/tsir/test/spread-calls.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-339
---

# T-P5-21 — The DRT oracle runs an Effect computation whose port record has a data field

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)
> **Filed by:** T-P6-72 (wf108-impl-T-P6-72), PROTOCOL §6 step 5: a DRT coverage gap found while re-pinning; not a soundness issue.

## Goal
`v:apps/signature-history.ts#signatureCount` (and, through it, `SignatureHistory.signaturesFor`) gets a DRT run: the Lean oracle answers an Effect computation whose services record has a port whose operations record carries a non-function field (here the optional `name?: string | undefined` of `SignatureHistoryShape`), and the Node side binds the same field in its stubs; or the refusal is shown to be the only sound verdict and recorded in EL-COMP-009 §7.6.

## Why
After T-P6-72 both declarations extract and translate, but `portsOf` (`packages/translate/src/oracle.ts`) refuses the whole port when any field is not a required function: "the operation `qadi/SignatureHistory.name` is not a required function (EL-COMP-011 §5)". The DRT PR report lists `signatureCount` not run with that reason, so the two restated theorems have no differential cross-check. A data field is never called by the computation under test here; the oracle and the stub could both carry a fixed value (or `undefined` for an optional field) without changing any answered run.

## Read first
- `packages/translate/src/oracle.ts` `portsOf`, `effectEntryLines` (T-P5-14), EL-COMP-009 §7.6, EL-COMP-011 §5
- `packages/cli/src/pipeline/drt-corpus.ts` (the services script), `packages/drt/src/effect.ts` (Node stubs)
- `fixtures/apps/signature-history.ts`; the T-P6-72 handoff

## Deliverables
- the oracle and the stubs agree on a port data field (optional: absent; required: a generated value both sides take from the services script), with tests in task-prefixed files
- `packages/translate/test/oracle.test.ts`: the two SignatureHistory entries move from the port-data-field refusal pin to the answered Effect list
- regenerated Lean corpus; the DRT PR pin re-pinned (`pnpm ts-lean drt --profile pr`)
- the spec rule (EL-COMP-009 §7.6) and its CCR

## Acceptance criteria
- [x] `signatureCount` runs in `pnpm ts-lean drt --profile pr` with 0 divergences, and `.reports/tsl/drt/pr.json` no longer lists it not run
- [x] a port whose data field the computation reads still refuses, or gets a test showing both sides answer it alike
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (check-step 74)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `.reports/tsl/drt/pr.json` is exclusive (D-14): wait for any active task that lists it.
- `oracle.test.ts` is a shared test file: list it, as here, and order against any other open task naming it.

## Out of scope
- Layer wiring (`TSL-E402`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T23:10Z · wf108-impl-T-P6-72 · (new) → todo
- Did: filed from T-P6-72 (PROTOCOL §6 step 5): the oracle refuses the SignatureHistory port for its optional data field `name`. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → see the plan commit.
- Deviations: none
- Open: none

### 2026-12-18T06:40Z · wf110-impl-T-P5-21 · in-progress → review
- Did: (branch `tsl/T-P5-21-effect-oracle-port-data-field`, worktree `/home/yopu/Project/Perso/tsl-T-P5-21`; claimed fresh in ce861661a: the workflow prompt called it a change request, but the task was `todo` with no branch, its own "NEW CLAIM" line.) EL-COMP-009 §7.6 rule (CCR-EL-339): a field of a port's operations record that is no required function is a **data field**. A required data field is a value of the services script: the port's record carries it under the field's name; the oracle decodes it into the pure `R` (`packages/translate/src/oracle.ts`: `OraclePort.data`, `decPort` checks ops + required data, `reqField port<p> "<name>" <dec>`); the Node stub binds the same value, decoded, in the port's record (`packages/drt/src/effect.ts` `PortStub.data`, `stubOf`); the gate samples one value per case at its type (`packages/drt/src/effect-gate.ts`: `requiredData`, `effectCaseArbitrary` (unchanged generator when no port has one, so every existing seed samples the same cases), `makeEffectCase` encodes, checks against the decoders (ill-typed otherwise) and judges `outside` like an argument, `defaultScript`/`argumentCheckedScript` carry it, `effectCall` binds it); `packages/drt/src/run.ts` `hasInputs` counts it. An **optional** field (data or operation) is absent on both sides: `none` in `R`, unbound on Node, not scripted (a script that carries it is malformed). A data field with no value form refuses the entry, naming it (`the data field \`P.x\`: …`). The corpus: `SignatureHistory.signaturesFor` and `signatureCount` are answered (`name := none`), `lean/TsLeanCorpus/Apps/SignatureHistory/Oracle.lean` regenerated; `signatureCount` runs in the PR profile (200 cases, 121 ok, 79 throw, 0 divergences); `SignatureHistory.signaturesFor` is listed not run as a class member (as `Directory.findUser`). `.reports/tsl/drt/pr.json` re-pinned. Tests: `packages/translate/test/effect-oracle-port-data.test.ts` (5, generation), `packages/drt/test/effect-oracle-port-data.test.ts` (7, gate), `packages/cli/test/effect-oracle-port-data.test.ts` (3, end to end: fixture `packages/cli/test/fixtures/effect-oracle-port-data/input.ts` extracted, oracle built by Lake, `runDrt` over `greet` (reads the required `prefix`), `capped` (no parameter, no operation call: only the data fields `limit` are inputs) and `nameOr` (the optional `name`); a proxy that alters the scripted `prefix` on its way to the oracle is a confirmed `success/success` divergence); `oracle.test.ts` moves the two entries from the port-data refusal pin to the answered Effect list; `effect-oracle.test.ts` (two refusal pins become answered; Gateway's port carries `data: []`); `effect-gate-corpus.test.ts` (notRun adds the class member `SignatureHistory.signaturesFor`; `signatureCount` ran with ok > 0). `SPAWNING_TESTS` += the cli and drt test files (membership only).
- Acceptance:
  - [x] `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --pin .reports/tsl/drt/pr.json` (before the re-pin) → exit 0, PASS, `0 rise(s)`, only `unpinned: v:apps/signature-history.ts#signatureCount`; `pnpm ts-lean drt --profile pr --out .tmp/repin` → exit 0, PASS, 27604 cases (was 27404), copied to `.reports/tsl/drt/pr.json` (`divergences.json` not taken: the committed one is the nightly report); the pin diff is exactly totals (+1 function, +200 cases) + the `signatureCount` function row (0 divergences, 0 harness) − its notRun row; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → ok.
  - [x] a computation that reads a port data field: `npx vitest run packages/cli/test/effect-oracle-port-data.test.ts` → 3/3 (both sides answer alike on the required `prefix`/`limit` and the optional `name`; altering the oracle's `prefix` is a confirmed divergence).
  - [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (158 files byte-identical); generator re-run twice, byte-identical.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or schema change; `vitest.config.ts` is `SPAWNING_TESTS` membership only).
- Pre-review gate: `npx vitest run packages/drt` → exit 0, 25 files, 496/496; `npx vitest run packages/translate` → exit 0, 200 files, 3300/3300; `npx vitest run packages/cli` → exit 0, 41 files, 926/926 (final tree before the last `SPAWNING_TESTS` commit; the first runs found `effect-oracle.test.ts` (Gateway `data: []`) and `effect-gate-corpus.test.ts` (notRun pin), both fixed, see Deviations); `npx vitest run tests/vitest-projects.test.ts packages/cli/test/effect-oracle-port-data.test.ts packages/drt/test/effect-oracle-port-data.test.ts` → 17/17; check-steps one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 74-corpus-lean ok, 75-lake-corpus ok, 77-regeneration ok, 78-lean-determinism ok, 79-source-maps ok, 80-lake-oracle ok, 80-drt-pr ok. No TSIR or front change (71/72/73/76 inputs unchanged); `packages/cli/test/verify.test.ts` (digest) green in the cli suite, so the digest does not move.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (331 CCRs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean; `node scripts/check-plan.mjs --touches-diff T-P5-21` → all inside its touches on main.
- Mutations (implementer, hand-applied, each reverted; `mutation → killing test`): M1 data/optional branch refuses again → translate `effect-oracle-port-data` (5 failed) + `oracle.test.ts`; M2 optional field not `none` (treated as required) → translate port-data "optional … none"; M3 `decPort` lists ops only → translate port-data (2); M4 data-field codec refusal not named → translate port-data "no tsl-value/0 codec"; M5 optional operation counted as an operation → translate port-data "optional"; M6 `requiredData` inverted → drt port-data (7); M7 arbitrary always the 3-tuple → drt "generator unchanged"; M8 missing data value not ill-typed → drt "missing or ill-typed"; M9 unencodable data not ill-typed → same; M10 decoder-rejected data not ill-typed → SURVIVED first, killed after adding the decoder-disagreement case to drt "missing or ill-typed"; M11 data `outside` dropped → drt "cannot tell apart"; M12 Node stub data unbound (gate) → drt (2); M13 argument-checked script without data → drt "a case carries"; M14 default script without data → drt (2); M15 `hasInputs` ignores data → drt "a required data field is an input"; M16 reported input without data values → SURVIVED first (the keys stayed, as `undef`), killed after asserting the reported `prefix` value in cli port-data "confirmed divergence"; M17 `stubOf` binds no data (worker) → cli port-data "every function runs and agrees"; M18 oracle refuses an optional field again → cli `effect-gate-corpus` + translate `oracle.test.ts`. 18/18 killed. D-21: no Stryker run.
- Hubs: none held. Overlap note: `packages/translate/src/oracle.ts` is also in T-P6-52's touches (`blocked`, not an active status of §3 rule 4); `git merge-tree --write-tree --name-only tsl/T-P6-52-date-objects-realm-7 HEAD` → `oracle.ts` auto-merges (its conflicts are spec/README, 008 and the digest, T-P6-52 against main).
- Regenerated artifacts: `lean/TsLeanCorpus/Apps/SignatureHistory/Oracle.lean` only (the two entries answered). TSIR goldens, digest and census unchanged.
- Baseline-only: n/a (no full run, §7).
- Flakes: none.
- Deviations: (1) touches amended twice on main before editing (§6.3): eeb68f61c `+packages/drt/src/effect-gate.ts packages/drt/src/run.ts packages/translate/test/effect-oracle.test.ts packages/cli/test/fixtures/effect-oracle-port-data/**` (the services script is built in `effect-gate.ts`, not `drt-corpus.ts` as the filing guessed; `effect-oracle.test.ts` pinned the lifted refusal), 86bbbf2c4 `+packages/cli/test/effect-gate-corpus.test.ts` (its notRun pin). Estimate miss: two `src` files beyond the list (`effect-gate.ts`, `run.ts`), same package as `effect.ts`. (2) `packages/cli/src/pipeline/drt-corpus.ts` and `lean/TsLean/Lib/EffectOracle.lean` needed no change (`decPort`/`reqField` already serve). (3) An optional **operation** (`op?: () => Effect`) is admitted under the same rule as an optional data field (absent on both sides), which the task's goal did not name: it is the same soundness argument and one branch; pinned in the translate test. (4) `spec/components/011` (EL-COMP-011 §5 named by the old refusal) is not edited: not in touches; §7.6 of EL-COMP-009 states the rule.
- Open: none.

### 2026-12-18T08:20Z · wf110-rev-T-P5-21 · review → review (approved (train))
- Verdict: **approved (train)** (merge train §9.1 named by the wave; not a §7 exception (a)/(b) diff: `vitest.config.ts` is `SPAWNING_TESTS` membership only; not an exit task). Rebased onto `main` ca1926fb6 (clean, 8 commits).
- §9 step 1: diff read against Deliverables / Out of scope / Pitfalls; tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P5-21` → 18 paths, all inside its touches on main. Deviations judged: (1) the two §6.3 amendments are on `main` before the edits (eeb68f61c, 86bbbf2c4): accepted, estimate miss logged; (2) `drt-corpus.ts` / `EffectOracle.lean` unchanged: accepted (`decPort` + `recFields` + `reqField` serve: `recFields` rejects only undeclared keys, every required name is read by `reqField`); (3) optional operation admitted as absent: accepted, same argument, pinned (translate "optional … none") and reviewer probe `callOpt` below agrees end to end; (4) EL-COMP-011 §5 not edited: accepted (not in touches; EL-COMP-009 §7.6 states the rule); (5) `oracle.ts` shared with T-P6-52 (`blocked`): `git merge-tree --write-tree --name-only tsl/T-P6-52-date-objects-realm-7 HEAD` → `oracle.ts` auto-merges (conflicts only spec/README, 008, digest, pre-existing between T-P6-52 and main); (6) `divergences.json` not re-pinned: accepted, the committed file is `profile: nightly`, the PR run writes a `pr` one. No hub held. New fixture under `packages/cli/test/fixtures/` has no `fixtures/README.md` row, as 6 of 8 sibling cli test fixtures (not a bounce).
- §9 step 2 (acceptance, re-run from the branch): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → ok (27604 cases); independent re-pin `pnpm ts-lean drt --profile pr --out .tmp/rev-repin` → PASS, `pr.json` identical to the committed one (`diff` of jq-normalised files → empty); `signatureCount` 200 cases, 0 divergences, not in notRun. `npx vitest run packages/cli/test/effect-oracle-port-data.test.ts` (+ translate/drt port-data, effect-oracle, oracle, effect-gate-corpus, tests/vitest-projects) → 7 files, 56/56. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 158 files byte-identical. `pnpm check exits 0`: left to the train (§9.1).
- §9 step 3 (reviewer mutations, hand-applied, each reverted; independent of the implementer's list): R1 `oracle.ts` optional operation treated as an operation (`op.optional ||` dropped) → killed (translate port-data); R7 `requiredData` keeps optional fields → killed (drt port-data, 5); R9 `sampledData` `i <= length` → killed (drt "missing or ill-typed"); R11 data-field refusal not rewrapped with the field name → killed (translate port-data); R12 ill-typed case still decodes data on Node → killed (drt); R13 optional data field emitted as `reqField` in Lean → killed (translate port-data, 3); R14 `hasInputs` counts optional data → killed (drt "a required data field is an input"); R2 Node stub binds 0 for a number data field → killed (cli port-data); R3 Node stub binds another string for a str data field → killed (cli port-data); R15 Lean binds data terms in reversed order → killed (cli port-data, oracle build fails); T1 (test) proxy leaves `prefix` unaltered → killed (cli "confirmed divergence"). 11/11 killed, 0 survivors. Throwaway probe (deleted): a fixture port with required `number | undefined`, a literal union, a record, a `readonly string[]`, a boolean, an optional number and an optional operation, four functions reading them, extracted + Lake-built + `runDrt` 80 cases each → 0 divergences, 0 harness, notRun empty.
- §9 step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (331 CCRs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- §9 step 5 (pre-merge gate on the rebased tree): R4: `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → 158 files, no diff (no regeneration commit); digest not listed, `verify.test.ts` green in the cli suite. `npx vitest run packages/drt` → 25 files, 496/496; `npx vitest run packages/translate` → 200 files, 3300/3300; `npx vitest run packages/cli` → 41 files, 926/926; `npx vitest run tests/vitest-projects.test.ts` → 7/7; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean 75-lake-corpus 77-regeneration 78-lean-determinism 79-source-maps 80-lake-oracle 80-drt-pr` → all ok. No flakes.
- Baseline-only: n/a (no full run; the train runs it).
- train: ready

### 2026-12-18T07:50Z · wf110-train-1 · review → in-progress (changes requested)
- Merge train wf110-train-1 (§9.1), stack `main` ca1926fb6 + T-P5-16 + T-P5-21 (stack top d49639965; the stack's `spec/README.md` Change History conflict with T-P5-16's CCR-EL-338 entry was append-only and resolved by the train on the stack only: CCR-EL-339 renumbered 1.342, Revision 1.342; this branch is not rebased, so the next rebase after T-P5-16 lands meets the same append-only conflict). R4: `gen-corpus-lean.mjs` → 158 files, no diff; `gen-tsir-goldens.mjs --check` → 53 byte-identical.
- Full gate: `pnpm check` on the stack top → exit 1. vitest: 4 failed | 17355 passed (17359); 3 are the KNOWN-FAILURE `evaluate-decision.differential` baseline; ratchet "1 unexpected failure(s)": every other check-step ok.
- Findings:
  - [x] **`packages/tsir/test/spread-calls.test.ts` (T-CHK-16, C09.14) fails: an unlisted array spread into a call.** `no input-sized array is spread into a call in a package source > every call that still spreads an array is listed as bounded, and every listed call still exists` → `expected [] , received ["packages/drt/src/effect-gate.ts:131: fc.tuple(...requiredData(port).map((d) => arbitraryFor(d.type, codec, options)))"]`. This branch's `effectCaseArbitrary` adds the spread; the pre-merge gate ran the drt, translate and cli suites but this tsir test scans every `packages/*/src`. Bisect (targeted `npx vitest run packages/tsir/test/spread-calls.test.ts`): `main` ca1926fb6 → 9/9; prefix T-P5-16 (7613b16da) → 9/9; stack top with T-P5-21 → 1 failed. Deterministic, not a load flake (load 7.41 at the rerun). Fix (either): add `"fc.tuple(...requiredData(port).map("` to the `effect-gate.ts` entry of `BOUNDED` (its arity is the required data-field count of ONE declared port, same bound as `fc.tuple(...port.ops.map(`), which needs `packages/tsir/test/spread-calls.test.ts` in touches by a §6.3 amendment on `main` first; or build the data tuple without a spread. Re-run the pre-merge gate including `packages/tsir/test/spread-calls.test.ts`.
- Load: 7.41 12.43 17.12 at the bisect.
- train: bounced (wf110-train-1)

### 2026-12-18T08:55Z · wf110-impl-T-P5-21 · in-progress → review
- Finding (train wf110-train-1, spread-calls.test.ts) fixed by the first remedy the train named: §6.3 amendment on `main` first (58b3e4776, `plan(amend): T-P5-21 touches +packages/tsir/test/spread-calls.test.ts`, taken under the §5 lock; no active task held the path; `node scripts/check-plan.mjs --check-trackers` exit 0), branch rebased onto `main` 58b3e4776 (clean; the base moved only by that plan commit, so no code input of the earlier drt/translate/cli gate changed), then `BOUNDED` gains `{ file: "packages/drt/src/effect-gate.ts", call: "fc.tuple(...requiredData(port).map(" }` with the bound: the arity is the required data-field count of ONE declared service interface, the same kind of bound as the listed `fc.tuple(...port.ops.map(`. The spread stays because `fc.tuple` takes its arbitraries as arguments and a fold would change the sampled cases.
- Estimate miss: a third §6.3 amendment (a second package, `packages/tsir`, test only).
- Tests: `npx vitest run packages/tsir/test/spread-calls.test.ts` → 9/9 (was 1 failed on the stack top); whole suite of the newly touched package `npx vitest run packages/tsir` → 33 files, 2079/2079.
- Mutation: the new entry's call text changed (`requiredDataX`) → killed by `spread-calls.test.ts > every call that still spreads an array is listed as bounded, and every listed call still exists` (1 failed | 8 passed); removing the entry is the train's own red (same test).
- Cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` exit 0 (756 valid); `node scripts/check-plan.mjs --touches-diff T-P5-21` exit 0 (after commit). No check-step input changed (a test file only).
- Earlier pre-review gate results (drt, translate, cli suites; 80-drt-pr; corpus regeneration) stand: no source changed since.
- `pnpm check` exits 0: deferred to §9 step 5. Note for the next rebase: when T-P5-16 lands first, `spec/README.md` Change History meets the append-only conflict the train recorded (renumber CCR-EL-339's entry after CCR-EL-338's).
- Load: 7.32 10.46 15.45.

### 2026-12-18T08:10Z · wf110-rev-T-P5-21 · review → review (approved (train))
- Re-review after train wf110-train-1's change request (§9: steps 1-4 for the new diff, finding-specific tests and mutations, pre-merge gate on the final tree). Verdict: **approved (train)** (train named by the wave; no §7 exception (a)/(b): `vitest.config.ts` is `SPAWNING_TESTS` membership only, `packages/tsir/test/spread-calls.test.ts` is a test file; not an exit task). Branch already on `main` 58b3e4776 (`git merge-base --is-ancestor main HEAD`; `main` unchanged at review end), so no rebase was needed.
- §9 step 1: new diff (7248f2c43) = one `BOUNDED` entry + handoff. Bound checked against the source: `effect-gate.ts:131` spreads `requiredData(port)`, the non-optional `data` of ONE `DrtPort` (line 66), nested inside the already-listed `fc.tuple(...effect.ports.map(`; same bound class as `fc.tuple(...port.ops.map(`: accepted. Keeping the spread (no fold) accepted: a fold would change the sampled cases. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `node scripts/check-plan.mjs --touches-diff T-P5-21` → 19 paths, all inside its touches on main (58b3e4776 adds `spread-calls.test.ts`). Deviation (third §6.3 amendment, second package, test only) accepted, estimate miss logged. No hub held.
- §9 step 2 (acceptance re-run on this tree): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 80-drt-pr` → ok, PASS, 27604 cases, 0 rise(s), 0 unpinned; `.reports/tsl/drt/pr.json` lists `signatureCount` (200 cases, 121 ok, 79 throw, 0 divergences, 0 harness) and not in notRun; `npx vitest run packages/cli` (includes `effect-oracle-port-data.test.ts`) → 41 files, 926/926; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 158 files byte-identical. `pnpm check exits 0`: left to the train (§9.1).
- §9 step 3 (reviewer mutations, hand-applied, each reverted with `git checkout`): finding-specific: F1 the new `BOUNDED` entry removed → killed (`spread-calls.test.ts` "every call that still spreads an array is listed as bounded…", 1 failed); F2 source call changed (`requiredData(port).slice().map(`) → killed (same test: unlisted spread and stale entry); F3 entry names the wrong file (`effect.ts`) → killed (same test). Implementation, independent of earlier lists: RV1 `decPort` field list includes optional fields → killed (translate port-data "an optional field … is not part of the script"); RV2 every Lean data term binds `data<p>_0` → killed (translate port-data "a required data field is decoded…"); RV3 services script carries `values[0]` for every data field → killed (drt port-data "a case carries…" + cli port-data, 3 failed). 6/6 killed, 0 survivors.
- §9 step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` exit 0 (756 valid; stale-tracker warning expected on a branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (331 CCRs); `node scripts/check-lean-axioms.mjs TsLeanCorpus` clean.
- §9 step 5 (pre-merge gate, final tree = `main` 58b3e4776 + branch): R4: `gen-corpus-lean.mjs --check` → no diff (no regeneration commit); TSIR goldens and digest not listed. `npx vitest run packages/drt` → 25 files, 496/496; `npx vitest run packages/tsir` → 33 files, 2079/2079 (includes `spread-calls.test.ts` 9/9, the train's red); `npx vitest run packages/translate` → 200 files, 3300/3300; `npx vitest run packages/cli` → 41 files, 926/926; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean 75-lake-corpus 77-regeneration 78-lean-determinism 79-source-maps 80-lake-oracle 80-drt-pr` → all ok. No flakes. Load 10.63-17.67 (1-min) during the runs.
- Note for the train: when T-P5-16 lands first, `spec/README.md` Change History meets the append-only conflict wf110-train-1 recorded (CCR-EL-339's entry after CCR-EL-338's); §9.1 step 2 resolves it.
- Baseline-only: n/a (no full run; the train runs it).
- train: ready

### 2026-12-18T08:55Z · wf110-train-2 · review → done
- Merge train wf110-train-2 (§9.1), carrying T-P6-73, T-P5-16, T-P5-21 in that order onto `main` 58b3e4776; this agent reviewed none of them.
- Stack position 3: on T-P5-16. Append-only conflict in `spec/README.md` in the rebased form of aa7f4a211, resolved by the train per §9.1 step 2: T-P5-21's CCR-EL-339 entry renumbered 1.341 → 1.343 above CCR-EL-338 (1.342) and CCR-EL-340 (1.341), Revision 1.343; the rebased commit's message names the resolution; `check-registries`, `check-links`, `check-ccr` exit 0 (333 registered, 333 cited). This is the last carried task: R4 ran here (below) and produced no regeneration commit.
- R4 on the stack top (0be818523): `gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, `tsl-census.mjs --corpus generality` → no diff (no regeneration commit; digest inputs unchanged, `verify.test.ts` green in the gate).
- full gate: train wf110-train-2, `pnpm check` on the stack top 0be818523 (detached worktree ../tsl-train-wf110-2): exit 0, run-check: all steps passed; vitest 3 failed | 17368 passed (17371), the 3 failures are the known baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only); no flake re-runs needed. Load during the run: 1-min 14.5-21.0 (loadavg samples 18.57 at start, 20.93, 19.43, 16.01, 15.84, 17.59, 15.20 at end). `main` did not move during the gate.
- Ticks the "`pnpm check` exits 0" acceptance line. Status: done; merged with `git merge --ff-only` in stack order.

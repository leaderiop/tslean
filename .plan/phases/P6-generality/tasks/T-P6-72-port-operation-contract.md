---
id: T-P6-72
title: "Judge a Context.Service port operation by a declared contract under R-External, and port the two blocked SignatureHistory theorems"
phase: P6
lane: front
status: done
owner: wf108-impl-T-P6-72
claimed_at: "2026-12-17T13:36Z"
size: M
priority: normal
depends_on: [T-P5-04a, T-P6-71, T-P2-158, T-P5-18]
human_gate: null
touches:
  - "packages/front/src/ownership/external.ts"
  - "packages/front/test/port-operation-contract*.test.ts"
  - "fixtures/README.md"
  - "packages/front/test/fixtures/port-operation-contract*/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "proof/TsLeanProofs/SignatureHistory.lean"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/registry/effect.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/oracle.test.ts"
kpis: [TSL-C3, TSL-E3]
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-331
---

# T-P6-72 — Judge a port operation by a declared contract under R-External; port the two blocked SignatureHistory theorems

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P5-04a](../../P5-adapters/tasks/T-P5-04a-effect-proof-port-a.md)
> **Filed by:** T-P5-04a (wf102-impl-T-P5-04a), PROTOCOL §6 step 5: two legacy theorems are not portable because of a refusal no task owns.

## Goal

`v:apps/signature-history.ts#SignatureHistory.signaturesFor` (today `TSL-E309`) and `v:…#signatureCount` (today `TSL-E217`, it calls the former) extract, soundly, and the two legacy theorems T-P5-04a recorded as not portable (`signatureCount_matches_signaturesFor`, `signatureCount_stub`) are stated and proved over the emitted definitions in `proof/TsLeanProofs/SignatureHistory.lean`; or the refusal is shown to be the only sound verdict and each theorem is recorded obsolete with that reason.

## Why

T-P5-04a (`.plan/reports/P5-proof-port/T-P5-04a.md`) restated 15 of the 17 legacy theorems of its four modules. The static accessor `SignatureHistory.use((h) => h.signaturesFor(query))` hands its `query` record to the port operation, a function value whose body is not in the program (R-External case 2, EL-COMP-007 §9, `packages/front/src/ownership/external.ts`). `readonly` is not a contract (spec 007 §2), so the refusal is correct today: a handler could write `query`. T-P3-17 gave contracted externals a `modifies`/`captures` clause judged place by place; a port operation has no such contract, and no task owns giving it one.

## Read first

- `packages/front/src/ownership/external.ts` (case 2, `contractedHandOff`), the T-P3-17 handoff
- EL-COMP-007 §9 (R-External), EL-COMP-011 §3, §5 (ports)
- `fixtures/apps/signature-history.ts`; `fixtures/golden/tsir/manifest.json` `refused`
- `.plan/reports/P5-proof-port/T-P5-04a.md`; the legacy `proof/Proof/SignatureHistory.lean`

## Deliverables

- the R-External change and its tests (`packages/front/test/port-operation-contract*.test.ts`), or the recorded finding that no sound change exists
- regenerated TSIR goldens, Lean corpus and verify digest (R1–R3)
- the two theorems in `proof/TsLeanProofs/SignatureHistory.lean` (reuse `TsLeanProofs.ServicePort.Ok`/`runEff`), and a handoff table mapping each to its new theorem or obsolete reason

## Instructions

1. Decide where a port operation's contract comes from (the port's declaration, an adapter registry row, or the Effect run semantics) and record it in the handoff; a spec change needs a CCR (§8). Do not treat `readonly` as a contract.
2. An operation whose contract neither `modifies` nor `captures` an argument place accepts any operand there; every uncontracted operation stays refused `TSL-E309`.
3. Regenerate in order: TSIR goldens → Lean corpus → digest; compare the digest's claims part against `main` (R3).

## Acceptance criteria

- [x] `signaturesFor` and `signatureCount` leave `refused` in `fixtures/golden/tsir/manifest.json`, or each remaining refusal is recorded with its reason — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (check-step 72)
- [x] an uncontracted function value handed a writable record still refuses `TSL-E309` (test)
- [x] `lake build TsLeanProofs` exits 0 and `node scripts/check-lean-axioms.mjs TsLeanProofs` is clean
- [x] both theorems appear in the handoff with their new theorem or an obsolete reason
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A contract that the handler cannot be held to is an assumption: it must appear in the assumption register (check-step 73), not be silently trusted.

## Out of scope

- Layer wiring (`TSL-E402`): `SignatureHistoryNone`, `signatureHistoryFromSignatures`.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T15:40Z · wf105-impl-T-P6-72 · in-progress → blocked (on T-P6-71)
- Claimed 9b624dd6e; touches amended on main (20870165b: `packages/front/src/adapters/effect.ts`, `packages/front/src/registry/effect.ts`, `spec/components/007-ownership-tier1.md`, `spec/components/011-effect-adapter.md`, `spec/README.md`, CCR-EL-331 reserved; 75fce6ed0: `packages/front/test/fixtures/port-operation-contract*/**`; 185397f74: `fixtures/README.md`).
- **Decision (Instruction 1): where the port operation's contract comes from.** From the Effect run semantics, as the Layer binding's ASSUMED contract (EL-COMP-011 §5): the services record `R` is instantiated with the bound handler and every proof quantifies over `R`, whose operations are Lean functions of their arguments, which can neither write nor keep them. So the contract is `PORT_OPERATION_CONTRACT = { modifies: [], captures: [] }` (`packages/front/src/registry/effect.ts`). Not the port's declaration (`readonly` is no contract, spec 007 §2, and no declaration syntax for a contract exists), not a per-port registry row (ports are program declarations, the registry keys library origins). Pitfall honoured: the contract is never silent. The Effect adapter (`lowerPortOperation`) records an `external` assumption (`a:external.<n>`, note `portContractNote`, naming the operation under each port key) at the call's own span whenever an operand may hold a writable slot (`mayHoldSlot`, a superset of R-External's `holdsWritable`), and `ownership/external.ts` applies the contract only to a port operation call that carries that record at its span (file, start, end; kind `external`; note prefix `PORT_CONTRACT_NOTE`). A port operation call without it is uncontracted; a port operation read out as a value, a parameter, a local and every other function value of unknown body stay `TSL-E309`. Spec change CCR-EL-331 (EL-COMP-007 revision 1.27 §9 *A port operation*, EL-COMP-011 revision 1.10 §5, spec/README revision 1.331).
- Done on the branch: `SignatureHistory.signaturesFor` and `signatureCount` leave `refused` (TSIR goldens, Lean corpus incl. the new `Apps/SignatureHistory/Oracle.lean`, digest regenerated in order); the register gains `a:external.1` (ASSUMED, declaration scope, `fixtures/apps/signature-history.ts:41`), attached to both new theorems. Theorem table:

  | Legacy theorem | New theorem (`proof/TsLeanProofs/SignatureHistory.lean`) |
  |---|---|
  | `signatureCount_matches_signaturesFor` | `TsLeanProofs.SignatureHistory.signatureCount_matches_signaturesFor`: for every services record `svc`, `Ok (runEff (signatureCount query) svc) n → ∃ sigs, Ok (runEff (svc.«qadi/SignatureHistory».signaturesFor query) ()) sigs ∧ TsLean.Array.length sigs = n` (PROVEN) |
  | `signatureCount_stub` | `TsLeanProofs.SignatureHistory.signatureCount_stub`: `TsLean.run (runEff (signatureCount q) stubPorts) = some (.ok (TsLean.Array.length []))` (PROVEN, `rfl`) |

- Commands and results so far (load 11-33):
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; R3 claims part vs main: summary extracted/translated/built 392→394, extractionRefused 19→17, theorems/proven 931→933, declarationsWithProvenTheorems 248→250; register +`a:external.1`; theorems +2 PROVEN; verdict and steps unchanged.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh.
  - `lake build TsLeanProofs` → exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean.
  - `npx vitest run packages/front/test/port-operation-contract.test.ts` → 20 passed.
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-72` → 19 paths, all inside.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- Implementer mutations (each → killing test in `packages/front/test/port-operation-contract.test.ts`): external.ts port-op contract ignored → "Ledger.lookup is extracted" (10 fail); contract always applied → "refuses every port operation call once its record is gone"; kind check dropped → "does not take a record of another kind"; note-prefix check dropped → "… another note"; span key without start / end / file → "… at another span" / "… ending elsewhere" / "… in another file"; contract `captures: [0]` / `modifies: [0]` → "neither modifies nor captures a place" (+10); adapter record dropped → "is extracted" (11); record always → "records the ASSUMED contract at exactly …"; `some`→`every` → "keptRecordAmongPrimitives is extracted"; `mayHoldSlot` option branch / fn exemption / primitive exemption removed → "records the ASSUMED contract at exactly …"; note listing keys only → same; note prefix removed → 12 fail. A `!isLowerRefusal(call)` guard survived and was removed (a refused call's declaration is refused; a cast's assumption behaves the same).
- **Blocked (PROTOCOL §6.3(c)).** Three files outside touches must change, all held by **T-P6-71** (claimed, wf104-impl-T-P6-71; its branch is train-bounced and back in review): `packages/front/test/adapter-effect.test.ts` (its "production extraction withholds none of them" test pins `SignatureHistory.signaturesFor` `TSL-E309` and `signatureCount` `TSL-E217`; fails: `npx vitest run packages/front` → 1 failed | 8867 passed), `packages/translate/test/sourcemap.test.ts` (the corpus `totals:` pin: functions +2, front refusals −2; fails), `.reports/tsl/drt/pr.json` (the DRT PR pin, `packages/cli/test/drt-gate.test.ts` "the committed pin is fresh" fails: `npx vitest run packages/cli` → 1 failed | 891 passed). `depends_on` += T-P6-71 on main. **Unblocking condition:** T-P6-71 `done`. **Then:** a §6.3 plan commit adds the three paths; rebase onto main; R4 (gen-tsir-goldens → gen-corpus-lean → digest, re-compare the claims part); update the two pins (adapter-effect: drop the two refusals from the expected map and check all ten WITHHELD extracted; sourcemap totals: +2 functions, −2 front refusals, with the T-P6-72 reason in the title); re-pin the DRT PR report the way T-P6-71 did (`pnpm ts-lean drt --profile pr`, pin `.reports/tsl/drt/pr.json`); run `npx vitest run packages/front`, `packages/cli`, `packages/translate`, `packages/drt` whole suites; `status: review`. `pnpm check` exits 0: deferred to §9 step 5.

### 2026-12-17T18:01Z · wf107-impl-T-P6-72 · blocked → in-progress → blocked (on T-P2-158 and T-P5-18)
- Continuation after T-P6-71 merged (c790e438f). Plan commits on main: 9d7985819 (touches +`packages/front/test/adapter-effect.test.ts` +`packages/translate/test/sourcemap.test.ts`, owner wf107-impl-T-P6-72, depends_on += T-P2-158: `.reports/tsl/drt/pr.json` is exclusive (D-14) and T-P2-158 took it in 1baacff7d minutes before this continuation); 088ce50d3 (depends_on += T-P5-18, see below). Branch rebased onto main (the spec/README.md Change History conflict resolved append-only: CCR-EL-331 is now revision 1.334, prepended; the digest conflict resolved by regeneration).
- R4 after rebase, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 goldens, no change; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → only `lean/TsLeanCorpus/Apps/SignatureHistory/Oracle.lean` changed (T-P5-14's oracle now gives the reason "the operation `qadi/SignatureHistory.name` is not a required function (EL-COMP-011 §5)" for both entries in place of the old no-codec reason); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass. Digest claims part vs rebased main: register +`a:external.1` (external); summary extracted/translated/built 395→397, extractionRefused 14→12, theorems/proven 935→937, declarationsWithProvenTheorems 251→253; theorems +`TsLeanProofs.SignatureHistory.signatureCount_matches_signaturesFor`, +`…signatureCount_stub` (both PROVEN); verdict and steps unchanged. Each change comes from the two declarations this task extracts and the two theorems it restates. `.reports/tsl/verify/report.json` is not committed: it is outside touches (T-P2-158 lists it), no gate checks it, and it was already stale on main.
- Pins updated (commit 2a7b027b3): `adapter-effect.test.ts` production extraction now expects only `DOCUMENTED` and checks all ten `WITHHELD` computations extracted; `sourcemap.test.ts` totals 189 functions, 12 front refusals (title gives the T-P6-72 reason).
- Gate results (load 15-84):
  - `npx vitest run packages/front` → 172 files, 8887 passed.
  - `npx vitest run packages/translate` → 1 failed | 3281 passed: `oracle.test.ts` "dispatches every corpus function and constant": the two new Effect entries are refused by the oracle with the reason above, and the test pins the refused and answered Effect entries exactly. Out of touches; held by **T-P5-18** (claimed, f043c796f). Making the oracle answer them would also change the same exact list, so the file must change either way.
  - `npx vitest run packages/cli` → 1 failed | 892 passed: `drt-gate.test.ts` "the committed pin is fresh" (`apps/signature-history.ts` tsirHash moved). Needs the `.reports/tsl/drt/pr.json` re-pin; held by **T-P2-158** (in-progress).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one at a time, each exit 0: 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 88-census-generality-fresh. (80-drt-pr not run: it fails on the same stale pin.)
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-72` → 21 paths, all inside; spec check-registries/links/ccr → 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean; no tracker change on the branch.
- Mutation (re-pin): `portOperationContract` returns no contract (`false ? … : undefined`) → `adapter-effect.test.ts` "the production extraction withholds none of them" fails. The earlier list of mutations (handoff above) stands; the rebase did not change the source files.
- **Blocked (PROTOCOL §6.3(c)).** Unblocking condition: **T-P2-158 done and T-P5-18 done**. Then: a §6.3 plan commit adds `.reports/tsl/drt/pr.json` and `packages/translate/test/oracle.test.ts` to touches; rebase; R4 again (goldens → corpus → digest); in `oracle.test.ts`, accept the two entries' reason (or, if T-P5-18 or a follow-up makes the oracle answer a port with an optional data field, add them to the answered Effect list); re-pin `pnpm ts-lean drt --profile pr` → commit `.reports/tsl/drt/pr.json`; re-run `npx vitest run packages/front`, `packages/translate`, `packages/cli` and step 80-drt-pr; `status: review`. `pnpm check` exits 0: deferred to §9 step 5.
- Open (not filed): the DRT oracle refuses any Effect computation whose port record has a non-function field (here the optional `name?: string` of `SignatureHistoryShape`), so signaturesFor/signatureCount get no DRT run. Coverage gap, not a soundness issue; the orchestrator may file it against the P5 adapters.

### 2026-12-18T00:05Z · wf108-impl-T-P6-72 · blocked → in-progress → review
- Unblocked (§10): T-P2-158 and T-P5-18 are `done` on main. Plan commit 9ffd00dab on main: `status: in-progress`, owner wf108-impl-T-P6-72, touches += `.reports/tsl/drt/pr.json` (D-14 exclusive; no other active task lists it), `packages/translate/test/oracle.test.ts` (no other active task lists it). Branch rebased onto 9ffd00dab: `spec/README.md` Change History resolved append-only (CCR-EL-331 renumbered to revision 1.336, prepended above T-P5-18's 1.335; Revision bumped to 1.336); the digest conflict resolved by regeneration.
- R4 after rebase, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 goldens, no change; `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → 158 files, no change; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass (TSL-C3 271/335, 80.90 %), digest regenerated (commit 200667c70). Claims part vs main 9ffd00dab: summary extracted/translated/built 395→397, extractionRefused 14→12, theorems/proven 935→937, declarationsWithProvenTheorems 251→253; register +`a:external.1` (external); theorems +`TsLeanProofs.SignatureHistory.signatureCount_matches_signaturesFor`, +`…signatureCount_stub` (both PROVEN); verdict and steps unchanged. Every change comes from the two declarations this task extracts and the two theorems it restates. `.reports/tsl/verify/report.json` restored (not in touches).
- `oracle.test.ts` (commit 49665bead): after T-P5-18 the oracle still refuses the two new Effect entries with "the operation `qadi/SignatureHistory.name` is not a required function (EL-COMP-011 §5)" (the port record's optional data field `name`). The test now pins exactly these two keys to that reason and keeps every other assertion (only `unknown`-codec refusals otherwise, the answered Effect list unchanged). Mutations: reason string altered in the test → "dispatches every corpus function…" fails; refusal reason altered in `packages/translate/src/oracle.ts` `portsOf` → same test fails.
- DRT re-pin (commit 664340c4e): `pnpm ts-lean drt --profile pr` → exit 0, `drt: PASS (seed 1592606800)`, 122 functions, 23604 cases, divergences 0, flaky 0, harness 0. `pr.json`: `apps/signature-history.ts` tsirHash moves; not-run += `SignatureHistory.signaturesFor` (class member, reached through `signatureCount`) and `signatureCount` (the oracle reason above); `optionRow`/`resultRow` not-run reasons follow main's T-P5-18 wording ("the DRT gate does not run an Effect function yet (T-P5-11)"). `.reports/tsl/drt/divergences.json` (rewritten by the run, profile nightly→pr) restored: not in touches.
- Follow-up filed (§6 step 5): **T-P5-21** (plan commit 9cb7e7c66 on main, T-P5-EXIT depends_on += T-P5-21): the DRT oracle and the Node stubs run an Effect computation whose port record has a data field, so `signatureCount` gets a DRT run. Coverage gap, not soundness.
- Pre-review gate (load 11-20, one command at a time):
  - `npx vitest run packages/front` → 173 files, 8891 passed
  - `npx vitest run packages/translate` → 198 files, 3292 passed
  - `npx vitest run packages/cli` → 38 files, 893 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, each exit 0: 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (acceptance 1: both leave `refused`)
  - `npx vitest run packages/front/test/port-operation-contract.test.ts` → 20 passed (acceptance 2: an uncontracted function value still refuses TSL-E309)
  - `lake build TsLeanProofs` → exit 0 (119 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean (acceptance 3)
  - theorem table: second handoff entry above, unchanged (acceptance 4)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-P6-72` → 23 paths, all inside its touches on main; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 0; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Implementer mutations: the lists in the two entries above stand (source unchanged by this continuation); new ones above for the oracle pin.
- `pnpm check` exits 0: deferred to §9 step 5 (the merge train). Branch base 9ffd00dab; main has since gained plan commits only (9cb7e7c66 and others' plan/claim commits).
- Open: none.

### 2026-12-18T00:55Z · wf108-rev-T-P6-72 · review → review (approved (train))
- §9 step 1: diff read against Goal, Deliverables, Instructions, Pitfalls, Out of scope. The contract comes from the Layer binding (EL-COMP-011 §5), `readonly` is not used as a contract, and the pitfall holds: the adapter records `a:external.<n>` at the call span, and R-External applies `PORT_OPERATION_CONTRACT` only to a `pkg:effect/Context#Service.op` call that carries that record. Checked in a freshly generated verify report (`.tmp`, not committed): `a:external.1` is in the assumptions of `SignatureHistory.signaturesFor` and of both new theorems. Layer wiring (`TSL-E402`) is untouched. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Touches block identical to main's. `node scripts/check-plan.mjs --touches-diff T-P6-72` → 23 paths, all inside. The task holds no §8.1 hub. Deviations accepted: `.reports/tsl/verify/report.json` and `.reports/tsl/drt/divergences.json` are generator by-products outside touches, and restoring them is right. The `optionRow`/`resultRow` not-run reasons in `pr.json` are generator output that follows T-P5-18 (step 80-drt-pr and the drt-gate pin-freshness test pass).
- Rebased onto main f8a8d8da9 (plan-only commits since 9ffd00dab; clean). R4, in order: `gen-tsir-goldens.mjs` → 53, no change; `gen-corpus-lean.mjs` → 158 files, no change; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass (TSL-C3 271/335, 80.90 %), digest unchanged. Claims part vs main: register +`a:external.1`; summary extracted/translated/built 395→397, extractionRefused 14→12, proven/theorems 935→937, declarationsWithProvenTheorems 251→253; theorems +`signatureCount_matches_signaturesFor`, +`signatureCount_stub` (PROVEN). Verdict and steps are unchanged. Every change is explained by the implementer's handoff.
- Acceptance re-run: `gen-tsir-goldens.mjs --check` → exit 0, and the manifest `refused` lists neither `signaturesFor` nor `signatureCount` (only the two Layer constructions). `npx vitest run packages/front/test/port-operation-contract.test.ts` → 20 passed (`refusedFunctionValue`, `refusedLocalFunctionValue` and `refusedEscapedOperation` still give TSL-E309). `lake build TsLeanProofs` → Build completed successfully (119 jobs). `check-lean-axioms.mjs TsLeanProofs` → clean. The theorem table is present.
- Reviewer mutations (independent; `packages/front/test/port-operation-contract.test.ts` unless stated):
  - model test `PORT_OP_MODEL` → `Context#Service`: killed (11 failed)
  - note operation list reversed: killed (1)
  - only the first operand tested by `mayHoldSlot`: killed (8)
  - assumption recorded at the callee span, not the call span: killed (11)
  - `spanKey` keeps the start offset only: killed (2)
  - `mayHoldSlot` treats a function as a slot: killed (1)
  - `oracle.test.ts` exclusion `e.refused !== portDataField` dropped: killed. Expected key renamed: killed.
  - `signatureCount_stub` restated with a length-1 list: Lean error (killed).
  - Survivors, both equivalent on every reachable input: (a) the `new Set` dedupe of the note's operation list (the port keys under one shape identity are already distinct; note text only). (b) `expr.model === PORT_OP_MODEL ? … : row` → `row ?? portOperationContract(…)`: the port-contract note is written only by `lowerPortOperation`, at the span of the port operation call it lowers, so no other expression carries a record at its span.
  - 8 probes in total: 6 killed, 2 survivors justified as equivalent.
- Pre-merge gate on the rebased tree (load 8-19), one command at a time:
  - `npx vitest run packages/front` → 173 files, 8891 passed
  - `npx vitest run packages/translate` → 198 files, 3292 passed
  - `npx vitest run packages/cli` → 1 failed | 892 passed. The failure is `drt-gate.test.ts` "leakyExit (shared worker, 3 cases)", cases 2 vs 3: a runner-timing test that this diff does not touch. Re-run alone (`-t leakyExit`) → 2 passed. Whole `drt-gate.test.ts` → 44 passed. Load 19.01/19.13/16.95 (§11.10 load flake).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, each exit 0: 72-tsir-goldens, 71-tsir-determinism, 73-assumptions, 71-census-freshness, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs, 77-regeneration, 78-lean-determinism, 79-source-maps, 80-lake-oracle, 80-drt-pr, 88-census-generality-fresh
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (stale-tracker warning only, by design on a branch); `check-registries && check-links && check-ccr` → 0.
- Not a solo exception: no §7 (a)/(b) path in the diff, not an exit task. Full gate: the merge train (§9.1). baseline-only: pending the train's full gate.
- Verdict: approved (train)
train: ready

### 2026-12-18T02:52Z · wf108-train-1 · review → done
- Merge train wf108-train-1 (PROTOCOL §9.1), carrying T-P5-11 then T-P6-72; boarded at main d054fa4d1. T-P6-72 stacked on T-P5-11 (position 2, last).
- Append-only conflict resolved by the train in `spec/README.md` (the Document Control Change History cell, §8): both entries kept in stack order, T-P6-72's CCR-EL-331 entry renumbered **1.337** above T-P5-11's 1.336 (CCR-EL-334), Revision 1.337. Recorded in commit 0abd669a6 ("T-P6-72: train wf108-train-1 resolves append-only conflict (spec/README.md)" in its message). `node spec/scripts/check-registries.mjs` → 5 registries OK; `check-links.mjs` → 289 active links OK; `check-ccr.mjs` → 327 registered, 327 cited, coverage OK.
- R4 on the stack top (TSIR goldens → Lean corpus → digest): `gen-tsir-goldens.mjs` → 53 goldens, no change; `gen-corpus-lean.mjs` → 158 files, no change; `pnpm ts-lean verify --gate --report … --digest …` → verdict pass (TSL-C3 271/335, 80.90 %), digest unchanged (claims part as in the reviewer's entry). No regeneration commit needed. `.reports/tsl/drt/pr.json` pin stays fresh with T-P5-11 below it (step 80-drt-pr ok in the gate).
- full gate: train wf108-train-1, `pnpm check` on the stack top e2334cd2e → exit 0, `run-check: all steps passed` (36 steps ok); vitest 3 failed | 17261 passed (17264), the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes.
- main moved during the gate (d054fa4d1 → f5b04da5a): two `plan(amend)` commits on T-P6-44's task file only; the stack was rebased onto f5b04da5a with no conflict (§9 step 3 rule: nothing to re-run beyond `check-plan`).
- Acceptance line "`pnpm check` exits 0" ticked from that run. Status: done.

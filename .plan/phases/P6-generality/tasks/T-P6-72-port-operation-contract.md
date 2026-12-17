---
id: T-P6-72
title: "Judge a Context.Service port operation by a declared contract under R-External, and port the two blocked SignatureHistory theorems"
phase: P6
lane: front
status: in-progress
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

- [ ] `signaturesFor` and `signatureCount` leave `refused` in `fixtures/golden/tsir/manifest.json`, or each remaining refusal is recorded with its reason — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (check-step 72)
- [ ] an uncontracted function value handed a writable record still refuses `TSL-E309` (test)
- [ ] `lake build TsLeanProofs` exits 0 and `node scripts/check-lean-axioms.mjs TsLeanProofs` is clean
- [ ] both theorems appear in the handoff with their new theorem or an obsolete reason
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A contract that the handler cannot be held to is an assumption: it must appear in the assumption register (check-step 73), not be silently trusted.

## Out of scope

- Layer wiring (`TSL-E402`): `SignatureHistoryNone`, `signatureHistoryFromSignatures`.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

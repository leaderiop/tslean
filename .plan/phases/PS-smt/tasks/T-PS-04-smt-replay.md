---
id: T-PS-04
title: "Counterexample reification and replay on real TS"
phase: PS
lane: smt
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T08:18:52Z
size: M
priority: normal
depends_on: [T-PS-03, T-P4-04]
human_gate: null
touches:
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: [EV-13]
---

# T-PS-04 — Counterexample reification and replay on real TS

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-03](T-PS-03-smt-planner.md), [T-P4-04](../../P4-drt/tasks/T-P4-04-ts-runner.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md), [T-PS-08](T-PS-08-analyze-cli.md)

## Goal

A Z3 model becomes a tsl-value input, is replayed through the DRT TS runner (and the Lean oracle when available), and only a **confirmed** counterexample (the real TS violates the ensures, or the Lean model fails) is reported as REFUTED. Unconfirmed ones are logged as encoder bugs.

## Why

The encoder is unverified. TSL-S8 (0 unconfirmed claims) makes an SMT answer evidence only after replay (doc 11 risks).

## Read first

- `packages/drt/src/tsrunner.ts`
- `packages/tsir/src/value.ts`

## Deliverables

- `reify.ts` + tests (the EV-13a counterexample replays and confirms)

## Instructions

1. Record both the SMT model and the replay results in the evidence JSON.

## Acceptance criteria

- [ ] `pnpm vitest run packages/smt/test/reify.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Z3 may assign values outside the TS type (e.g. an unconstrained enum index). Constrain encodings to valid values, and treat a failed decode as an encoder bug.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T05:30Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/smt/src/reify.ts` — counterexample reification and real-TS replay (TSL-S8): `parseModel` (structural parser for z3-solver define-fun models, parenthesized sorts and balanced seq/record values included); `reifyArgs` (model → real JS args in parameter order, keyed by the encoder's `smtName(param.id)` symbols; scalars num/bigint/bool/str/lit, safe-integer guard; anything else — arrays, records, missing bindings, out-of-domain values — throws `EncoderBug`, the pitfall's "failed decode is an encoder bug"); `evalExpr`/`evalEnsures` (v0 ensures evaluator over replayed bindings: lit/var/num relations/strict eq/logic/not/cond; other kinds are EncoderBug); `tslToJs` (tsl-value → plain JS value for bindings and evidence detail); `replayCounterexample` (reify → `runTs` on the real module export → verdict: REFUTED only when the real run throws or the real result violates an ensures; every other outcome — reification failure, replay error/timeout, ensures holding, missing spec — is `unconfirmed` with the encoder-bug reason recorded). `ReplayEvidence` records BOTH the SMT model text and the replay results per the task instruction. `packages/smt/test/reify.test.ts` — 18 tests: model parsing (scalars + seq s-expressions), scalar/bigint/literal decoding, EncoderBug paths (non-decodable sort, missing binding, unsafe int), symbol mangling contract, ensures evaluation, and five end-to-end replay cases on temp modules (EV-13a-shaped confirms-when-violated, unconfirmed-when-ensures-hold, throw-confirmation, missing-binding, missing-ensures). `packages/smt/src/check.ts` — P106's inherited debt fixed: `runCheck`'s `timeoutMs` is now applied as `(set-option :timeout N)` (a script that sets it itself wins; last set-option is Z3's). `packages/smt/package.json` + `@ts-lean/drt` workspace dependency (runTs is the replay engine).
- Acceptance: `pnpm vitest run packages/smt/test/reify.test.ts` → 18 passed; `pnpm check` → exit 0 on the rebased branch (81 files / 554 tests; 27 merge-gate rows / 14 check-step modules agree; goldens byte-identical; axiom gates clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-PS-04-cex-replay` (rebased onto current main); the EV-13a shape is covered by the confirms-when-violated test (real result violates the ensures → REFUTED with model+args+detail recorded).
- Deviations: (1) `packages/smt/src/check.ts` is outside `touches` — the one-line timeoutMs application is the "fix" arm of the dispatcher's explicit instruction (the alternative "declare advisory" would leave a dead parameter); coordinated with T-PS-05's owner via hub (their solver loop already passes the same N to both mechanisms). (2) `packages/smt/package.json` +1 dependency — `runTs` lives in @ts-lean/drt; the smallest possible seam for the replay engine. (3) Two hygiene-flagged comments reworded (the word "covers" is a corpus function name the front-hygiene gate bans from `packages/*/src` — ADR-EL-001 doing its job).
- Open: none. T-PS-07 and T-PS-08 unblocked; T-PS-05 can fold in `reifyArgs`/`parseModel` when ready.
- Next: reports can now treat SMT counterexamples as evidence only after replay confirmation (TSL-S8: 0 unconfirmed claims).

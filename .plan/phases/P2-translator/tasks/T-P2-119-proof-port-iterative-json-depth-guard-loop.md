---
id: T-P2-119
title: "Proof port: the 5 IterativeJsonDepthGuard loop theorems over the emitted loop (T-P1-10 pattern)"
phase: P2
lane: translate
status: claimed
owner: wf73-impl-T-P2-119
claimed_at: 2026-12-13T17:03Z
size: M
priority: normal
depends_on: [T-P2-23, T-P0-79]
human_gate: null
touches:
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - ".plan/reports/P2-proof-port/T-P2-119.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-119 — IterativeJsonDepthGuard loop theorems

> **Status:** `claimed` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** wf48-impl-T-P2-23 (2026-12-12): the 5 of 45 JSON theorems T-P2-23 could not state, because the loop is refused.

## Goal

Once T-P0-79 emits `iterative-json-depth-guard#exceedsJsonDepth` (the `while` loop over an explicit stack), prove the 5 legacy
theorems over THE LOOP, never over a recursive resynthesis: `exceedsJsonDepth .null m = JsNum.gt (.int 0) m` (restating
`exceedsJsonDepthRec_leaf_null`, J5), `exceedsJsonDepth_arr_empty` / `_obj_empty` (premise `JsNum.gt (.int 0) m = pure false`,
witness `(-1)`, J1), and budget monotonicity (`exceedsJsonDepthRec_mono` restated as a stack invariant, `exceedsJsonDepth_mono` at the
one-frame stack). If T-P0-79 ends with the refusal recorded as final, this task is dropped with that reason.

## Read first

- `.plan/reports/P2-proof-port/T-P2-23.md` (IterativeJsonDepthGuard table) and `T-P2-11h.md` (J1-J5 plans).
- `proof/TsLeanProofs/JsonDepthGuard.lean` (`rec_mono_core`, the JsNum facts `lt_of_le_lt`, `lt_ok`, `add_one_ne_frac`, the
  `frac`-corner handling) and a T-P1-10 loop proof (termination measure + invariant).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] the 5 theorems proved over the emitted loop's unfolding equation (termination measure: total size of the stacked values;
  invariant: budget-`m2` `true` from a stack implies budget-`m1` `true` from the same stack), each listed in the report
- [ ] the digest regenerated (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest
  packages/cli/test/golden/corpus.report.digest.json`, gate `packages/cli/test/verify.test.ts`), claims changes justified (R3)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

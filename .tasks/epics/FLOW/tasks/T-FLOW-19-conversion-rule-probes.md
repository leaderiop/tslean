---
id: T-FLOW-19
title: "Fix the stale timing comment in vitest.config.ts and add end-to-end probes for the result, thrown, slot and element conversion rules"
phase: FLOW
lane: translate
status: claimed
owner: impl-T-FLOW-19
claimed_at: 2026-10-05T09:58Z
size: S
priority: normal
depends_on: [T-FLOW-07]
human_gate: null
touches:
  - "vitest.config.ts"
  - "packages/translate/test/flow-conversions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.5]
fulfils: []
relates: [T-FLOW-07, T-FLOW-05]
---

# T-FLOW-19 — Stale timing comment and end-to-end probes for four conversion rules

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-07 review. T-FLOW-07 is `done`.

## Goal
`vitest.config.ts` no longer names the deleted `widening-flows.test.ts`, and the `result`, `thrown`, `slot` and `element` conversion rules each have an end-to-end probe (real TypeScript through the front end and `emitExpr`, asserting the emitted Lean) like the `place`, `declared` and `parameter` rules already have in `flow-conversions.test.ts`.

## Why
- **Stale comment.** The timeout table's `unit` entry (`vitest.config.ts:134`) records `widening-flows.test.ts` timing history, but T-FLOW-07 deleted that file; a reader is sent to a file that does not exist.
- **Probe gap.** T-FLOW-07's rule-skip mutations for result, slot, thrown and element were killed only by guard tests after two late additions; the real-compiler probes cover place/declared/parameter. A rule-skip in `emitExpr` for these four is killed today by indirect tests, not by a probe naming the rule.

## Findings addressed
- C01.5: the replaced black-box guard's coverage, made explicit per rule.

## Decision
- D-02, D-10 (the conversion point and its flow roles). No new decision.

## Read first
- `packages/translate/test/flow-conversions.test.ts` (the real-compiler probe shape), `conversion-point-guard.test.ts`, `translate/src/convert.ts`, the T-FLOW-07 handoff.
- `vitest.config.ts` lines 129-142.

## Deliverables
- `vitest.config.ts`: reword the `unit` timing note without the deleted file (keep the measured numbers only if attributed to a file that exists, else drop them). Comment only; the timeouts do not change. Check tracker V8 on this file in the claim commit.
- `packages/translate/test/flow-conversions.test.ts`: one probe per rule, each asserting the emitted Lean has the conversion: a returned widening value (`result`), a thrown widening value (`thrown`), a record or call slot (`slot`), and an array/tuple element (`element`).
- Mutation proof in the handoff: skip each of the four rules in `emitExpr`/`convert.ts`; each fails its probe specifically.

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/conversion-point-guard.test.ts` passes; the four rule-skip mutations fail the new probes
- [ ] `rg -n 'widening-flows' vitest.config.ts` → no match
- [ ] `pnpm check` exits 0 (the diff touches vitest.config.ts; three known failures only)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Any change to the timeout values or to `convert.ts` behaviour.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

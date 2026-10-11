---
id: T-VAL-07
title: "throw-values: tuple throws are encoded and compared with Node, not refused (update the T-VAL-05 fixture and test after T-CHK-06)"
phase: VAL
lane: translate
status: claimed
owner: impl-T-VAL-07
claimed_at: 2026-10-11T05:48:14Z
size: S
priority: normal
depends_on: [T-VAL-05, T-CHK-06, T-PIPE-07]
human_gate: null
touches:
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04]
findings: [C04.8]
fulfils: []
relates: [T-VAL-05, T-CHK-06]
---

# T-VAL-07 — throw-values admits tuple throws

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 implementer.

## Goal
The T-VAL-05 throw-values fixture and test still say tuples are refused until T-CHK-06. Once T-CHK-06 merges, a thrown tuple (`throw [1, "a"]`, a tuple-typed thrown value in a typed catch) is encoded through its form and compared with Node's capture exactly like records and unions; the stale "refused until T-CHK-06" row, comment and expectation are replaced.

## Why
After T-CHK-06 tuples are admitted types, so the refusal expectation is either a failing test or a pin of a now-false statement. The conformance of the throw encoding with `codec.inhabits` for tuples is otherwise unevidenced.

## Findings addressed
- C04.8: closed.

## Decision
- D-04 (the codec alone decides encodability; thrown values are `(<form enc> v)` for every type with a form).

## Deliverables
- `throw-values.test.ts` and its fixture: replace the tuple-refusal case with real-Lean vs Node rows for a 2-tuple, an optional-element tuple, a nested tuple in a record, and a tuple inside a union thrown value. If T-CHK-06 left some tuple shape refused for throws, the row asserts the refusal code instead and the handoff says why.
- Remove every stale mention (`rg -n "until T-CHK-06|T-CHK-06" packages/translate/test`).

## Acceptance criteria
- [ ] `pnpm vitest run packages/translate/test/throw-values.test.ts` passes with the new rows (spawning project; no new SPAWNING_TESTS entry needed if the file is already listed).
- [ ] Mutation: break the tuple encoder form and a new row fails by name.
- [ ] `rg -n "until T-CHK-06" packages/ fixtures/` → no match.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Translator source changes (a needed one is a §6.3 amendment with V8 edges).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

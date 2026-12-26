---
id: T-P11-26
title: "Unknown code has a default meaning: any value of its declared type or a throw, new at each call"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P11-24, T-P10-01]
human_gate: null
touches:
  - "packages/front/src/external-reads.ts"
  - "packages/translate/src/externals.ts"
  - "lean/TsLean/Global.lean"
  - "packages/front/test/unknown-code-default.test.ts"
  - "packages/front/test/fixtures/unknown-code-default/**"
  - "packages/translate/test/unknown-code-default.test.ts"
  - "packages/translate/test/fixtures/unknown-code-default/**"
  - "fixtures/README.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-023]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-26 — Unknown code has a default meaning: any value of its declared type or a throw, new at each call

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A call of an unlisted function no longer refuses its caller; nothing is known about its result.

## Why
Thales does this. Two calls with equal arguments may differ, so S6 cannot return.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/external-reads.ts`
- `packages/translate/src/externals.ts`
- `lean/TsLean/Global.lean`

## Instructions
1. The result is new at each call, and the value is tested at its typed uses: `.d.ts` files are not trusted.
2. It may write every object it can reach: apply the rules of T-P6-302.
3. The report lists each such call.
4. The answers come from a threaded supply: a function with such a call has the carrier with state of T-P10-01, and so has every function that calls it (ADR-EL-020 section 1).

## Acceptance criteria
- [ ] for `f(x) === f(x)` with an unknown `f` no answer is provable
- [ ] a caller has a theorem that does not depend on the call
- [ ] the same through a wrapper: with `g = (x) => ext(x)`, `g(1) === g(1)` has no provable answer
- [ ] `npx vitest run packages/front/test/unknown-code-default.test.ts packages/translate/test/unknown-code-default.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

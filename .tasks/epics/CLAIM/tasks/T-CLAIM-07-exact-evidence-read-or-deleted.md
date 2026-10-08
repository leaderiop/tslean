---
id: T-CLAIM-07
title: "Give QueryEvidence.exact a meaning in judgeSpec, or delete the dead field with a rationale"
phase: CLAIM
lane: evidence
status: in-progress
owner: claude-claim07-implementer
claimed_at: 2026-10-08T11:04:20Z
size: S
priority: critical-path
depends_on: [T-CLAIM-06, T-BLT-19]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-08, D-11]
findings: [C08.12]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05]
---

# T-CLAIM-07 — Give QueryEvidence.exact a meaning in judgeSpec, or delete the dead field with a rationale

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R4, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
`QueryEvidence.exact` is either read by `judgeSpec` (and re-judged by the claims-document invariants) with a test per branch, or it is deleted from the evidence view, its two producers and every test, with the rationale recorded in the handoff and in 013 section 7. No evidence field is declared, set and never read.

## Why
`exact: boolean` is declared at `claims.ts:70` and set to the constant `true` at `claims.ts:676` and `:930`; nothing reads it. A reader of the view believes an SMT model that is not exact is held back, and it is not. Not exploitable today because every REFUTED needs `replay.confirmed` (TS replay, Lean replay agreeing), but the field is a false promise inside the one judgement module (D-08 Decision 1).

## Findings addressed
- C08.12: closed in full by this task.

## Decision
- D-08: Decision 1 (one judgement module). The choice below is made in this task and recorded; it never weakens an existing rule. An inexact model must never yield a level stronger than BOUNDED or unknown, and REFUTED stays gated by a confirmed replay whatever `exact` says.
- D-11: no regenerated artifact changes (the corpus has no query with `exact: false`). If the corpus digest moves, stop and explain.

## Read first
- `packages/cli/src/claims.ts:60-110` (`QueryEvidence`, `judgeSpec`), `:676`, `:930` (the two producers), the T-PS-21 table mirrored at `claims.test.ts:54`.
- `.tasks/decisions/D-08-claim-levels.md` (spec ladder) and `packages/smt/src` (where a model is called exact or not: read it before choosing).
- `.tasks/reports/CLAIM-exit.md` section 8 (R4).

## Deliverables
- `packages/cli/src/claims.ts`: option A (if the smt rows can say it): the producers fill `exact` from the row, `judgeSpec` treats `exact: false` as `unknown` with reason `inexact model` (never BOUNDED, never REFUTED), and `claimInvariants` re-judges it. Option B: delete the field and both assignments if no smt row carries exactness, and record why.
- `packages/cli/test/claims.test.ts`: one test per branch of the chosen option (A: inexact + would-be BOUNDED, inexact + confirmed counterexample, exact unchanged; B: the view has no `exact`, stated behaviour for a document that still carries one).
- `spec/components/013-tsl-report.md` section 7: one sentence stating the choice (reserve a CCR only if normative wording changes).

## Instructions
1. Read how the smt rows describe exactness; if a field exists take option A, else option B, and say so.
2. Implement; `claims.ts` stays the only judge (`rg -n '"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"' packages/smt/src packages/drt/src` stays empty).
3. Run `pnpm vitest run packages/cli/test/claims.test.ts packages/cli/test/report.test.ts`, then `node scripts/check-report-claims.mjs` on the corpus.

## Tests replaced (deleted / moved)
- **New at the interface:** the `claims.test.ts` cases above.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [ ] `rg -n 'exact' packages/cli/src/claims.ts` shows the field read in a judgement (option A) or no declaration and no assignment (option B), never declared and unread.
- [ ] `node scripts/check-report-claims.mjs` exits 0 on the corpus and the corpus `claims.json` summary is unchanged.
- [ ] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [ ] Gate: the cheap gate (typecheck:packages, check-front-hygiene, check-plan, generators --check, claims/report/analyze vitest) suffices unless a CCR or script changes; when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- `exact: false` must never produce REFUTED or BOUNDED; do not touch the replay rule.
- Both producers and every hand-built test world that sets `exact` change together.

## Out of scope
- Bench entry ids: T-CLAIM-09. Spec properties in the corpus: T-CLAIM-10.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

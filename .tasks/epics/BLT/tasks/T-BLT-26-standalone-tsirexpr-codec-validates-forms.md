---
id: T-BLT-26
title: "The exported standalone TsirExpr codec runs validateForms (or is not exported), with a test"
phase: BLT
lane: process
status: in-progress
owner: wf3-impl-T-BLT-26
claimed_at: 2026-11-29T13:46:49Z
size: S
priority: normal
depends_on: [T-BLT-08, T-BLT-24, T-CHK-25, T-P3-13]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/expr-codec-forms.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.27]
fulfils: []
relates: [T-BLT-06, T-BLT-08]
---

# T-BLT-26 — The exported standalone TsirExpr codec runs validateForms (or is not exported), with a test

> **Filed 2026-10-06 under PROTOCOL §6.5** from the T-BLT-08 review.

## Goal
No exported decoder accepts a `libCall` whose `form` is missing or not accepted by its row.

## Why
`decodeTsirProgram` and `decodeTsirModule` run `validateForms`, but the exported standalone `TsirExpr` codec does not. It has no caller today; a future caller would silently accept a libCall with no or a wrong form (C03.27).

## Findings addressed
- C03.27: closed in full.

## Decision
- D-03 and T-BLT-06's `validateForms` rule (every `libCall` of a `tsir/0.3` document has its form checked). No new decision.

## Read first
- `packages/tsir/src/schema.ts` (`validateForms`, the exported codecs).

## Deliverables
- `packages/tsir/src/schema.ts`: the standalone expression decoder runs `validateForms` over the expression, or is made non-exported if `rg -n` shows no caller (state which in the handoff).
- `packages/tsir/test/expr-codec-forms.test.ts`: a `libCall` with `form` missing, a form of another row, and an out-of-bounds argument count are each rejected by the standalone decoder with the call's model in the message; a valid one decodes.

## Instructions
1. Red test. 2. Guard (or unexport). 3. Mutation: remove the guard, the three rejection cases fail.

## Tests replaced (deleted / moved)
- **New:** the file above. **Kept unchanged:** `form-migration.test.ts`, `schema.test.ts`.

## Acceptance criteria
- [ ] `pnpm vitest run packages/tsir/test/expr-codec-forms.test.ts packages/tsir/test/form-migration.test.ts packages/tsir/test/schema.test.ts` exit 0
- [ ] Mutation killed
- [ ] `pnpm typecheck:packages` exit 0; the five `gen-*.mjs --check` exit 0 (schema.ts changed)
- [ ] `pnpm check` exits 0 (diff touches `packages/tsir/src/schema.ts`)
- [ ] `node scripts/check-plan.mjs` exit 0

## Pitfalls
- No runtime import cycle between `schema.ts` and `builtins/*` (check with `node --experimental-strip-types -e "import('@ts-lean/tsir')"`).

## Out of scope
- Changing the schema version or the `form` field.


## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

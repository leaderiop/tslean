---
id: T-P6-129
title: "A present index read bound to a wider optional type emits well-typed Lean"
phase: P6
lane: translate
status: claimed
owner: wf143-impl-T-P6-129
claimed_at: 2026-12-24T16:14Z
size: S
priority: normal
depends_on: [T-P6-104]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/present-index-optional-binding.test.ts"
  - "packages/translate/test/fixtures/present-index-optional-binding/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-129 — A present index read bound to a wider optional type

> **Filed 2026-12-24 by the orchestrator**, from the review of T-P6-104 (handoff of wave wf139, "Found, outside this task").

## Goal
`const y: string | undefined = xs[0]; return y`, after `xs[0] === undefined` is excluded, emits Lean that compiles and agrees with Node.

## Why
- The reviewer of T-P6-104 found that the emitted Lean is ill-typed: `some y_some`, where `y_some` is already an `Option`. It is loud, never a wrong value.
- It fails the same way over a plain `readonly string[]`, so the narrowing of a union is not the cause.

## Instructions
1. Reproduce it first over `readonly string[]`. The cause is not known; the file in `touches` is the expected place. If the fix belongs elsewhere, amend `touches` on main before editing (PROTOCOL §5).
2. Check the neighbours: a binding without an annotation, one annotated with `null` as well, a tuple member, an element of a union, and a later narrowing of `y`.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/present-index-optional-binding.test.ts` → exit 0; every row runs in Node and as a `#guard` through the real Lean compiler
- [ ] Hand-applied mutants of the change, each killed
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Elements narrowed to a variant of a tagged union (T-P6-113).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

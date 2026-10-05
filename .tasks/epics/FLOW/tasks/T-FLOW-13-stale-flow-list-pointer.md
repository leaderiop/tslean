---
id: T-FLOW-13
title: "call-flows.ts stops pointing at the deleted exact.ts#structuralFlows"
phase: FLOW
lane: front
status: review
owner: impl-T-FLOW-13
claimed_at: 2026-10-05T20:52:38Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-FLOW-08, T-FLOW-11, T-CHK-04]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.1]
fulfils: []
relates: [T-FLOW-04]
---

# T-FLOW-13 — call-flows.ts stops pointing at the deleted exact.ts#structuralFlows

## Goal
`rg -n "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS)\b" packages --glob '!**/*.md'` has no match at all.

## Why
T-FLOW-04 deleted the four hand-kept lists and rewrote every comment that named them, except the header comment of `packages/front/src/lower/call-flows.ts` (line ~11, "R-Exact's structural flows (`exact.ts#structuralFlows`)"). That file belongs to T-FLOW-08 (lowerOpaqueCall) and T-CHK-04, both unclaimed, so T-FLOW-04 could not touch it without an unordered overlap (D-01 V8). T-FLOW-08 will probably rewrite the header; this task is the safety net.

## Findings addressed
- C01.1 (part): no comment names a position list that no longer exists.

## Decision
- D-02 Decision 5.

## Read first
- `packages/front/src/lower/call-flows.ts` header comment.

## Deliverables
- The comment points to `programFlows` (spec 005 section 6.1) and the opaque sites, or is gone with the code it described.

## Instructions
1. Run the `rg` above; fix every remaining match in a comment. If T-FLOW-08 already removed it, mark this task `dropped` with the reason.

## Tests replaced (deleted / moved)
- None.

## Acceptance criteria
- [x] the `rg` above -> no match
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- Comment-only: no behaviour change.

## Out of scope
- Everything else in `call-flows.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T20:53Z · impl-T-FLOW-13 · claimed → review
- Did: packages/front/src/lower/call-flows.ts header comment now names `programFlows` (spec 005 §6.1, consumed by R-Exact in exact.ts) instead of the deleted `exact.ts#structuralFlows`; comment-only. T-FLOW-08 had not rewritten it, so not dropped.
- Acceptance: `rg -n "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS)\b" packages --glob '!**/*.md'` exit 1 (no match); `node .tasks/tracker.mjs` exit 1 on the branch only because TRACKER.md is stale by design (§5, branch flips status), regenerated on main at merge; typecheck:packages exit 0; check-front-hygiene exit 0; check-plan exit 0; all five gen-*.mjs --check exit 0
- Tree: see commit; base f461a49b
- Baseline-only: no
- Probes: none (comment-only, no behaviour to mutate)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit on tsl/T-FLOW-13-stale-flow-list-pointer
- Deviations: none (full pnpm check not run: no gate-triggering path touched)
- Open: none
- Next: merge, then regenerate trackers on main

### 2026-10-05 · rev-T-FLOW-13 · review → done (approved)
- Verified: diff vs main is the call-flows.ts header comment plus this file; `git diff -w` of packages has no non-comment line; `programFlows` exists (packages/tsir/src/flows.ts:727), is read by exact.ts:804, spec 005 §6.1 "Flow positions" describes it. rg over packages exit 1. typecheck:packages, check-front-hygiene, check-plan, five gen-*.mjs --check all exit 0. tracker.mjs exits 1 on the branch (stale tracker by design), checked on main after regeneration.
- Mutation: none applicable; breaking the referenced name in the comment is caught by nothing, by design (comment-only).
- Gaps (not filed): .tasks/epics/FLOW/tasks/T-FLOW-21 line 44 (touches list) still names the deleted `wideningFlows`/`lambdaResults`; other hits are historical decision/plan/task text and the spec/README change history.

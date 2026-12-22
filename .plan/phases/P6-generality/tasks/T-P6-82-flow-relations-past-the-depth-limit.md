---
id: T-P6-82
title: "The three flow relations decide every nesting depth: no widened record or non-record value is extracted past a walk limit"
phase: P6
lane: front
status: in-progress
owner: wf131-impl-T-P6-82
claimed_at: 2026-12-22T22:40Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/fixtures/deep-flow-relations/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-82 — the flow relations past their depth limit

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by the orchestrator, from T-TRK-EXIT's re-walk on `main` `d0e3fd07f` (draft `.tasks/reports/FINAL.md` §6(b), candidate 1, on `tsl/T-TRK-EXIT-*`). It is a soundness gap, so it is not left for the next architecture review.

## Goal
`widerRecordFlow`, `missingOnWidening` and `nonRecordFlow` give the same verdict for a flow at any nesting depth. None answers "no problem" because its walk stopped.

## Why
Each returns `undefined` ("nothing found") past a limit, and the caller then extracts the value:
- `packages/front/src/lower/expr.ts` `widerRecordFlow`: `if (depth > 8) return undefined`. Measured by T-TRK-EXIT with a scratch project: a wider record value inside 8 nested arrays is refused, inside 9 it is extracted.
- `packages/front/src/ownership/exact.ts` `missingOnWidening` and `nonRecordFlow`: `if (depth > 16 || …) return undefined`. Measured: refused at 16 levels, extracted at 17.

The refusals protect against a model that differs from JavaScript (a dropped key, an absent field that is present, a non-record at a record type), so a miss is a soundness gap. The comment of `widerRecordFlow` ("a depth the TSIR types of a program do not reach") is false.

## Read first
- The three functions, their callers and comments; T-P6-67, T-P3-15 and T-FLOW-04 handoffs
- `packages/front/src/types/schema.ts` (the mapper's own depth bound, `TSL-E118`)

## Instructions
1. Reproduce the three misses first, each with its exact depth, and record them red.
2. Do not simply refuse at the limit: a recursive type reaches any limit, so that would refuse valid programs. The declarations of a program are finite, so the pairs `(from, to)` a walk can meet are finite too: replace the counter by a set of visited pairs (keyed by both type keys, in order: a function parameter swaps them). A pair met again adds nothing, because its first visit already explores it. If the claim finds a case where the pairs are not finite, keep a bound there and refuse past it with a located diagnostic.
3. Keep the reported `path` and message of every flow that is refused today.
4. Audit every other depth-limited walk of `packages/front/src` (`rg -n 'depth >|depth >=' packages/front/src`): for each, state in the handoff what it answers past its limit and why that answer is the safe one. A walk that gives an unsafe answer is fixed here when it lies in the two touched files; otherwise file a task.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/deep-flow-relations.test.ts` → exit 0: for each relation, the flow is refused at limit − 1, limit, limit + 1 and at a depth near the mapper's bound; a recursive record pair that is safe is still extracted, one that is unsafe is refused; both terminate
- [ ] No flow relation of the two files returns "nothing found" on a depth test; the audit table of instruction 4 is in the handoff
- [ ] Hand-applied mutants: the old limit restored in each relation, and the pair key made unordered, are each killed
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Termination and cost: these run at every flow site. Compare the time of `npx vitest run packages/front` before and after.
- A cache shared between calls must not hide a flow reported at another site: the visited set lives for one call.

## Out of scope
- T-TRK-48's lookup copies in the same files (it depends on this task).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

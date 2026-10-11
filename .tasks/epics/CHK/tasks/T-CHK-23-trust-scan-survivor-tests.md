---
id: T-CHK-23
title: "Pin the trust scan's unknown-node behaviour: an any below a panicked node is recorded; the outcome-holder refusal is reached or removed"
phase: CHK
lane: front
status: in-progress
owner: impl-T-CHK-23
claimed_at: 2026-10-11T05:48:12Z
size: S
priority: normal
depends_on: [T-CHK-20, T-CHK-12, T-PIPE-07, T-OUT-05, T-FLOW-11, T-CHK-16]
human_gate: null
touches:
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/fixtures/empty-tuple/**"
  - "packages/front/src/extract.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.23]
fulfils: []
relates: [T-CHK-20]
---

# T-CHK-23 — kill the two T-CHK-20 mutation survivors

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-20 handoff, "Gaps to file" (a) and (b) (`[claude-filer21]`). T-CHK-20 is `done`.

## Goal
Both mutants the T-CHK-20 reviewer found surviving are killed by a named test, or the code they mutate is deleted as provably unreachable.

## Why
- **(a)** M4: not walking the children of an unknown (panicked) node in `scanAnyTypedValues` (`packages/front/src/trust.ts`) survives: no test asserts an `any` below an unanswered node is still recorded. Dropping the walk would silently lose an `any` assumption.
- **(b)** M6: dropping the extracted-outcome holders loop in `refuseUnanswered` (`packages/front/src/extract.ts`) survives. T-CHK-20 found no reachable input (shapes and types never panic; a class or shape holding a panicking value is already refused by the lowering).

## Findings addressed
- **C09.23** (new): the two survivors.

## Decision
- D-09 (the checker adapter contains a panic and refuses the one declaration). No new decision.

## Read first
- T-CHK-20's handoff (Did, Reproduction, Mutations), `packages/front/src/trust.ts` `scanAnyTypedValues`/`anyAssumptions`, `packages/front/src/extract.ts` `refuseUnanswered`, `packages/front/test/empty-tuple.test.ts` and `fixtures/empty-tuple/{return,body,scan-only}`.

## Deliverables
- **(a)** A fixture and test in `empty-tuple.test.ts`: an `any`-typed value whose span lies inside a node whose type query panics (the empty-tuple literal, e.g. an `any` argument or property inside the expression that holds the `[]`), asserting the `any` is still recorded as an assumption (id and span) alongside the unknown, and that the declaration is refused with TSL-E241. The mutation "do not walk children of an unknown node" must fail it.
- **(b)** Try to reach the extracted-outcome holder branch of `refuseUnanswered` with a real-TS fixture (a top-level outcome-holding declaration whose span contains an unknown but whose lowering does not refuse). If reached: a test killing the "drop the loop" mutant. If provably unreachable (argument recorded in a comment at the call site and in the handoff: which holder kinds exist, why each is refused earlier), delete the branch in `extract.ts` and leave the other holder loops and their tests untouched.

## Interface
Tests and fixtures; `extract.ts` changes only if (b) removes the dead branch.

## Instructions
1. Reproduce both survivors on a scratch copy (record that the T-CHK-20 tests pass under them).
2. Write the tests, or delete the branch; re-run both mutants: each must fail a named test (for deletion, the mutant no longer exists: say so).
3. Run the front tests that touch trust (`empty-tuple`, `effects-trust`) and the cheap gate.

## Tests replaced (deleted / moved)
- **New at the interface:** the (a) test and fixture; the (b) test if reachable. **Deleted:** none. **Kept unchanged:** the T-CHK-20 tests.

## Acceptance criteria
- [ ] (a) mutation killed by a named test — `pnpm vitest run packages/front/test/empty-tuple.test.ts` passes; handoff table.
- [ ] (b) killed, or the branch deleted with the unreachability argument — same command plus `pnpm vitest run packages/front/test/effects-trust.test.ts`.
- [ ] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` exit 0.

## Pitfalls
- The lower-panic scan lists (BARE/UNREACHED) must stay consistent if a read moves.
- Do not weaken the T-CHK-20 behaviour (the whole program survives; the one declaration is refused).

## Out of scope
- T-TRK-16 (census cache write under `../qadi`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

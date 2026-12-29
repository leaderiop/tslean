---
id: T-P6-313
title: "The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write"
phase: P6
lane: drt
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T05:06Z
size: L
priority: critical-path
depends_on: [T-P6-277]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/compare.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "spec/components/009-drt-encoding.md"
  - "fixtures/README.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-313 — The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The generator creates each of the seven situations, and the gate finds the S families when their fix is undone.

## Why
27,604 cases, 0 differences, and S3, S6, S8 and S10 to S13 are all in situations the generator never makes. P9 accepts many more writes, so aliases must be generated before it starts.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 8, 4.11, 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/drt/src/arbitrary.ts`
- `packages/drt/src/compare.ts`

## Instructions
1. Generate: two arguments (or a field and an argument) that are one object; own keys in another order than the type; fractions, -0, subnormals and values near 2^53; an own key that holds `undefined` against an absent one, where the type allows both; calls of class members; callbacks that write an object they can reach, return a value for `void`, or read further arguments.
2. Split this into one commit per situation, each with a mutant or an undone fix that only the new cases find.
3. Count the cases outside the model per situation in the report, so that a new blind spot is seen.
4. Moved to T-P6-501: the nightly does run, only its report never came back, and KPI-GATES gives no limit for its age.
5. The reverse defect (measured by T-P6-277): an open record, the one a union of records with no tag maps to, is drawn field by field, so `{ readonly a: string } | { readonly b: string }` gets a value of no member (`{}`, 5 of 400 samples), which no typed caller passes. `"a" in x ? x.a : x.b` counts it as outside the model today; no false divergence was found. Draw one member, then its keys; the TSIR does not say which keys a member has, so read T-P6-298 first.

## Acceptance criteria
- [ ] for each situation, a seeded defect is found with the new generator and not with the old one
- [ ] the corpus gate still ends within its time budget
- [ ] `npx vitest run packages/drt/test/blind-spots.test.ts` → exit 0, red before the change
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

### 2026-12-27T22:54Z · obj-O1 · prepared, not claimed (the files are held by T-P6-412 and T-P6-382)
- **Aliases, tried in `../tsl-O1-drt-aliases` (branch `tsl/O1-drt-aliases`, not for review)**. The request of a case is a tree and stays one: what is shared is a matter of the Node call alone. After the arguments are read back from the request, every two equal objects at positions of one type become ONE object, in every second case. The ties (T-P4-07) already make such positions equal, so no new draw is needed, no case changes its request, and the seeds stay. The arguments of a parameter the declaration writes stay trees (R-UniqueParam).
- **The defect**: Node runs `a === b` on objects (refused today, TSL-E303), the model answers `false`. 200 cases each, seed 7: without sharing 0 divergences in `a === b`, `p.left === p.right`, `p.left === b || p.right === b` and `xs.indexOf(x) !== i`; with it 39, 48, 55 and 35. `a.n + b.n` and `[a, b, a]` stay at 0.
- **Still to do for this situation**: the replay and the shrinker must share too, or they run a tree and call it `flaky` (seen; the number of the case says it now, which a replay and the shrinker keep); the report counts the shared cases; EL-COMP-009 §8.7 *Trees* and ADR-EL-014 say today that no shared reference is drawn.

### 2026-12-28T11:35Z · obj-O1-rev-401 · todo → claimed (touches narrowed)
- By the coordinator's word; reviewer obj-O1-rev-430. The sketch of obj-O1 (143ccb928, `tsl/O1-drt-aliases`) is mine now.
- **Order**: `packages/drt/src/arbitrary.ts` is held by T-P6-484 and T-P6-448, `run.ts` by T-P6-484 (PROTOCOL §3 rule 4). They are not in my `touches`; situations 1 to 3 and 5 start when those two are on main, by a plan amendment. Instruction 4 needs neither and is the first slice.
- **Instruction 4, measured with `gh run view` before any change: the nightly does run.** Each of the last 16 nights has a run, all red. In the six I opened (2026-12-17, 20, 24, 26, 27, 28) the job `drt` is green; the last one: 1,000,157 cases, 0 divergences, 0 flaky, seed 20261228. Its report is an artifact of the run and nobody brings it into the repository, so `.reports/tsl/drt/nightly.json` is still the one of 2026-11-29.
- What makes those nights red are the other three jobs. `mutation-liveness`: the runner is stopped on purpose (D-21). `ts-canary`: skipped, it asks for `typescript@typescript@7.1.2 '7.1.2'`; `scripts/ts-canary.sh` builds a wrong name (last night). `lean-canary`: `TsLean.String` does not build on v4.38.0-rc2 (last night).
- KPI-GATES gives no age limit for the report; instruction 4 assumes one.

### 2026-12-28T11:39Z · obj-O1-rev-401 · plan amendment
- Instruction 4 is a task of its own, T-P6-501, by the coordinator's word, and its files leave the `touches`. What is left waits for T-P6-484 and T-P6-448.

### 2026-12-29T05:06Z · obj-O6 · claimed → claimed (handed over by the coordinator's word)
- obj-O1-rev-401 has other work; T-P6-484, T-P6-448 and T-P6-501, which this waited for, are done. `touches` get back the files of the generator and of the run.
- Branch `tsl/T-P6-313` on 36fae70a7, the top of gate B's stack (T-P6-496, T-P6-565). T-P6-598 changes other lines of `run.ts` and `compare.ts`; its author knows.
- Order: aliases, key orders, fractions and -0, an own key that holds `undefined`, class members, callbacks that write. One commit each.

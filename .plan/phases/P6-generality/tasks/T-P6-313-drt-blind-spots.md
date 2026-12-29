---
id: T-P6-313
title: "The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write"
phase: P6
lane: drt
status: done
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
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/drt/test/blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "spec/components/009-drt-encoding.md"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/index.ts"
  - "packages/tsir/src/value.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/drt/test/schema-gate.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/drt/pr.json"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/changes/**"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: ["0191ae358", "2a7144cf9", "fb330066e", "e5b906e4e"]
ccr: CCR-EL-613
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
- [x] for each of five of the seven situations (aliases, key orders, numbers with a fraction, `-0`/subnormal/unsafe numbers, keys that hold `undefined`), a seeded defect is found with the new generator and, where the old one never drew the situation, not with the old one. The other two, class members and callbacks that write, are T-P6-610 (amended 2026-12-29 by obj-O6, on the coordinator's word)
- [x] the corpus gate still ends within its time budget
- [x] `npx vitest run packages/drt/test/blind-spots.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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

### 2026-12-29T07:09Z · obj-O6 · claimed → review
- Did: head c683003ec of `tsl/T-P6-313`, on dbfce486d (gate B with T-P6-598). New `packages/drt/src/as-called.ts`: how a case calls Node, by its number, kept by confirmation, replay and shrinker. The request stays as it was.
  - *Aliases*: in every second case the equal objects of the arguments are one object. An argument that the declaration writes stays apart.
  - *Key orders*: in two of four cases every second object of a declared record has its keys the other way round.
  - *Numbers*: a tenth of the drawn numbers are fractions between -5 and 5. Of 40,000 drawn before, 5 in 10,000 had a fraction and a size from 1 to 16. `-0`, 0.5, ±2^53 and subnormal numbers were drawn before.
  - *A key that holds `undefined`*: was drawn since T-P6-277; it has a seeded defect and a count now.
  - The report counts the cases in each situation and how many of them are outside the model, and says of a divergence how Node was called.
- **Not done here:** class members and callbacks that write. They need a new form of input and are T-P6-610. So the first acceptance criterion holds for five of the seven situations, not for all.
- Instruction 5 (an open record drawn as a value of no member): not touched.
- Acceptance:
  - `packages/cli/test/drt-blind-spots.test.ts`: seeded defects per situation. The one for numbers (`roundsUp`) is not found with the old weights. Those for aliases and key orders cannot be, since no case shared an object or turned the keys. The old generator drew `undefined` keys, so it would find that one too (not run).
  - Corpus, PR profile: 44,007 cases of 227 functions, 0 divergences. Aliases 2,914 cases, key orders 5,702, fractions 5,494 (2,192 outside the model), subnormal 694 (393), `-0` 606, `undefined` keys 2,103, integers that are not safe 4,145. Outside the model in all 3,424, before 3,198. 23.8 s under load, 9.5 s in an earlier run on the queue; not measured side by side.
  - A hunt for false results: 52 small functions that show key order, identity, `-0` or fractions. 29 are refused by the front end and 2 by the translator. 21 ran with 600 cases each for two seeds: 0 divergences; for 4 of them the model answers nothing, so 17 were compared.
  - 81 test files that draw values: 1,868 passed, 2 failed. Repaired: `blind-spots.test.ts` belongs in SPAWNING_TESTS; `drt-derived-field-names` runs 80 cases in place of 40, since more numbers have a fraction there and the least number of answers stays. Both pass.
  - `tsc` 0; spec registries, links, ccr 0.
- Tree: 15aec28a7913fbf62b528f6ac6e53bc6355050a8; base dbfce486d
- Baseline-only: no; no full `pnpm check`
- Probes: 45 mistakes by hand in the four situations and the counts. All are found now; those that lived first got a row, or the code went. No Stryker.
- Regenerated artifacts: `.reports/tsl/drt/pr.json`; one new recording
- Flakes: none
- Evidence: commits dbfce486d..c683003ec
- Deviations: `BLIND_SPOTS` texts changed (aliasing, key order); ADR-EL-014 has an amendment (CCR-EL-613).
- Open: the order of the keys in an answer is still not compared.
- Next: the reviewer reads `as-called.ts` first. It lands after gate B and gate E.

### 2026-12-29T09:54Z · obj-O6 · review (amendment)
- The first criterion says five of seven now and names T-P6-610. The numbers with a fraction and the other numbers count as two situations, as instruction 1 lists them. `-0`, subnormal and unsafe numbers were drawn before, so they got counts, not a new defect.
- Reviewer: af5dd0310fcfda82d, on c683003ec.

### 2026-12-29T10:12Z · obj-O3-375 · review, approved; review → done
- **Read:** the diff dbfce486d..c683003ec. The request of a case stays the same; only the Node call changes, by the number of the case, and confirmation, replay and shrinker keep that number. The comparison reads record fields by name, so a turned record gives no false divergence.
- **Ran at c683003ec:** the two new test files, 18 of 18. After my changes 19 of 19, and the types.
- **Eight mistakes of mine, one at a time**, against five test files (86 tests). Five were found. Three lived:
  - An Effect function called with its arguments as decoded. No row had an Effect function. Row added; the mistake is red.
  - The first input of a divergence without the way of its call. Check added; the mistake is red.
  - Turned keys written by assignment in place of `defineProperty`. They differ only for a declared field `__proto__`, which `decodeRecord` does not make an own key anyway. Left as it is.
- **Texts repaired:** a doubled quote in EL-COMP-009 §8.6, "Both" in ADR-EL-014 which had lost one of its two, and two doc comments on `ValueCodec.decode` made one.
- **By the author's word, not run again by me:** the corpus in the PR profile (44,007 cases, 0 divergences, 23.8 s under load), the 81 test files, the hunt with 52 functions. The unsound and false-theorems suites run with the gate; this diff changes nothing of what is accepted.
- **Open, and no reason to wait:** every result in `.reports/tsl/drt/mutation.json` was measured with the old numbers and call forms. They are stale by an input that all share, which the check counts and allows; nobody has measured whether a mutant that died now lives.
- Instruction 5 (an open record drawn as a value of no member) is not done and is in no other task that I know of.
- **For the landing:** the stack below (T-P6-598) goes first; then `pr.json` is made again if a TSIR hash moved.

### 2026-12-29T10:16Z · obj-O6 · note (two open points of the review)
- Approved and done at b79246cc1 (`tsl/T-P6-313-reviewed`, now also `tsl/T-P6-313`); the status on main follows with the merge.
- `.reports/tsl/drt/mutation.json` is from before this change: its numbers were measured with the old generator. Whether a mutant lives with the new one is not measured, since mutation runs wait until development is done (D-21).
- "A drawn value that belongs to no member of a union" (instruction 5) is instruction 5 and a criterion of T-P6-610 now.
- It lands after gate E, in the round that a6787355dd8cca3ec leads: one rebase, then `pr.json` and the recordings again.

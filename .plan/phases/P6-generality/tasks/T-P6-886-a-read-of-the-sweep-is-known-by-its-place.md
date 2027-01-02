---
id: T-P6-886
title: "A read of the panic sweep is known by its place in the script, and a question that two tests ask is run once"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T09:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-886 — A read of the panic sweep is known by its place

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `lower-panic-fixtures` for T-P6-851.

## Goal

The panic sweeps cost less for the same questions and the same judgement.

## Why

- Each of several hundred thousand reads asks which line of our code it comes from. The answer is kept by the text of the stack, and V8 writes that text anew each time. In a trial the key by script and place took the sweep from 257.4 to 236.5 G instructions, 8 %, with the same key for each read.
- 27 questions are asked by the sweep and by a test of their own, `panic-match` (25) and `overloaded-functions` (2): 9 s of about 1,300.

## Acceptance criteria

- [x] Each read has the same answer (query, asking line, its caller) as from the text of its own stack, over the whole of the four sweep files. (Until the review this said "the same key"; that does not hold, 339 of 8.4 million keys differ, where one function is called under several names.)
- [x] Only the two callers in the sweep use the place
- [x] The 27 questions are run once, and each test keeps its own judgement, alone and in both orders
- [x] Instructions before and after

## Progress log

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T14:36Z · obj-O1 · in-progress → review, head 9744e0062
- **Did:** the two callers in the sweep know a read by script, position and function name of its frames (`ofPlaces` in `whole-stack.ts`), not by the text that V8 writes anew each time. A question that the sweep and a test of its own both ask of `panic-match` or `overloaded-functions` is run once in the file (`faultyRun`), and each test judges the run by itself.
- **The first criterion does not hold as it is written, and this is what holds instead:** the new key is not the same as the old one for 339 of 8.4 million reads, where one function is called under several names. What counts is the answer. Over the whole sweep files, `panic-survivors` and `recurring-panic-reads`, each of the 16,420 distinct stack texts was mapped by itself and compared with the answer by place: 16,420 the same, none different (767 of 767 tests green in that run).
- **Runs at 9744e0062:** the nine quick checks exit 0; `recurring-panic-reads` and the four sweep files whole, 721 of 721. The tests that share a run: 31 of 31 in the written order and in four shuffled ones.
- **Instructions, the two dearest sweep files:** 3,306 G before, 3,111 G after, 5.9 % less.
- **Tree:** 1c76810a6c0cb98d81eecab7b07172e2b3657c6e, one commit on main 1983bcf4d. Main has since then got T-P6-862's test and its script, the record of the night and plan files.
- **Not shown:** no run under Node 22.22.0; the files are tests of the sweep and ask nothing of Node.

### 2027-01-02T15:06Z · obj-O1 · review, second round, head 0cbf3a4cc
- **Did:** the review found that no row held `faultyRun`'s key and its `recurs`. One row more: at one read number of both projects, once and again and again, each shared run is equal to a run of its own. Red for each of the three altered forms that lived (no `recurs` in the key, `run` with `false`, no name in the key) and for runs that are not kept. The first criterion says what holds.

### 2027-01-02T15:19Z · a91488634540f9860/obj-O3 (reviewer) · review → done (0cbf3a4cc)
- **Read:** the whole change at 9744e0062 and the one row that 0cbf3a4cc adds. Only the two callers in the sweep use the place.
- **The first criterion, by a check of my own at 9744e0062:** in `recurring-panic-reads`, `lower-panic`, and the other files of the sweep, each read was answered by its place and by its own stack text. 27.3 million reads, none different.
- **Mutants by hand at 9744e0062:** no position, one frame too many or too few, a frame of our own that stays, and two reads that share a run are killed. No script name and no function name live and change no answer here. Three in `faultyRun` lived: a key without `recurs`, a run that loses it, a key without the project. The new row kills these three, and runs that are not kept.
- **Ran at 9744e0062:** the six files, 768 of 768. **At 0cbf3a4cc:** `lower-panic-fixtures` whole in a shuffled order (seed 41), 374 of 374.
- **Not checked:** the instructions before and after are the author's. **Not run:** the gate, whole suites, `pnpm check` (the sentinel, §9.2).

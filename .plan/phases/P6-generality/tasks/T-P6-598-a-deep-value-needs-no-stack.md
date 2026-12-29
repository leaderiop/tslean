---
id: T-P6-598
title: "A value that is some hundred levels deep is compared like any other: no walk over a value uses the stack, and no run waits for a lost answer or ends in a stack overflow"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-29T03:22Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/reported-value.ts"
  - "packages/tsir/test/reported-value.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/test/deep-values.test.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/test/deep-values.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/changes/CCR-EL-598.md"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
  - "packages/drt/test/run.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-598 — A deep value needs no stack

> **Filed 2026-12-29T03:22Z under PROTOCOL §16** by obj-O2, on the coordinator's order, from the red row of the GitHub run 52420605887.

## Goal
The comparison with Node takes a value whatever its depth, on Node 22 as on Node 26. Where a side has a limit of its own, the case is counted as outside the comparison, never as a difference, a defect of ours or a wait for an answer that is lost.

## Why
`build(n)` returns n records, each in a list of the one before; `chain(n)` a union of `end` and `link`. Both translations are right. Measured on main at ac3ff9600 with `runDrt` and the real oracle, 4 cases:

| levels | Node 26.13.0 | Node 22.23.1 |
| --- | --- | --- |
| `build` 500 | agrees | |
| `build` 700 | the whole run throws `RangeError` (`cmp`) | red: "oracle protocol violation (malformed tsl-value/0 payload: Maximum call stack size exceeded)" |
| `build` 1,200 | red, the same text | no answer for 60 s and more for each call |
| `build` 3,000 | no answer for 60 s and more for each call | no answer for 60 s and more for each call |
| `build` 10,000 | red | red |
| `chain` 700 | the whole run throws | the whole run throws |
| `chain` 1,700 | red | no answer for 60 s and more for each call |

- **The wait:** the worker posts the value, and Node cannot unpack it in the other thread: from about 2,000 levels of `build` on Node 26, 1,200 on Node 22 (10,000 cannot be posted at all). It gives the event `messageerror`, for which `tsrunner.ts` does not listen. The call waits for its whole patience and is then `starved`, which blames the machine.
- **Our walks recurse:** `fromJson`, `toJson`, `resolveShared`, `valueText`, the encoder, the checker and the decoder of the codec (`value.ts`), the numbering of the parts (`reported-value.ts`), `cmp` (`compare.ts`).
- **`JSON.stringify` of Node 22 bears a chain of 1,387 records**, that of Node 26 more than 200,000. We call it on whole values for the request, for "was this argument changed" and for a message. The red row of `reported-value.test.ts` is this call in the test itself.
- **Read, not seen:** a result that only the encoder cannot take is `unencodable`, which `classify` calls a divergence. Today the answer of Lean fails first.

## Instructions
1. The lost answer first: `messageerror` on both sides of the worker ends the call at once.
2. Walks with `walked`/`deeper` (`packages/tsir/src/graph.ts`), or a list of what is left; a writer of the JSON text of a value that does not recurse. Measure what it costs for the small values of an ordinary run.
3. What the engine itself cannot pass on (the structured clone between the threads) is `node-stack`, outside the comparison.
4. The row of 2,000 records keeps its number.

## Acceptance criteria
- [x] `build` and `chain` at 700, 3,000 and 10,000 with the real oracle: each case agrees, or is counted as outside with the name of the limit; red before; on Node 26 and on Node 22
- [x] `packages/tsir/test/reported-value.test.ts` is green on Node 22
- [x] Each walk has a row at a depth that overflows today, and is red with the recursion back
- [x] The time of `drt --profile pr` over the corpus grows by less than 5 %, and its report is the same bytes
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The depth to which `fast-check` draws a value (T-P6-484), and that of a source (TSL-E006).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T04:55Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-598-deep-values`, head 921f0dd1e. `messageerror` on both sides of the worker ends the call at once (`tsrunner.ts`). The codec, `fromJson`, `toJson`, `resolveShared`, `valueText`, the numbering and `cmp` are `Walk`s; `textOf` and `jsonText` write a text without a stack. What Node cannot pass on is `node-stack`; what Lean writes as a bare `null` at its own limit of 10,000 levels is the new outside reason `lean-depth`. EL-COMP-009 §7.4 and §8.1, EL-BEH-006, CCR-EL-598.
- Acceptance: `build` and `chain` at 700, 900, 1,100, 1,500, 1,900, 3,000 and 10,000 with the real oracle, 4 cases each, on Node 26.13.0 and 22.23.1: each agrees or is outside with its reason; 0 divergences, 0 harness, each under 0.7 s. `reported-value.test.ts` is green on 22.23.1.
- Cost: `drt --profile pr --jobs 1` over the corpus, 4 alternating pairs: 39.6 s of processor time on main, 41.1 s here (+3.7 %); the same bytes in `pr.json` and `divergences.json`. Measured before the last two commits, which change the listener of a lost answer, a comment and tests.
- Tests at low weight. Node 26: 28 drt files 659 of 660 (the red row expected the codec to fail on a deep sample; corrected, its file 50 of 50), 9 more drt files 157, 13 tsir files 283, 11 of translate and cli 234, 8 guards 182. Node 22.23.1: 7 of 8 files green; `tsrunner.test.ts` has 20 red rows, the same 20 by name on main (d344b8551).
- Probes: the recursion put back at each `deeper`: all that recurse are red; ten that a value enters once stay green. 14 mistakes by hand, all red; "no listener for a lost answer" is red by the time limit of the run.
- Tree: bb8fc9cca48240e42e220670ffb275a5e149882a; base 5f5fc15b0.
- Not run: the pinned Node 22.22.0, whole suites, `pnpm check` (sentinel). `spec-changes --check` misses only the row that the landing makes.
- Open: (1) on Node 22.23.1 a fault that a timer raises is listed twice, on main too: the 20 rows above; no task filed. (2) `erasedIn`, `recordParts` and `bigintPaths` look 64 levels deep, as before: an instance or an undeclared field below that is not seen. (3) A request deeper than Lean's 10,000 levels is outside, not compared.
- Next: a review by another agent.

### 2026-12-29T05:20Z · obj-O2 · review → review (after the first look of a16a6959638695214)
- Did: head d6830c3d5. (1) The first version counted every case with a value too deep for Lean as `lean-depth`, also when the levels Lean did write differed: a real difference was hidden. Now Lean's answer keeps what it wrote, with the mark `unwritten` at the cut (a kind of its own in `TslValue`, equal to nothing), and is compared like any other: value, channel, post-state and Node's own observations. Only what would be an agreement becomes `lean-depth`. The same for each Effect channel. (2) Whether an outcome that cannot be inspected is the engine's stack is decided in the worker, by the thrown object; the host no longer matches the text. That check cannot throw for a hostile Proxy. EL-COMP-009 §7.4 and §8.1, EL-BEH-006 and CCR-EL-598 say it.
- Correction of the entry above: with the real oracle, `build` and `chain` of 10,000 are `node-stack` now, and no longer `lean-depth`: Node cannot pass them on, and that comes first.
- Acceptance: `build` 1,100, 3,000, 10,000 and `chain` 10,000 with the real oracle on Node 26.13.0 and 22.23.1: 0 divergences, 0 harness, each under 0.7 s. The rest of the table was not repeated.
- Tests on Node 26: 20 drt files 554, 7 tsir files 231, 13 of translate, cli and the guards 267, all green. Both `deep-values` files on Node 22.23.1: 56 of 56.
- Probes: 11 mistakes in the new rules, all red.
- From the review: the new `value.ts` equals the old one on 120,000 generated pairs of value and type in result, message and path, apart from the text for a bare null, number or array, which is split on purpose.
- Not run: the cost over the corpus was not measured again after this change.
- The 20 red rows on Node 22.23.1 are T-P6-604: the build of Fedora, not the version.

### 2026-12-29T05:17Z · obj-O1-rev-262 · review → done
- **Approved** on `tsl/T-P6-598-reviewed`: d6830c3d5 rebased onto main; the range-diff shows the five commits unchanged. All changes of source and spec read.
- **First look, 921f0dd1e: not approved.** Lean's answer had `v: 0` at the top and was cut at level 10,000, Node returned `v: 1`, and the case was outside. d6830c3d5 compares what Lean wrote; only an agreement becomes `lean-depth`. The mark `unwritten` equals nothing and is made only where Lean's limit is.
- **The rule for an optional field** that Node lacks, where Lean's value is cut, is right: it leads to outside, never to an agreement.
- **The codec**: old and new `value.ts` on 120,000 generated pairs of value and type, on 921f0dd1e: no difference but the text for a bare null, number or array. d6830c3d5 changes the reading of a bare `null` after that; this was read, not generated again.
- **Mistakes of mine, all red**: four on 921f0dd1e (the level test as `>=`, `held` left out, the stack's reason ignored, an ancestor not taken out again); three after the rebase (a cut answer always outside; a cut answer as an agreement; the cut forgotten in an Effect's failure).
- **Run after the rebase, Node 26.13.0**: the two `deep-values` files 33 and 23, `run.test.ts` 50, `value.codec.test.ts` 120, the types.
- **Not run by me**: Node 22, `tsrunner.test.ts`, the corpus. The figures of the first and the second acceptance point are the author's. The cost (+3.7 %) and the same bytes of the report were measured before the last three commits and not again; the daily complete run has to show both.

---
id: T-P6-598
title: "A value that is some hundred levels deep is compared like any other: no walk over a value uses the stack, and no run waits for a lost answer or ends in a stack overflow"
phase: P6
lane: process
status: claimed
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
- [ ] `build` and `chain` at 700, 3,000 and 10,000 with the real oracle: each case agrees, or is counted as outside with the name of the limit; red before; on Node 26 and on Node 22
- [ ] `packages/tsir/test/reported-value.test.ts` is green on Node 22
- [ ] Each walk has a row at a depth that overflows today, and is red with the recursion back
- [ ] The time of `drt --profile pr` over the corpus grows by less than 5 %, and its report is the same bytes
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The depth to which `fast-check` draws a value (T-P6-484), and that of a source (TSL-E006).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

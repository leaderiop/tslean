---
id: T-P6-831
title: "The comparison with Node runs out of 8 GB of memory on 19 calls that qadi's own tests make of `childrenOf`, and then says nothing of any function"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T14:42Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "tests/census-against-node.test.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/report.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/pipeline/own-calls.ts"
  - "packages/cli/test/**"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/**"
  - "spec/behaviors/**"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "scripts/lib/census-against-node.mjs"
  - "scripts/tsl-census-against-node.mjs"
  - "spec/components/009-drt-encoding.md"
  - "docs/cli.md"
  - "spec/changes/CCR-EL-844.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-844
---

# T-P6-831 — drt runs out of memory on calls of a project's own tests

> **Filed 2027-01-01** by obj-O7, on the order of the coordinator. obj-O7 takes it after T-P6-827 and before T-P6-828.

## What was seen
`compareProjectWithNode` on qadi's core (pinned e0365e0d, ts-lean 90a980378) ends with "JavaScript heap out of memory": with 2 GB and 1000 cases, with 10 GB and 200 cases. One function at a time, the others pass and `childrenOf` of `Policy.ts` ends at 8 GB. Without the 19 calls that qadi's tests make of it, its 200 drawn inputs are compared and are equal. So the 19 calls are the trigger. They are the inputs that real users give.

## Not known yet
Where the memory goes: in drt's encoding of the argument (a value that holds itself, or a shared part that is written out again and again), in Node, or in Lean.

## Instructions
1. First only the cause, with a number for each of the three places.
2. If our encoding writes shared parts again and again, it is the kind of fault that T-P6-450 repaired for large tuples: ask a4acaf9379d5cf3d7 before building.
3. Whatever the cause: drt ends with a clear "not compared" for such a call, and never by running out of memory.
4. The number of calls left out stands in the report, by function.
5. Afterwards compare `childrenOf` with its 19 calls, and the whole core of qadi in one run.

## Handoff

- **2027-01-01T14:42Z — obj-O7, the cause (instruction 1).** It is drt's encoding, and no shared part is written twice.
  - **Encoding.** One of the 19 calls (the 14th) gives a `Not` whose child is itself. `encodeAtPath` in `packages/tsir/src/value.ts` walks a value of a declared type and never asks whether it is inside the same object already, so it does not end: 1.2 GB were full after 70 s and 3 GB after 109 s, in `makeCase` alone. The two encoders for untyped values have had that check all along ("a cyclic value has no tsl-value/0 encoding").
  - **Two more calls are large and end:** an `AnyOf` with 250,003 and one with 500,002 objects, 1.25 million parts each. Each takes 2.7 s, 350 MB and a request of 24 MB. The other sixteen have at most 13 parts.
  - **Node and Lean** were never asked: the cases are made before the first request. What the two large calls need there is measured with the repair.
  - It is not the fault of T-P6-450. But a value of 40 levels that each hold the level below twice is written out 2^40 times, so the repair needs a limit for that as well.
  - A call that has no encoding is dropped without a word today (`givenCases` in `packages/drt/src/run.ts`), so instruction 4 is a fault of its own.
- **The repair (obj-O7, branch `tsl/T-P6-831`).**
  - The encoder of a typed value refuses an object inside itself, as the two others do, and every encoder refuses a value of more than 4,000,000 parts (`PART_LIMIT`). Such an argument is no case; such a result of Node is `outside` as `node-size`, and never a difference.
  - Every call that is left out is counted for its function with its reason (`own.left`), also one that could not be copied out of the test, which the recorder dropped without a word.
  - **The whole core of qadi runs in one go** (200 cases per function, seed 0x5eed4050, on T-P6-825 and T-P6-827): 2 minutes, at Node's own limit of 4 GB. Of 147 values 144 are equal, none differs and 3 cannot be run (two regular expressions and a list of functions). 24,557 cases, 23,014 equal, the others outside.
  - `childrenOf`: 214 cases, all equal; 14 are own calls, with both that have 1.25 million parts. Of the calls that could be copied, 1 holds itself, 2 are not of its type, and the others are equal to another case. 71 more could not be copied.
  - What this shows of qadi's tests: 23,784 calls in all are too deep to be copied and 23,004 hold a function or a symbol, most of them calls of `not`, `permitWhen` and `rules` that build chains. They are counted now and not compared.

---
id: T-P6-831
title: "The comparison with Node runs out of 8 GB of memory on 19 calls that qadi's own tests make of `childrenOf`, and then says nothing of any function"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/**"
  - "packages/drt/test/**"
  - "packages/cli/src/pipeline/against-node.ts"
  - "packages/cli/src/pipeline/own-calls.ts"
  - "packages/cli/test/**"
  - "packages/tsir/src/codec.ts"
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

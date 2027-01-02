---
id: T-P6-883
title: "The judgement about the state of modules asks the checker node by node: a fifth of an extraction of fixtures/apps and a third of one of qadi core"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-847, T-P6-882]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/module-init.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-883 — The judgement about module state asks for many nodes at once

> **Filed 2027-01-02 under PROTOCOL §16** by obj-O7, on the order of the coordinator: a slice of O7.

## Goal
`moduleInitJudgement` gives the same answers with a small part of its requests.

## Why
Measured at fc78d3357 (T-P6-847) in processor seconds, two runs each, on a loaded machine. The checker is a process of its own, so both are counted.

| | the judgement, Node and checker | the whole extraction | part |
|---|---|---|---|
| fixtures/apps | 1.0 + 1.0 | 7.7 + 3.6 | 18 % |
| qadi core (two calls of it) | 8.8 + 3.3 | 28.1 + 9.0 | 33 % |

In a profile of qadi core 57 % of the time of the judgement in Node goes through `requestSync`, one request for each node: `reference`, `canonicalSymbol` and `pastEmptyTuple` ask most. Keeping answers alone saved about 8 % in an earlier trial, so the gain is in asking for many nodes at once and not in asking less often.

## Scope
- Ask for the symbols and the types of all nodes that a walk will need in one request, as 692f251ab does for the values of type `any`. Ask nothing twice.
- The second call on qadi core: say what makes it necessary, and give it what the first has read.
- No answer changes: every recording and every golden stays equal. An answer of the checker that is shorter than the question is noticed, as in cb3611363.
- T-P6-882 takes away the questions whether a type that is no reference is a tuple or an array, which are a part of these. So measure again after it, and take the numbers above as the state before it.
- T-P6-862 works on the same file. Its author and the one who takes this task agree who goes first.

## Acceptance
- [ ] Both measurements again, by the same script (the clocks of the two processes, read before and after the call): the part is given for both, and it is under 10 % or the task says what is left and why.
- [ ] A row counts the requests of the judgement for a program and for one four times as long.
- [ ] `node scripts/record-tsir.mjs --all` and `gen-tsir-goldens.mjs` change no file; `outcomes` is green.

---
id: T-P6-883
title: "The judgement about the state of modules asks the checker node by node: a fifth of an extraction of fixtures/apps and a third of one of qadi core"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2027-01-02T08:44Z
size: M
priority: normal
depends_on: [T-P6-847]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/kept-answers.test.ts"
  - "packages/front/test/support/kept-answers.ts"
  - "packages/front/test/support/object-literal-places.ts"
  - "packages/front/test/missing-answers.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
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

In a profile of qadi core 57 % of the time of the judgement in Node goes through `requestSync`, one request for each node: `reference`, `canonicalSymbol` and `pastEmptyTuple` ask most. (A sentence stood here that an earlier trial of keeping answers saved 8 %, and that the gain is therefore not in asking less often. It is struck, by its author: see the entry of the handoff that explains the 8 %.)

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

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T08:44Z · obj-O6 · claim
- By the coordinator's word. Reviewer: aa005cd24177a883f. Measured so far on ba3b54d8d (main with T-P6-871, T-P6-847 and T-P6-876).
- **The cause:** the judgement asks the same questions again. Questions in the whole extraction, in the judgement, and of these asked before word for word: qadi core 569,839, 288,018, 274,272 (95 %); tempo 114,843, 69,000, 67,083 (97 %); five lines with Effect 8,078, 7,462, 229 (3 %). The last program's are those of the comparison with the second program (packages-alone.ts), which T-P6-884 takes away.
- **Conditions of the coordinator for a memory of answers:**
  1. One place, where the front end asks the checker. That the places in module-init.ts share one reading of a symbol is a second commit, if it does not get harder to read.
  2. It lives as long as the program that was asked, and no longer. No answer reaches a second program, such as that of packages-alone.ts, or a later version of a file. A row for each.
  3. A list of the kinds of question that are kept, each with its reason. A kind that is not named is asked as today. What gives a new answer each time is not kept.
  4. The comparison of every repeated answer stays as a mode that a test switches on, over at least tempo and the small programs. A difference is red, and one found before the building is told to the coordinator first.
  5. Peak memory of qadi core before and after: a little more is accepted, not half as much again.
  6. Recordings and outcomes equal byte for byte; a row counts the questions of a fixture; processor seconds without the counter, three runs each in turn. packages-alone.ts, declared-types.ts and node-syntax.ts are not touched.
- **Owed here:** why an earlier trial saved 8 % and today's another number.

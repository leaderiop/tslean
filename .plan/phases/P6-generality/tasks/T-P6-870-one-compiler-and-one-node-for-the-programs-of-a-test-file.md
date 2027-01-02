---
id: T-P6-870
title: "The small programs of a test file are compiled by one compiler and run by one Node"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T04:05Z
size: S
priority: normal
depends_on: [T-P6-860]
human_gate: null
touches:
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/programs-in-node.test.ts"
  - "packages/front/test/support/programs-in-node.mjs"
  - "packages/front/test/support/programs-in-node.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-870 — One compiler and one Node for the small programs of a test file

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the note in T-P6-851.

## Goal

`exports-object.test.ts` and `import-cycles.test.ts` need less processor time, and check what they check today.

## Why

For each row they start the compiler, Node, and an extraction with a checker of its own (T-P6-851, note of 2027-01-02T03:55Z). They are among the ten slowest files of the front end.

## Instructions

1. A helper that compiles the programs of a file with one `tsc -b`, each as a project of its own, and runs them in one Node, each run in a thread of its own.
2. Both files use it, and the kept checker (`shareChecker`).
3. The same rows, the same values and the same judgements as before.

## Acceptance criteria

- [ ] Each row still sees exactly its own program: a program that changes a built-in, ends its process, does not compile or does not end changes nothing for another one. A test holds each of the four.
- [ ] The names and the number of the rows are the same as before, and the values that Node gives are too.
- [ ] Processor time and started processes of both files, before and after

## Progress log

---
id: T-P6-871
title: "The Node that is asked whether it reads the files of a project stays for the next project of the process"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T04:21Z
size: M
priority: normal
depends_on: [T-P6-870]
human_gate: null
touches:
  - "packages/front/src/node-reads.ts"
  - "packages/front/src/node-reads-child.ts"
  - "packages/front/src/node-parser.d.ts"
  - "packages/front/test/node-reads.test.ts"
  - "packages/front/test/node-reads-once.test.ts"
  - "packages/front/test/node-reads-kept.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-871 — One Node reads the files of every project that a process opens

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `import-cycles` for T-P6-851.

## Goal

A process that opens many projects starts one reader for all of them (T-P6-860), and every answer is the one of a fresh Node.

## Why

`node-reads-child.ts` is started for each new project. One question costs 0.44 G instructions, and the compiler in it 0.013 G: the rest is the start of Node and of what takes the types away. In `import-cycles` these processes are about 40 % of the processor time. Every test file that extracts pays it.

## Instructions

1. First look whether a program of its own is needed, or whether the process of ts-lean can read the files itself. The reason stands beside the code.
2. One reader for each process, started at the first question, that no end of a process waits for and that ends with it, also when it is killed.
3. Only "all files are read" is taken from it. A file that is not read, an error, an end, no answer in time and an answer that is none are asked of a fresh Node, whose answer or error counts as today.

## Acceptance criteria

- [ ] The same answers as a fresh Node, for the files of the tests, in both orders and alone
- [ ] A row for each way in which one question could reach the next one, and for a reader that dies, hangs or answers nonsense
- [ ] Nothing waits for the reader at the end, and it is gone when its process is killed
- [ ] Instructions of `import-cycles` and of one `lower-panic` file, before and after

## Progress log

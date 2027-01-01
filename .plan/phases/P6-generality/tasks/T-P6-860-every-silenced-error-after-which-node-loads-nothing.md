---
id: T-P6-860
title: "Every error that a comment hides and after which Node does not load the file is refused"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2027-01-01T20:00Z
size: M
priority: critical-path
depends_on: [T-P6-858]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "packages/front/src/imported-files.ts"
  - "packages/front/src/lower/file-kind.ts"
  - "packages/front/src/node-parser.d.ts"
  - "packages/front/src/node-reads-child.ts"
  - "packages/front/src/node-reads.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/unlinked-names.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/a-node-without-an-answer.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/node-reads-once.test.ts"
  - "packages/front/test/node-reads.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/support/silenced-programs.ts"
  - "spec/changes/CCR-EL-860.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/vitest-projects.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-860
---

# T-P6-860 — Every error that a comment hides and after which Node does not load the file is refused

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator. It continues T-P6-685.

## Goal

For each error code of TypeScript it is known whether Node loads a file that has the error under a comment. Where Node never loads it, the project is refused `TSL-E013`.

## Why

```ts
// i.ts
// @ts-ignore
export { w } from './b.ts'
// b.ts
// @ts-ignore
export * from './i.ts'
```

Node ends with a SyntaxError, and the project is accepted: TypeScript's error for it, TS2303, is not in the lists of `TSL-E013`. Without the comment it is refused. T-P6-685 made the lists from programs that were tried, not from all codes that TypeScript has.

## Plan

1. Take each program that Node refuses in syntax-against-node.test.ts (31,791 programs) and unlinked-names.test.ts (53,674 answers), and ask TypeScript about it without the comments. Compare its codes with the lists.
2. Go through the other codes of the installed compiler, whose binary names each with its number. Each that a comment can hide is tried with a program in Node.
3. What is missing goes into the lists, each with a program that Node refuses.
4. A row that turns red when a new version of TypeScript has a code that nobody has judged.
5. Count what would be refused newly in our corpus, in qadi and in the outside projects.

`@ts-nocheck` is refused as a whole already (`TSL-E008`). Programs about which TypeScript says nothing are T-P6-847 and `TSL-E016`.

## Acceptance

- [ ] Each code that TypeScript gives for a program that Node refuses is in a list, or the reason why not is written
- [ ] A program in Node for each new code
- [ ] The row for codes that nobody has judged, shown red
- [ ] What is refused newly in the corpus, qadi and the outside projects
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T20:26Z · obj-O1 · plan amendment (PROTOCOL §6.3)
The plan asked for lists of codes. By the coordinator's word Node itself decides now, for every file and not only under a comment:
- **Why not lists:** of 1,541 programs written along TypeScript's errors, 1,332 have only errors that a comment can hide. Node refuses 693 of them (target esnext), and 148 of these were accepted. About 60 are invalid regular expressions; others are modifiers, jumps, `super` and `new.target` in wrong places. Most of their codes also stand over programs that Node does read, so a list would refuse those.
- **What is asked:** the compiler writes each project with its own options, and the Node that runs ts-lean makes a module, or the function of a CommonJS file, of each text, without running it. 14 kinds of error, each in three kinds of inner function, are all found, so nothing is left to the time of a call.
- **The version:** the forms of `node-syntax.ts` stay and come first. They hold for Node 22 too, and the engine can only add refusals.
- **With it:** finding G0-10 (T-P6-857): a CommonJS file with `const module = …`, and every other declaration at its top with a name that Node's wrapper has; and the circle of TS2303, in `unlinked-names.ts`.
- **The row over all codes of the compiler stays**, as the second net.

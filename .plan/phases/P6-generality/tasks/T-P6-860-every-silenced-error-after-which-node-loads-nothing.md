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
  - "packages/front/src/project.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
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

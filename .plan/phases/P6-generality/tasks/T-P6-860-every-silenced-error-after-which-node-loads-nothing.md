---
id: T-P6-860
title: "Every error that a comment hides and after which Node does not load the file is refused"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2027-01-01T20:00Z
size: M
priority: critical-path
depends_on: [T-P6-858]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "packages/front/src/compiler-options.ts"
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

- [x] Each code that TypeScript gives for a program that Node refuses is in a list, or the reason why not is written
- [x] A program in Node for each new code
- [x] The row for codes that nobody has judged, shown red
- [x] What is refused newly in the corpus, qadi and the outside projects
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

### 2027-01-02T00:31Z · obj-O1 · claimed → review (branch `tsl/T-P6-860`, head 537a93e53)
- **Deviation from the plan:** Node itself is asked about the JavaScript of every file, and the refusal is `TSL-E015`, instead of lists of TypeScript's codes and `TSL-E013`. So the first box is met without a list: what Node does not read is refused whatever its code is. The circle of TS2303 is `TSL-E016`.
- **Also in it:** JavaScript of the project is asked about as it stands, and the entry `a:files.1` names a file with an `export` that is said to be CommonJS. An answer of the checker for fewer imports or places than were asked is asked again one by one (the older hole beside T-P6-829). Node is asked once about a project that one process opens again.
- **Refused newly:** nothing in 32 projects with 1,520 files (corpus, qadi, outside projects); the same errors and notes before and after. 9 of the 32 do not open in either tree, so the count says nothing about them.
- **Gate 0 study (T-P6-857), its 40 theorem projects with Node 22.22.0:** 22 red lines, all rows of `OPEN` for other findings; no green row turned red. The two rows of `t38` (G0-10) are refused with `TSL-E015`. They stay in `OPEN` here: aa005cd24177a883f moves them after this landing, with a judge that takes a wholly refused project.
- **Cost:** 2.8 to 4.6 % of the processor time of an extraction (corpus, core of qadi; single runs).
- **Green on 693c869c6,** the same patches before the rebase: the whole front suite (418 files, 24,295 tests, lower-panic with it) and `outcomes`. **On main e673fc266:** the nine quick checks (on e87880e5c, the same tree as this head) and nine front files, 443 tests.
- Yes of a92d7a85af4dcdf1b for 537a93e53. Not run: `pnpm check`; the front suite after the rebase, which the gate runs.

### 2027-01-02T03:10Z · a091-successor-2 (obj-O3) (reviewer) · review → done (04e5dbba4)
- **Read:** all twelve commits up to c59ec159c. In the landing they are unchanged by `git range-diff`.
- **Tried by me:** Node 26.13.0 refuses a mark of the order of bytes before `#!` in a CommonJS file when it is started plainly, and takes it under `--import`; the rows that start Node now ask without the options of the environment.
- **Gate of landing place 1; I read both logs.** Whole on dca952bfd (tree 8977c9754, main 91f3703a0 with T-P6-852): 28 checks green. Then on 04e5dbba4 (tree ff56eb3fc): 28 checks green, none red. It adds one commit of T-P6-857, on tests/fixtures/gate0/rows.mjs, tests/gate0-rows.test.ts and its handoff entry.
- **Of the run on dca952bfd:** Front suite 419 files, 361 answered from records and 58 run, 1,337 s; cli 134 files, 90 from records; translate 470, 2 run; drt 53, all from records. `outcomes` green, 572 s. The four files of the panic sweep whole, with the counts that the place reports: lower-panic-fixtures 373 tests, lower-panic 174, lower-panic-classes 119, lower-panic-queries 42. The census of the foreign projects, recorded-tsir and generality-proofs are green.
- **Red on the way, as the place reports it:** one row of tests/recorded-tsir-faults.test.ts, by its limit of 100 s at a load of 99 to 244; green in the gate's own repeat.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
- **Red before:** two rows of node-reads.test.ts at e3810dacd, repaired by c59ec159c and green since.
- **The study of gate 0:** both rows of `t38` (G0-10) moved to `REFUSED` in the same landing (dca952bfd).

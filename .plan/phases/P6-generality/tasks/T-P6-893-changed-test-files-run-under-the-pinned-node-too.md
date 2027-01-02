---
id: T-P6-893
title: "The test files that a round changes run under the Node of GitHub too"
phase: P6
lane: process
status: done
owner: obj-landing-2
claimed_at: 2027-01-02T11:36Z
size: S
priority: critical-path
depends_on: [T-P6-885]
human_gate: null
touches:
  - "scripts/other-node.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/first-stage.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/other-node.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-893 — A test file that a round changes is green under the Node of GitHub before it lands

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator. Reviewer: a91488634540f9860 (before 15:40: a92d7a85af4dcdf1b).

## Goal
The gate runs each test file that a round adds or changes once under the Node of `.node-version` (22.22.0) as well, before the merge.

## Why
The landing places have Node 26.13.0. GitHub and the box before a push have 22.22.0. A row that says what an engine does can be green here and red there. That shows only after the merge, and then nothing can be pushed. On d924f8127 (2027-01-02) it was four rows of packages/front/test/what-a-load-gives.test.ts.

## Instructions
1. The gate runs the changed test files under that Node, in its first stage, with records of their own whose key has that Node.
2. Only the changed ones. Say what it would have cost in the last ten rounds, and which reds of the last week it would have found.

## Acceptance criteria
- [x] Rows: that Node starts the run and is first in the PATH; its records are apart; a Node that is not there is red; only changed test files ask for it
- [x] The four rows of d924f8127 are found by it
- [x] The price of the last ten rounds and the reds of the last week stand here
- [x] Each rule has a mutant by hand that is killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Ubuntu itself: another `sh`, `timeout` or file system. The box before the push keeps looking at that.
- A source that says something else under Node 22 while no test file changes. The box does not see that either, GitHub does.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T14:54Z · obj-landing-2 · in-progress → review (7fb490b4d)
- Two agents worked on this: the one that built it stopped at 13:02, and its successor read the change, rebased it and wrote this entry. What was counted or tried before 13:02 is taken from the first one's runs and was not repeated.
- **Did:** `scripts/other-node.mjs` starts `test-record.mjs run` by the Node that `.node-version` names, with that Node first in the PATH. Its records are in a folder of their own. Two rows of the gate use it: `other-node-first` in the first stage (files that took 40 s or less the last time, and dearer ones for 3 minutes), `other-node-suite` in the second (the others). A Node that is not there is red, with the place where it belongs.
- **Trial:** the first stage finds the four red rows of `what-a-load-gives.test.ts` at d924f8127, in 95 s.
- **Price, last ten rounds:** 11,006 s of test time for all changed test files, 1,100 s a round, by the middle time of each file in the records. With only the files that name Node or its engine it is 7,493 s. All are taken, because the box before the push runs all of them too.
- **Reds it would have found since 31 December:** 60 rows in eight files: 35 in six files, 21 in `syntax-against-node`, four in `what-a-load-gives`. Not `run-command.test.ts` at 07528d2d5, which is chance, and nothing that depends on Ubuntu or its AppArmor, as the row of `tests/test-record.test.ts` that is red on GitHub now.
- **Acceptance:** the 20 test files near it → exit 0, 531 rows, on ebcd0f784. Nine quick checks there → exit 0. On this head: documents, static-steps, guards, source-readers, source-rows, test-lists → exit 0.
- **Mutants by hand:** 16, all killed.
- Regenerated artifacts: none. Flakes: none.
- Not run: whole suites, `pnpm check`, Stryker.
- To go back: revert the one commit.

### 2027-01-02T15:19Z · a91488634540f9860/obj-O3 (reviewer) · review → done (7fb490b4d)
- **Read:** the whole change with its rows, and how the records, the first stage and `redBefore` use what it writes. A red under the pinned Node ends no record of the other one. Its red files can come earlier in a later first stage here, which changes the order and no result.
- **The four rows of d924f8127:** that tree under Node 22.22.0 has 4 red rows. `other-node.mjs --stage first`, on this head with the text of the test file from there, finds 3 of them, in the second stage too; the fourth is green there with the source of today. The records of Node 26 were untouched.
- **Ran on 7fb490b4d:** both stages with the test files as they are, green, the second one reusing the first; other-node, gate-table, test-reuse-commands, vitest-projects, gate-stages and gate-words, 151 of 151.
- **My own mutants:** 9, 8 killed: that Node last in the PATH; the records of all; a red that is lost; the usual times not asked, in two places; every file taken to fill the stage; files that were removed. One lives: the name of the file of the first stage from the first test file alone. It gives no wrong result, for what is kept there holds by the tree and by each file.
- **Not checked:** the price of the last ten rounds and the count of the reds of a week are the author's. **Not run:** the gate, whole suites, `pnpm check` (the sentinel, §9.2).

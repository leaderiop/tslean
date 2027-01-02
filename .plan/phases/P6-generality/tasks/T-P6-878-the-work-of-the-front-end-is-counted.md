---
id: T-P6-878
title: "The work of the front end for each declaration is counted, and the search for a form goes on where it was"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T07:04Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/node-syntax.test.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/support/work-count.ts"
  - "packages/front/test/support/scale-projects.ts"
  - "packages/front/test/work-count.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-878 — The work of the front end for each declaration is counted

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from GitHub's complete run of b143d3b04 (53242570719).

## Goal

The row of `scale-sweep` about 20,000 interfaces with a literal each says the same on every machine, and a part of the front end that is not linear is seen by it.

## Why

- On GitHub the extraction took 15.61 and 15.82 times the processor time of the checker pass; 15 is allowed. Here it is 12.
- The front end is not dearer since T-P6-829: 154.1, 155.9, 156.3 and 156.1 G instructions at e673fc266, 91f3703a0, b143d3b04 and cfc2d2e33 (Node 22.22.0; 152.2, 154.0, 153.0 and 154.3 with Node 26), the pass 6.5 to 6.6 (7.3 to 7.4). Neither green run of GitHub measured twice. So the quotient of two times measured the machine.
- The count also showed what no limit saw: `firstOf` in `node-syntax.ts` (T-P6-821) began at the first match of the file again for each node, so n statements passed over n places each. That was 30 % of the instructions of this row.

## Instructions

1. `firstOf` goes on at the first place of each node. The same answers for every file of the fixtures.
2. The quotient of times of this row gives way to a count of the blocks that the front end runs, in a Node of its own without the optimiser: for each declaration, and as much for the last ones as for those before.
3. No other limit goes up, and no row goes away.

## Acceptance criteria

- [x] The old and the new `firstOf` find the same in every file of the fixtures
- [x] The count is the same in repeated runs, and with Node 22.22.0 and 26 under the same limit
- [x] Red for each planted regression: `walk`, `slower`, `copy`, `twice`, and for the old `firstOf`
- [x] Instructions of the row before and after

## Progress log

### 2027-01-02T08:14Z · obj-O1 · in-progress → review
- Did: branch `tsl/O1-first-of`, 621e466a4. (1) `firstOf` in `node-syntax.ts` hands each node the first place that is its own. (2) New file `packages/front/test/work-count.test.ts` with three rows: what one declaration more costs the front end, as the blocks of code that it enters and the bytes that it allocates, both counted by V8 in a Node of its own without the optimiser (`support/work-count.ts`). (3) In `scale-sweep` only `cpu: 15` of the literals is gone. Every other limit and every row stays.
- **The same answers:** `unreadSyntax` and `isRunAsWritten` of main and of the branch on 4,784 files of fixtures, packages and tests, under three targets and both kinds of module: 168 uses found, none differs. The script is a trial and not in the branch.

| 20,000 interfaces with a literal each | Before (cfc2d2e33) | After |
|---|---|---|
| Node 22.22.0 | 156.1 G instructions, growth 4.83 | 109.8 G, 3.76 |
| Node 26.13.0 | 154.3 G, 4.99 | 107.0 G, 3.83 |

- **Planted, each in a worktree of its own against the real rows:** the old `firstOf` (chain, literals red), `walk` (literals), `slower` (all three), `copy` (interfaces, literals), `twice` (all three), and a round trip through JSON of 300 times the fields for each literal (literals). Plain front is green. The numbers stand in the comment of the test.
- **Why not a quotient of two times of Node** (asked by the coordinator): literals against interfaces in one process gave 4.65 to 4.99 as it is and 5.36 to 5.73 with a round trip through JSON that took 12 to 17 % more time. Too near for a limit, and what GitHub's processor gives is not known.
- **Not covered:** work of the engine that allocates nothing, such as a sort in place, if only the literals have it. The chain and the interfaces have their `cpu` for that.
- A path that is longer makes the bytes more, and so does a folder without a `package.json` above it: the rows give each project a path of 200 characters and a `package.json` of its own.
- Ran on the head: the nine quick checks; `work-count`, `scale-sweep`, `node-syntax`, `syntax-against-node`, `vitest-projects`, `stress-lane`, `test-time-budget` with Node 26 (266) and 22.22.0; the two panic lists (3 passed). Not run: the front suite, and GitHub, where the numbers of `work-count` have their real proof.
- Reviewer: a92d7a85af4dcdf1b.

### 2027-01-02T10:13Z · a091-successor-2 (obj-O3) (reviewer) · review → done (3d41081a7)
- **Read:** both commits up to 19137c198; here they are 65aab8f5b and 0252e9633, with equal patches by `git patch-id`. The second one repairs what I had found at the first: the children of a node do not come in order, so a child could start behind its own form and miss it. Four rows hold that, a `using` without a later match among them, which main misses today.
- **Gate of landing place 1; I read its log.** On cdada240b the front suite is green, and every other check but script-tests, which had one red row, of T-P6-876. 3d41081a7 repairs that row; outside the plan files only tests/run-generators.test.ts differs. `work-count.test.ts` is green alone as well, 3 rows, in the worktree of the place at 10:08, on a head before these two.
- **Still open when this was written:** script-tests on 3d41081a7. The place merges only when it is green.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), Stryker, and GitHub, where the limits of `work-count` have their real proof.

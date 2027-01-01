---
id: T-P6-833
title: "A gate that begins behind main rebases by itself"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2027-01-01T15:26Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-main-moved.test.ts"
  - "tests/tsl-census-e2e.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-833 — A gate that begins behind main rebases by itself

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A gate that begins when `main` has gained files outside the plan does what `--merge` does already: it rebases and runs again only what these files can affect. And an old generated file in a worktree no longer turns `qadi-e2e` red.

## Why

Both were asked for by landing place 1. The gate refused such a start, and a person rebased and started again. And `.reports/tsl/census/qadi-e2e.json` holds a sentence with the number of old files that the run removed, so a run after another head in the same worktree differed from the committed file though every count was equal.

## Plan

1. The start uses the rebase of `--merge` with its proof and its refusals. A worktree with an edit, one with a conflict and the primary checkout are not rebased. `gate-together.mjs` stacks again itself, so its gate refuses as before (`--stacked`).
2. That part of the sentence does not go into the file. Every other number stays compared.

## Acceptance

- [x] Rows for: what runs again, a branch never judged or red, an edit in the worktree, each refusal at the start as at the merge
- [x] A row for the sentence, and one that another number still differs


## Handoff log

### 2027-01-01T15:43Z · a091-successor-2 (obj-O3) · claimed → review (code 99a82c72e, branch `tsl/T-P6-833`, on the tip of `tsl/T-P6-832`)
- **The start** uses `followMain` of the merge: the same proof of the rebase, the same refusals, and a new process for the rebased tree. It refuses in the primary checkout, with an edit in the worktree, and while a gate, a check or `gate-together.mjs` works in the worktree.
- **`gate-together.mjs`** gives `--stacked`: its gate refuses behind `main` as before, and it stacks again.
- **`qadi-e2e`:** the number of old files that a run removed is left out of the committed file. Every other number is compared as before.
- **Review by a4acaf9379d5cf3d7:** a second gate rebased the branch under a running one; repaired in 99a82c72e; yes for that head, on the same condition.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T18:55Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done
- **Gate of landing place 2:** head bfd2c10b6, tree aaea001be, 34 checks green, from 18:34 to about 18:50 on 2027-01-01; 9 of them were kept from 558ccd42a, where nothing that they read had changed.
- **Suites:** front 413 files, 24,090 tests; translate 470 files, 5,930 tests; cli 129 files, 3,169 tests and 1 skipped; drt 51 files, 1,115 tests and 1 skipped; script-tests 117 files. The counts of the four suites are also those of the logs.
- **Red at first:** gate-landed-before.test.ts in its first try, green in the repeat. The fault is in the test and older than this task (T-P6-850).
- **Reviewed:** the commits of the branch. They land unchanged (`git range-diff`, by landing place 2).
- Not run: `pnpm check`, mutation tests.

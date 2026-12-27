---
id: T-P6-431
title: "One test file makes all 425 recordings of the front end again, 150 to 344 s when it runs: the recordings are checked in shares, one file each"
phase: P6
lane: process
status: review
owner: obj-O3-375
claimed_at: 2026-12-27T21:17Z
size: S
priority: normal
depends_on: [T-P6-418]
human_gate: null
touches:
  - "scripts/check-extract-callers.mjs"
  - "scripts/record-tsir.mjs"
  - "tests/recorded-tsir-fresh*.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/record-tsir.test.ts"
  - "tests/support/recorded-shares.ts"
  - "tests/recorded-tsir-shares.test.ts"
  - "tests/support/recorded-tsir-copy.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-431 — The recordings are checked in shares

> **Filed 2026-12-27T21:17Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order (E of his list).

## Goal
No file of the recordings holds a check for more than about 60 s, and every recording is still made again whenever the front end changed.

## Why
`tests/recorded-tsir-fresh.test.ts` took 150 to 344 s in the runs of 2026-12-27 that left a record. A run alone has one tracer for eight threads.

## Read first
- `scripts/record-tsir.mjs` (`check`), T-P6-363, T-P6-418.

## Instructions
1. `check` takes a share: the requests whose name falls on it. What is missing, unused or broken is reported whatever the share.
2. The shares are the files that are there: a row fails when a share has no file or two.
3. The planted faults and the rows of `record` move to files of their own, unchanged.
4. Reuse per program is NOT part of this. Of about 1,100 landings since 2026-12-20, 275 changed the front end or TSIR, where every recording must be made again, and 40 changed recordings alone. Measure first how often one program is made twice by the same front end.

## Acceptance criteria
- [x] Every recording is checked by exactly one share
- [x] A changed program, recording, or source of the front end or TSIR runs what it should; hand mutants for each
- [x] The time per file, side by side, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:38Z — obj-O3-375 — claimed → review
- **Did:** `check` and `survey` of `scripts/record-tsir.mjs` take a share, chosen by a hash of the path of the program's `tsconfig.json`. Four test files hold one share each; the planted faults and the rows of `record` have two files of their own. What is missing, unused, foreign or broken is compared with the whole list in `tests/recorded-tsir-shares.test.ts`, which also holds that the four files are there and that every recording falls on one of them.
- **Time**, each file alone under the tracer, six side by side, load 34 at the start and 51 at the end:

  | File | seconds |
  |---|---|
  | shares 1, 2, 3, 4 | 39.0, 51.7, 63.1, 52.8 |
  | the planted faults | 69.7 |
  | the rows of `record` | 44.6 |
  | the rule of the shares | 5.0 |

  Before, one file took 150 to 344 s. That is from other runs under another load. Two of the new files are a little above 60 s.
- **What runs after a change**, asked of the keys (`test-record.mjs keys`) with the records of this commit:

  | Change | Shares that run | faults | rule of the shares | rows of `record` |
  |---|---|---|---|---|
  | none | none | no | no | no |
  | a program (`loops/input.ts`) | 2 | yes | yes | no |
  | a recording | 3 | yes | yes | no |
  | `packages/front/src/lower/stmt.ts` | all | yes | yes | yes |
  | `packages/tsir/src/bulk.ts` | all | yes | yes | yes |
  | a new file beside a program that takes `*.ts` (two programs) | 2 | yes | yes | no |
  | a new file beside `loops`, whose tsconfig names its one file | none | yes | no | no |

  One change of each kind was tried, not every program.
- **Assertions:** compared line by line with the old file. Three `expect` lines and the title of the whole check are gone; the shares hold the same per share, and the rule of the shares holds the whole list.
- **Tests:** the seven files green; vitest-projects, longest-first-order, test-tree-purity, check-extract-callers and the rule of the shares again: 61 passed. `check-extract-callers`, typecheck of the packages green. Five mutants of the shares made by hand, all killed. The whole check was not run.
- **Left out:** reuse per program (instruction 4). It would save something for 40 of about 1,100 landings, and needs a proof of its own.
- **Base:** the head of T-P6-418, c6bc79976. It changes `vitest.config.ts`, so it lands with the others shortly before a daily run of main.

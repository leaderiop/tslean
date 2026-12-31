---
id: T-P6-759
title: "The list of the lost lines reads each content once and in parts, so that a branch that was often laid anew is judged"
phase: P6
lane: process
status: done
owner: obj-O5
claimed_at: 2026-12-31T02:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-lost-lines.mjs"
  - "tests/check-lost-lines.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-759 — The list of the lost lines on a branch that was often laid anew

> **Filed 2026-12-31T02:17Z under PROTOCOL §16** (O5) on the coordinator's order. Found by a506a7f575ffdb1ad.

## Goal
`node scripts/check-lost-lines.mjs` gives its list for every branch, whatever number of earlier versions its commits have.

## Why
On `tsl/T-P6-740-R7-8` and `tsl/T-P6-751-R7-8` it stops with `git cat-file --batch -z: spawnSync git ENOBUFS`. So the branches that were laid on another base most often are the ones that nobody judges. Measured on the first: one question for 19,516 files of 122 trees, 1,127 MiB, over the limit of 1 GiB. They are 366 different contents of 22.8 MiB: the same file is asked for once for each tree. No recording is among them.

## Scope
1. The names of the files are resolved first, and each content is read once.
2. The contents are read in parts, so that no answer of git comes near the limit.
3. What git cannot answer still ends the script with an error.

## Acceptance criteria
- [x] A row: a file that no base changed is read once, however many trees have it. Red before the change.
- [x] Rows: the list is the same when it is read in small parts; an error of git in the middle ends the script.
- [x] Both branches of the finding have their list. A branch that was judged before has the same list as before.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T03:18Z · obj-O5 · claimed → review
- Did: `scripts/check-lost-lines.mjs`: `load` first asks git for the id and the size of each file (`cat-file --batch-check`), then reads each content once by its id, in parts of at most 64 MiB (a larger file is a part of its own). The lines of a file and the changes between two are kept by the id too. `tests/check-lost-lines.test.ts`: four rows.
- **Lists, new against old.** The old script stops on the two branches of the finding, and on `tsl/T-P6-683-rows`, with `ENOBUFS`. A temporary copy of it with a limit of 4 GiB, and nothing else changed, gives a list; it is byte for byte that of the new script:
  - `tsl/T-P6-740-R7-8`: 207 s and 4.7 GiB of memory before, 72 s and 0.6 GiB now.
  - `tsl/T-P6-751-R7-8`: 130 s and 3.8 GiB, 59 s and 0.6 GiB.
  - `tsl/T-P6-683-rows`: 70 s and 3.8 GiB, 37 s and 0.6 GiB.
  - `tsl/O5-705-library-calls`, which the old script judges as it is: the same list.
  - `tsl/O5-514-node` (192 commits): the old script runs out of memory in Node; the new one gives a list in 8 min. Nothing to compare it with.
- Acceptance, on b91ac438b (tree e8ccbe6e8; base 919a4d718): `tests/check-lost-lines.test.ts` exit 0, 58 passed; static-steps, guards, source-readers, source-rows, test-lists exit 0; `check-gate-readers.mjs --any --since 0` exit 0, 1233 of 1234 test files have a record that counts. After it only this file changes. `pnpm check` not run (§9.2).
- Baseline-only: no
- Probes: with the old script two of the four rows are red: "each content is read once" and "the list is the same when each file is a part of its own". The two rows for an error of git are green with it too: they hold what was already so.
- Regenerated artifacts: none
- Flakes: none
- Deviations: none
- Open: none
- Next: a long branch still takes minutes (`tsl/O5-514-node`: 8); where that time goes was not measured.

### 2026-12-31T03:25Z · obj-O1-rev-262 · review → done
- **Approved:** b91ac438b with the entry of 26b6c7601. This branch is the same two commits on the present `main`; the code is unchanged.
- **Kind of change:** local. One script and its test; it stops no gate.
- **Read:** the whole script. The lines of a file and the changes between two are kept by the id of the content now, without the name. That is right: both are made from the lines alone, and nobody changes the kept values. What git cannot answer still ends the script: a missing or wrong answer line, another id or size, an exit code of its own.
- **Compared by me, old against new, on four other branches than the author's:** `tsl/R9-3` (686 lines of list, 103 s before and 70 s now), `tsl/T-P6-627-R7-6`, `tsl/T-P6-749-round` and `tsl/T-P6-753-reviewed`. Each pair is the same byte for byte.
- **Run by me on 26b6c7601:** `check-lost-lines` 58 of 58. On this head: `static-steps`. By the author on b91ac438b: `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `check-gate-readers --any`.
- **Not required, for whoever changes it next:** an answer of git that ends inside the last content with exit code 0 would give a short text without an error. Git does not do that, and it was so before.
- Whole suites: in the gate.

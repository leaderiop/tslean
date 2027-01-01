---
id: T-P6-816
title: "The tests of the wall run on a runner with an ARM processor, and only a green run gives AArch64 a wall"
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T10:01Z
size: S
priority: normal
depends_on: [T-P6-575]
human_gate: null
touches:
  - ".github/workflows/wall-arm.yml"
  - "tests/wall-arm-workflow.test.ts"
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "packages/cli/test/support/walled-library.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-846.md"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-846
---

# T-P6-816 — The wall is tried on an ARM runner

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O9, on the order of the coordinator.

## Goal

`verify` has a wall on AArch64 when the tests of the wall were green on such a machine, and not before.

## Why

T-P6-575 wrote programs for AArch64 that nobody has run, so it took the wall from AArch64. Who had one before has none now.

GitHub offers Linux runners with ARM for public repositories: `ubuntu-26.04-arm`, `ubuntu-24.04-arm`, `ubuntu-22.04-arm`. Its page on the runners says: "Use of the standard GitHub-hosted runners is free and unlimited on public repositories." This repository is public (both read on 2027-01-01).

## Instructions

1. A workflow of its own, with one small job on `ubuntu-26.04-arm`: it runs only the tests of the wall, without secrets, with `contents: read`, started by hand and when a file of the wall changes. No mutation tests. `check.yml` tried bwrap on the image with x86-64; the step that installs it is the same.
2. The tests of the wall get a file of their own, `packages/cli/test/lean-wall-trial.test.ts`: in `lean-wall.test.ts` the Lean library is built before the first row, and the job needs none.
3. For the trial the job adds `arm64` to the list `SHOWN_ON` in its own checkout. No switch for it comes into `wall.ts`: it would open the wall without evidence.
4. Green: the run is named as the evidence, `arm64` goes into the list, the trial step goes out, and the documents say it. Red, or a runner that allows no wall: AArch64 stays out, and the documents say what was seen.

## Acceptance criteria

- [ ] The job has read permission only and names no secret; a test reads that from the file
- [ ] A run on the ARM runner is named, with what it said
- [ ] `SHOWN_ON` and the documents say what that run showed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T11:44Z · obj-O9 · note, the first part: the file of the tests and the job
- Did: the 23 rows of the wall itself moved from `lean-wall.test.ts` to `packages/cli/test/lean-wall-trial.test.ts`, which needs no Lean; 8 rows stay. `.github/workflows/wall-arm.yml` runs that file on `ubuntu-26.04-arm`. `tests/wall-arm-workflow.test.ts` reads from the file that the job may only read, names no secret, keeps no token and runs nothing else.
- When the job runs: by hand, and **by itself when a push to main changes one of its files. So the first push that carries it runs it.**
- A green job leaves one row out by its name, `the programs of the trial were never run`: it says that AArch64 is not on the list, and the job puts it there, in its own checkout only.
- The name of the runner is from the page of GitHub on its hosted runners (read 2027-01-01), not from a run.
- Acceptance: `lean-wall-trial.test.ts` 41 of 41, by hand and under the recorder; `tests/wall-arm-workflow.test.ts` 3 of 3, `gate-table`, `gate-readers` and `source-rows-guard` green, `check-lean-seam` and `check-gate-readers --any` ok; type check of packages and of tests green.
- After the first review: the file got a name that `check-lean-seam` knows, the test reads the workflow alone, and the row `.github/` of `DOCUMENT_READERS` names it. That the line of the job still meets the list in `wall.ts` is checked by the job itself, which runs on every change of `wall.ts`.
- Tree: code of 73ed6e684, on T-P6-575.
- Review: ab8aa09ce4c03d8c2 compared the two files line by line, no row lost; no finding.
- Regenerated artifacts: none
- Open: the run on ARM. AArch64 has no wall until it is green, and the documents say so. The task stays `claimed` until then.
- Next: the gate; then the run, `SHOWN_ON` and the documents.

### 2027-01-01T15:03Z · obj-O9 · note, two more files
- `touches` + `packages/cli/src/lean/adapter.ts` and `packages/cli/src/lean/node-lean.d.ts`: a further safeguard of the wall, in a commit of its own on the same branch. It lands together with the rest.

### 2027-01-01T16:10Z · obj-landing-1 · note, a row of the queue
- `touches` + `tests/heavy-queue.test.ts`: a task about the wall repairs a row of the queue because that row went red in the joint gate of this round (head fcb6efef2, line 346) and no open task has the file; the coordinator gave it to this task, whose author found the cause.
- `touches` + `tests/heavy-guards.test.ts`: the row moves there. It reads nothing of the machine, and that file has the helper that waits for a reason without a time limit.

### 2027-01-01T16:23Z · obj-O9 · note, the row of the queue is repaired
- Did: a49ba44da, tests only. The row about two generators moved from `tests/heavy-queue.test.ts` to `tests/heavy-guards.test.ts`, and waits for the reason in the ticket (`heldBackBy`).
- Cause: the row gave made-up readings but only 600 ms. `acquireSlot` looks at its limit after each attempt, and an idle share needs two readings. `heavy.mjs` measures without a limit and `run-check.mjs` has a limit without measuring, so no real run meets it; the queue stays as it is.
- Shown with each reading slowed by 700 ms: the old row red with the message of the gate, the new one green.
- Shown for a reason that never comes: red after 20 s (limit of the helper) for the suite, after 120 s (limit of the test) for the generator. No process and no folder left.
- The second generator must now name its place. The old words, "in the queue", were also true of "next in the queue; measuring ...".
- Both files green as a whole (91 and 65). Review: ab8aa09ce4c03d8c2, yes.
- Regenerated artifacts: none

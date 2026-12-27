---
id: T-P6-375
title: "Use the results per test file in the pre-merge gate and in the check of main"
phase: P6
lane: process
status: in-progress
owner: obj-O3-375
claimed_at: 2026-12-27T00:14Z
size: M
priority: critical-path
depends_on: [T-P6-374, T-P6-363]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/run-check.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/suite-record.mjs"
  - "tests/test-record.test.ts"
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-reuse.test.ts"
  - "tests/suite-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-375 — Use the results per test file in the pre-merge gate and in the check of main

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
An unchanged test file is not run again on this machine, whoever ran it first.

## Why
In three days agents ran test files 11,774 times by name, 893 different files.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Only after the shadow report shows zero wrong skips over at least 100 merges.
2. The output says for every file: ran, or reused from which commit.
3. Once a day the check of main runs everything with no reuse; a difference turns the reuse off and is reported to the owner. CI never reuses.
4. `TSL_CHECK_FRESH=1` runs everything, as today.
5. `scripts/lib/test-record.mjs` has a copy of the rules of `scripts/lib/suite-record.mjs` for the environment, the installed packages and the versions of the tools (another task held that file during T-P6-374). Make them one module that both use, before anything is reused.
6. The key holds every variable of the environment but the ones of the session. Measure how often an agent, the pre-merge gate and the check of main get the same key for the same tree, and name the variables that differ. A variable leaves the key only with the reason why no test can see it.
7. A key says nothing about what another test file leaves in the same vitest worker (`isolate: false`, T-P6-379). Reuse waits for T-P6-379, or the daily run without reuse is the only thing that finds such a difference: say which of the two holds.
8. The tracer does not see the calls that change the rights, the owner, the times or the length of a file by its path, that watch it, or that ask about its file system (`chmod`, `fchmodat`, `chown`, `utimensat`, `truncate`, `inotify_add_watch`, `statfs` and their other forms). Add them to its table, with a row each in the tests as the other calls have, and measure again.
9. The shadow report of T-P6-374 printed two skips of red files; both were 30 s timeouts under load. "Zero wrong skips" in instruction 1 means failures that a change caused: a red file that was skipped is run again alone at its commit, and the report names it.

## Acceptance criteria
- [ ] A planted failure in a leaf file, a fixture, a Lean file and an installed package each turn the right test red
- [ ] The median time of the check of main before and after, over 10 runs each, is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:33Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- Target (D-33, owner): the test part of the check of main takes 3 minutes for the middle change, against 27. Report the distribution over the last 100 merges, and name the ten test files that cost most in what is left.

### 2026-12-26T21:08Z · wf198-impl-T-P6-374 · plan amendment (PROTOCOL §6.3)
- Instructions 5 to 7 and two `touches` (`scripts/test-record.mjs`, `scripts/lib/suite-record.mjs`), from what T-P6-374 found and could not do inside its own touches.

### 2026-12-27T00:12Z · wf198-rev-T-P6-374 · plan amendment (PROTOCOL §6.3)
- Instructions 8 and 9 and `scripts/lib/test-record-trace.c` in `touches`, from the review of T-P6-374.

### 2026-12-27T00:26Z · wf198-impl-T-P6-375 · plan amendment (PROTOCOL §6.3)
- `touches` + the one module of the key (instruction 5, `scripts/lib/record-key.mjs`, with the import of `output-baseline.mjs` and the tests of the suite records), the module that decides what runs (`scripts/lib/test-reuse.mjs`, `tests/test-reuse.test.ts`), the runner of one file and the list of the knobs of the check.

### 2026-12-27T09:53Z · obj-O3-375 · claimed → claimed
- Did: takeover. obj-O3-375 owns this task from here; wf198-impl-T-P6-375 was stopped by a usage limit and left its work committed at 7b545fbbe on `tsl/T-P6-375-*`.

### 2026-12-27T10:00Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- The two paragraphs of this task in PROTOCOL §9 and §9.2 are on `main` ("from the merge of T-P6-375 on"), so `touches` lets go of `.plan/PROTOCOL.md`: T-P6-392 may take it.

### 2026-12-27T10:12Z · obj-O7 · note from T-P6-393
- The run without reuse (instruction 3) also sets `TSL_TEST_FRESH=1`: the front tests then share no extraction and keep no checker process (`packages/front/test/support/reuse.ts`, on `tsl/O7-shared-extractions` until it is merged). The panic sweeps then start a checker per panic, so measure their time before you choose the hour.

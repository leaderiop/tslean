---
id: T-P6-383
title: "The panic sweeps open the same program about 1,300 times: open each fixture once per worker, and trace it once"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T00:29Z
size: M
priority: normal
depends_on: [T-P6-376]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "scripts/check-front-hygiene.mjs"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-383 — The panic sweeps open the same program once

> **Filed 2026-12-26 by wf198-impl-T-P6-376**: instruction 3 of T-P6-376 asks whether a sweep repeats work. It does.

## Goal
A faulted run of a sweep starts from a program that is already open, and gives exactly the result it gives today.

## Why
Measured on 2026-12-26 with a log line in `withProject` (the eight stress files of the front end, 617 tests, vitest's default workers, a busy machine): the four `lower-panic` files, `panic-survivors`, `scale-sweep`, `internal-error-sweep` and `catch-panic-not-defect` made about 1,560 extractions.

- 1,317 of them opened a program whose sources and options the same worker had opened before: **492 s** of worker time in opening alone, out of about 1,700 s. A faulted run differs from the unfaulted one only in the read that panics, not in the program.
- The four `lower-panic` files make 86 unfaulted, traced runs of 42 programs, because the picks of a target need the traces of the targets before it and each file runs alone.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)
- `packages/front/src/project.ts` (`withProject`, `withApi`), `packages/front/test/support/lower-panic-sweep.ts` (`run`, `tracedRuns`, `pickedRuns`)

## Instructions
1. First decide whether the checker's state may be shared. A faulted run stops at a read, so it leaves the lazy state of the native checker (types and symbols resolved so far, and their order) other than a fresh one. The sweep judges byte-identical fragments: show on every pick of the sweep that the result on a reused program is the result on a fresh one, `threw`, outcomes, items, externals and the text of the program included.
2. If it is, open a fixture once per worker. If only the parsed sources may be shared and not the checker, share those.
3. The option must not be reachable from the product: an extraction outside the tests opens its own program.
4. Trace each target once per worker, or keep the picks of a shard independent of the traces of another.

## Acceptance criteria
- [ ] The comparison of instruction 1 over every pick, with the number of picks, is in the handoff
- [ ] The same tests, targets, queries and panic positions run as before (the picks per target, before and after)
- [ ] The time of `node scripts/heavy.mjs --kind suite --part stress -- npx vitest run packages/front` before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: when a single pick differs on a reused program, that program is not reused.
- `memoInTests` keeps the coverage of a mutation run honest; a shared program must do the same.

## Out of scope
- Fewer picks, targets or queries.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:29Z · obj-O7 · todo → claimed
- `packages/front/test/support/lower-panic-sweep.ts` is held by T-P6-279 (obj-O5) too: that task only adds entries to the list of targets, this one edits the rest. The orchestrator allows both at once.
- Touches: `packages/front/src/tsapi.ts` (`withApi` opens the checker, not `project.ts`), and the three test files of the line under O3 "Found on the way", which walk every read that may panic.

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, so that the split T-P6-361 can claim: 33 tasks wait for it. The owner goes on working on these files in its own worktree. When T-P6-361 is claimed, it adds the files it really changed back, shared by this decision: the split only renames the paths of the sites, this task changes other lines. Who merges second rebases.

### 2026-12-27T01:26Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts`: T-P6-361 is claimed, and the orchestrator's note of 2026-12-27T00:57Z above lets the two tasks share them. The split renames paths of sites, this task changes other lines. Who merges second rebases.
- `touches` −= `packages/front/src/project.ts` and `packages/front/test/internal-error-sweep.test.ts`: not needed (that sweep opens a different program each time).

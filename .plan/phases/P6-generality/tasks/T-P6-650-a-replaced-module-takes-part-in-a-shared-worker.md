---
id: T-P6-650
title: "A test that replaces a module does not trust that nobody loaded it before in the same worker"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T18:57Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/shadow-extractions.test.ts"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-650 — A replaced module takes part in a shared worker

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, found while T-P6-638 was rebased over T-P6-634. Critical, because it can turn main and every gate red without a fault in the code. Reviewer: a868d9042a7000864.

## Goal
What a test file replaces takes part whatever its worker has loaded before, and does not stay for the next file.

## Why
Test files share a worker (`isolate: false`). `tests/shadow-extractions.test.ts` (T-P6-634) replaces `scripts/lib/declared-inputs.mjs` by a copy that makes runs red. When a file before it in the worker has loaded that module, the copy takes no part, and five rows of "a check with the shadow" are red.

## Instructions
1. `tests/shadow-extractions.test.ts` empties the loaded modules before it replaces one and after its last row.
2. Look at every test file that replaces a module (`vi.mock`, `vi.doMock`). Name them, and repair those with the same fault.

## Acceptance criteria
- [x] An order of files that was red before is green
- [x] The handoff names every file that replaces a module

## Handoff log

### 2026-12-29T19:03Z · obj-O3 (a091-successor-2) · claimed → review
- **Did:** `tests/shadow-extractions.test.ts` empties the loaded modules before it replaces `declared-inputs.mjs`, takes the replacement back after its last row, and empties them again.
- **Red before, green after:** `npx vitest run tests/test-reuse.test.ts tests/shadow-extractions.test.ts -t 'red once|the longest first' --maxWorkers=1`: at 1c0d0dd1b 1 failed, "expected [ [], 1 ] to deeply equal [ [ 'packages/t/test/a.test.ts' ], 0 ]"; here 1 passed. Both files with all their rows in one worker, test-reuse first: 98 of 98. `check-test-types` ok.
- **Every test file that replaces a module** (`vi.mock`, `vi.doMock` in `tests/`, `packages/*/test/`, `features/`):
  - with the fault: `tests/shadow-extractions.test.ts`, the only one with `vi.mock`. Repaired.
  - sound itself, but it leaves a `stryker.config.mjs` with the replacement in it for the next file: `tests/mutation-gate.test.ts`. No row is red by it, since the two others that load that file empty the modules themselves. Not changed: the file is left out of every run while mutation is deferred (D-21), so a change could not be run. One more `vi.resetModules()` in its `finally` ends it.
  - sound, they empty the modules before and after: `packages/cli/test/drt.test.ts`, `packages/drt/test/run.test.ts`, `packages/front/test/lower-containment.test.ts`, `packages/translate/test/random-recursion.test.ts`.
  - only texts for a test: `tests/mutation-incremental.test.ts`, `tests/front-doors.test.ts`.
- **Not looked at:** `vi.spyOn`, which changes an object and no module.
- **Not run:** the gate, and `pnpm check`.

### 2026-12-29T19:18Z · obj-O1-rev-430 · review → done (head eab871991)
- **Did:** read the change; looked for every `vi.mock`, `vi.doMock` and `vi.resetModules` in the tests myself: the handoff's list is complete.
- **Acceptance:** both boxes are met.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes:** in one worker, `test-reuse` before `shadow-extractions`: 98 of 98 here, and the row "a file that is red once" is red with the old file. `shadow-extractions` before `noted-extractions`, `step-record` and `test-record` in one worker: 429 of 429, so nothing stays for the next file.
- **Commands:** those, and the static steps, green.
- **Not run by me:** the gate, `pnpm check`, macOS, Windows.
- **Limits:** `tests/mutation-gate.test.ts` is named and not changed; no row is red by it.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move whose range-diff shows only "=".

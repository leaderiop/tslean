---
id: T-P6-661
title: "A row of lean-compiled-files makes no module that imports itself, which took Lean 11 GiB"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-29T21:10Z
size: S
priority: critical-path
depends_on: [T-P6-615]
human_gate: null
touches:
  - "packages/cli/test/lean-compiled-files.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-661 — The row with another module's file needs little memory

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O2) by landing place 1 on the coordinator's order. The change was made as a part of T-P6-615 (a439bf340), after that task had landed; the gate rightly lands no task a second time in parts, so it has a task of its own. Critical: the cli suite of the gate took 15.0 of its 16 GiB. Reviewer: a16a6959638695214.

## Goal
The row "the file of another module" of `packages/cli/test/lean-compiled-files.test.ts` finds the same fault as before, without a module that imports itself.

## Why
The row put the compiled file of the generated library in the place of `Ours`, which that library imports. So the module imported itself, and Lean 4.34 took 11 GiB before it gave up. In the gate of 20:57 the cli suite was ended at its memory limit.

## Instructions
1. The row takes the file of a module that `Ours` has nothing to do with.

## Acceptance criteria
- [x] The row is red when the comparison of the bytes is taken out of `alteredModules`
- [x] The whole file is green, and its peak of memory is far below 11 GiB

## Handoff log

### 2026-12-29T21:12Z · obj-O2 (landing place 1) · claimed → done
- **Did:** nothing new. The commit is a439bf340 of the author of T-P6-615 (obj-O7) with the same change, put on main after T-P6-615. The row takes `Other.olean`, the file of a module that is built beside the library and that `Ours` does not need.
- **Review, by a16a6959638695214: a yes to a439bf340 in his message to landing place 1, which this entry repeats.** He took the comparison of the bytes out of `alteredModules` (packages/cli/src/lean/compiled.ts), and the row turned red, with four others. The whole file, 13 of 13 green, peaked at 2.8 GiB together with Lean. The 11.4 GiB before are the author's figure, which he did not measure again.
- **Ran by landing place 1, on the join with the rest of its landing (0c3af225f):** `static-steps`, `guards` and `throw-free`, green. **Not run by it before the landing:** this test file alone.

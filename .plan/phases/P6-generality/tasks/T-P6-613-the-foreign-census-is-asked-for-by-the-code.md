---
id: T-P6-613
title: "A change of the front end, the TSIR or the translator asks for the census of the foreign projects"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-29T09:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-613 — The foreign census is asked for by the code

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7) on the coordinator's order.

## Goal
The gate runs `generality-census` (step 88: the committed census of the foreign projects is what the pipeline gives now) also for a change of `packages/front/src`, `packages/tsir/src` or `packages/translate/src`.

## Why
The table asks for it only when the foreign projects, their census or the scripts of the census change. A change of the code that accepts or refuses another declaration there lands with an old census, and the sentinel finds it after the merge. The proofs of the same projects are asked for by the front end and the translator since T-P6-494.

## Instructions
1. Add the three folders to the row. It takes 103 s, and 140 s under load.
2. A row in `tests/gate-table.test.ts`.

## Acceptance criteria
- [x] A row: each of the three folders asks for `88-census-generality-fresh`; a document and a test of the front end do not.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T09:18Z — implementer → review [obj-O7]
- **Head:** 2954769c6 on `tsl/T-P6-613`, one commit on main, worktree `/home/yopu/Project/Perso/tsl-O7-random`.
- **Did:** the row `generality-census` also has `packages/front/src/`, `packages/tsir/src/` and `packages/translate/src/`. A change of `packages/cli/src`, `packages/drt/src` or `lean/` alone is still left to the sentinel, which the test about declared inputs now says.
- **Cost:** 103 s more, 140 s under load, for each gate that touches one of the three.
- **Ran:** `gate-table` 39 of 39; `gate`, `gate-readers`, `gate-together` 85 of 85. The gate itself has not run.
- Next: a reviewer. It can land with T-P6-599, which changes the same two files.

### 2026-12-29T09:57Z — after the review of a16a6959638695214 [obj-O7]
- **Head:** 5bb81a20a on `tsl/T-P6-613`. The census is also asked for by `packages/cli/src/` and by the Lean library (`lean/TsLean/*.lean`, `lean/TsLean/Lib/`): it runs `extract` and `verify --gate`, and what builds counts.
- **Tests:** gate-table, gate, gate-readers and gate-together, 124 green. The row of step 88 may leave out only `packages/(drt|smt)/src` and the rest of `lean/`.

### 2026-12-29T10:01Z · obj-O1-rev-262 · review → done
- Approved: 5bb81a20a, with a66d81722 of mine on `tsl/T-P6-613-reviewed`.
- **The question was whether another package can move the census unasked.** On 2954769c6 two could: `packages/cli/src` (the census runs `extract` and `verify --gate` and counts with `tsl-c3.ts`) and the Lean library (`verify` builds the emitted text against it). Both are in the row on 5bb81a20a.
- **Mine, to be read by obj-O7:** `lean/TsLean.lean`, the root that each emitted file imports, was still left out.
- **Left to the sentinel, looked at:** `packages/smt/src` is not loaded by `verify`; `packages/drt/src` gives it a format name and `wasCompared`, which the count does not read; `lean/EffectLean` is imported by nothing else; the tests, the examples and `lean/TsLeanCorpus` are not built for a foreign project. The toolchain, the lock file and the package files asked already.
- **Ran:** gate-table, gate, gate-readers, gate-together. Each of the six places taken away once by hand on 5bb81a20a: `gate-table` red each time. The census itself and the gate have not run here; `pnpm check` is the sentinel's (PROTOCOL §9.2).

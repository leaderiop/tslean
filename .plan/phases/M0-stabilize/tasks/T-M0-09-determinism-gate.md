---
id: T-M0-09
title: "Determinism double-run gate"
phase: M0
lane: process
status: done
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "scripts/check-determinism.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/qadi-census.mjs"
kpis: [TSL-S6]
adrs: []
evidence: [EV-03]
ccr: CCR-EL-099
---

# T-M0-09 — Determinism double-run gate

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P0-11](../../P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md)

## Goal

`pnpm check` runs extraction and emission for every fixture **twice, in separate processes**, and fails on any byte difference. With `QADI_SRC` available, the qadi census is also run twice and diffed. The script grows a `--tsir` mode in P0.

## Why

A non-deterministic extraction count happened once (leaked mutable context, commit `f7e7a4f`) and was caught only by a manual double run (EV-03). Determinism is a hard gate for the new pipeline (TSL-S6).

## Read first

- [EV-03 determinism incident](../../../../.research/evidence/EVIDENCE-LOG.md)
- `scripts/qadi-census.mjs`
- `spec/scripts/check-source-maps.mjs` (the existing determinism check for maps)

## Deliverables

- `scripts/qadi-census.mjs` gains `--out <dir>` (default unchanged), so the determinism double run writes to temp dirs and never overwrites the tracked `.reports/pilot/` evidence (review I17)
- `scripts/check-determinism.mjs`: spawns `node` twice per fixture on the legacy extract+emit path (write to two temp dirs; compare bytes); with `QADI_SRC` set or `../qadi/packages/core/src` present, runs the census twice and compares JSON. Option `--tsir` is reserved (exits 0 with 'not yet' until T-P0-11)
- a check-step module and a DoD row + CCR

## Instructions

1. Reuse the extraction entry points that `scripts/run-check.mjs` uses. Write to `os.tmpdir()` subfolders and compare with `Buffer.equals`.
2. Print a per-file summary and exit 1 on the first difference, showing the file and the first differing byte offset.
3. If qadi is absent, print `qadi census: skipped (no checkout)`. Don't fail.

## Acceptance criteria

- [x] `node scripts/check-determinism.mjs` exits 0 on `main`
- [x] Injecting nondeterminism (e.g. temporarily adding `Date.now()` to an emitted comment on a scratch branch) makes it exit 1. Describe it in the handoff; don't commit it
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Run the two passes in **separate processes**. The historical bug was module-level state leaking between declarations, which an in-process double call might not reproduce identically.

## Out of scope

- TSIR determinism (T-P0-11 extends this script)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T10:47Z · codex-implement-m0-09 · in-progress → review
- Did: added `scripts/check-determinism.mjs`, which extracts and emits all 47 legacy fixtures twice through fresh Node processes, compares ELIR/Lean bytes and deterministic refusal diagnostics, reports the first differing byte, cleans its temp tree, and conditionally double-runs qadi; added the reserved no-op `--tsir` mode; added qadi `--out <dir>` plus standard `SOURCE_DATE_EPOCH` reproducibility while preserving its default output; wired check-step 14; added DoD gate 15 and CCR-EL-099. During rebase, preserved CCR-EL-098 / DoD 14 and bumped the documents to revisions 1.104 / 1.86.
- Acceptance: `node scripts/check-determinism.mjs` → exit 0; 47 fixtures byte-identical (46 extract+emit, `permission-support.ts` deterministic refusal), qadi census byte-identical at 63,929 bytes. `node scripts/check-determinism.mjs --tsir` → exit 0, reports not yet implemented for T-P0-11. Temporary uncommitted `Date.now()` emitter-comment injection → exit 1 on the first fixture, `authorization-service.ts` Lean first differed at byte offset 34; injection removed before commit. `pnpm check` → exit 0; 55 test files / 287 tests passed, package typecheck passed. `node scripts/check-plan.mjs` → exit 0, 146 tasks valid. `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; 5 registries, 116 links, 99 CCRs registered/cited. `git diff --check` → exit 0. `git diff --name-only main...HEAD` → only the five declared deliverable paths plus this task file; no files outside `touches`. Deterministic-output requirement is the gate's two-process byte comparison itself. Lean axiom check: not applicable (no Lean files changed).
- Evidence: commits `ae0c277` (gate, qadi isolation, DoD/CCR) and `b46a153` (fail closed on extractor infrastructure errors); fault-injection transcript observed locally and described above.
- Deviations: the full gate's first sandboxed attempt reached the proof chain then failed because the sandbox denied the legacy CLI's existing worktree-relative `mkdtemp`; rerunning the identical command with worktree write access exited 0. No product or architectural deviation.
- Open: none.
- Next: reviewer should rerun acceptance from the rebased branch, inspect the qadi `SOURCE_DATE_EPOCH` handling and deterministic-refusal path, then approve/merge; T-P0-11 extends `--tsir`.

### 2026-09-26T10:59Z · codex-p1-01 · review → approved
- Reviewed: the full diff against deliverables, pitfalls, out-of-scope, and PROTOCOL §7/§9. All changed implementation/spec paths are declared in `touches`; task-file changes are protocol-authorized. CCR-EL-099 is registered in `spec/README.md`, cited in EL-PROC-02, and revisions/DoD row 15 are append-only. No Lean file changed, so the axiom gate is not applicable.
- Acceptance: `node scripts/check-determinism.mjs` → exit 0, 47 fixtures passed two-process byte comparison, including one deterministic refusal, plus qadi census byte-identical at 63,929 bytes; `node scripts/check-determinism.mjs --tsir` → exit 0 with the reserved T-P0-11 message; `QADI_SRC=/private/tmp/tsl-review-no-qadi node scripts/check-determinism.mjs` → exit 0 and printed `qadi census: skipped (no checkout)`; temporary uncommitted emitter PID injection → exit 1 on `authorization-service.ts` Lean at byte offset 22, then removed with a clean diff; `pnpm check` → exit 0 (`55` test files, `287` tests, package typecheck passed); spec registry/link/CCR checks → exit 0 (`5` registries, `116` links, `99` CCRs); `node scripts/check-plan.mjs` → exit 0 (`146 tasks valid`); `git diff --check` → exit 0.
- Findings: none. The extractor and emitter passes are distinct Node processes, artifact/refusal bytes fail on the first offset, infrastructure exits fail closed, temp output is removed, default qadi evidence is not overwritten, and the reproducible timestamp override is confined to the double-run subprocesses.
- Decision: approved. Next: rebase onto current `main`, rerun `pnpm check`, fast-forward merge under the main mutex, mark the task `done`, regenerate TRACKER, and remove the task/review worktrees.

### 2026-09-26T11:08Z · codex-p1-01 · approved → done
- Merged: fast-forwarded the rebased task branch into `main` at `a06d9de`; implementation commits are `37f3b2e`, `b712fb3`, and `734f987`, with independent approval in `a06d9de`.
- Re-verification: post-rebase `pnpm check` → exit 0 on the exact merged head: 47 legacy fixtures and the qadi census were byte-identical across separate processes; 55 test files / 287 tests passed; TsLean library/tests and the axiom audit passed; package typecheck passed. `node scripts/check-plan.mjs --write` regenerated the tracker after this status transition.
- Result: all acceptance criteria remain satisfied on `main`; task closed with no open findings.

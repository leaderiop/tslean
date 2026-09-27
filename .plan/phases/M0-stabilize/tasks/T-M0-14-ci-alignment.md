---
id: T-M0-14
title: "Align CI with the plan (Node pin, then Go removal)"
phase: M0
lane: process
status: review
owner: omp-proc-m0-14
claimed_at: 2026-09-27T00:35:10Z
size: S
priority: normal
depends_on: [T-M0-02]
human_gate: null
touches:
  - ".github/workflows/check.yml"
kpis: []
adrs: []
evidence: []
---

# T-M0-14 — Align CI with the plan (Node pin, then Go removal)

> **Status:** `review` · **Size:** S · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-02](T-M0-02-pin-toolchains.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P0-15](../../P0-front-end/tasks/T-P0-15-legacy-bridge-ts7.md), [T-P4-08](../../P4-drt/tasks/T-P4-08-nightly-ci.md)

## Goal

`.github/workflows/check.yml` uses `node-version-file: .node-version` (not a hard-coded Node 24), runs `pnpm check` exactly as the DoD says, and carries a comment that the Go/TypeScript-clone steps are removed by T-P0-15.

## Why

Review I5: CI runs Node 24 while H-8 pins 22.22.0, and it installs Go and clones microsoft/TypeScript. None of that was in the plan, so CI and the local gates would drift apart.

## Read first

- `.github/workflows/check.yml`
- `.node-version` (T-M0-02)

## Deliverables

- the workflow change

## Instructions

1. Don't enable schedules here (T-P4-08, human gate H-10).

## Acceptance criteria

- [x] `node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/check.yml','utf8'))"` parses
- [x] the workflow references `.node-version`
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Agents can't observe CI runs without a push (H-10). Validate the syntax locally.

## Out of scope

- Nightly jobs (T-P4-08)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T00:57Z · omp-proc-m0-14 · in-progress → review
- Did: `.github/workflows/check.yml` (d47942f) — `actions/setup-node` now uses `node-version-file: .node-version` (H-8 pin, 22.22.0) instead of the hard-coded `node-version: 24`, and a comment above `actions/setup-go` records that T-P0-15 removes the Go toolchain and microsoft/TypeScript-clone steps together with the legacy tsgoparse bridge. No schedules enabled (H-10/T-P4-08). `.node-version` itself already existed (T-M0-02) and is not in this task's `touches`, so it was not modified.
- Acceptance:
  - YAML parses: `node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/check.yml','utf8'))"` → parses clean, exit 0.
  - Workflow references `.node-version`: `grep -n 'node-version-file' .github/workflows/check.yml` → line 25: `node-version-file: .node-version`.
  - `pnpm check` on the branch → exit 0 (check-steps 10/12/14/50/51/60; vitest 56 files / 293 tests passed; `lake build` TsLean + TsLean.Tests OK; `check-lean-axioms: TsLean: 4 source files, 90 declarations, clean`).
  - Plan lint: `node scripts/check-plan.mjs` → `check-plan: 146 tasks valid`, exit 0.
  - Scope: `git diff --stat main...HEAD` → only `.github/workflows/check.yml` and this task file; `TRACKER.md` untouched on the branch (regenerated only on `main` at claim).
- Evidence: branch `tsl/T-M0-14-ci-alignment`, workflow change d47942f, worktree `../tsl-T-M0-14` left in place. No files under `.reports/tsl/` produced (config-only change; nothing to measure).
- Deviations: none. PROTOCOL §7 notes: no behavioural test added — CI YAML cannot execute without a push (H-10), so local syntax validation is the acceptance per the task's Pitfalls; no spec/ changes → no CCR; no Lean/ generated code changed → determinism/axiom gates trivially satisfied (axiom audit ran green inside `pnpm check`).
- Open: none.
- Next: reviewer — re-run the two one-liner acceptance commands and `pnpm check` from a clean checkout of `tsl/T-M0-14-ci-alignment`; the workflow text itself is all that ships. T-M0-EXIT, T-P0-15 and T-P4-08 unblock once this merges.

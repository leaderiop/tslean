---
id: T-M0-12
title: "Plan lint and tracker generator"
phase: M0
lane: process
status: review
owner: codex-b
claimed_at: 2026-09-26T09:32:19+02:00
size: M
priority: normal
depends_on: [T-M0-01, T-M0-13]
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/TRACKER.md"
  - "scripts/check-steps/10-plan-lint.mjs"
kpis: []
adrs: []
evidence: []
---

# T-M0-12 — Plan lint and tracker generator

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md), [T-M0-13](T-M0-13-check-steps.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

`node scripts/check-plan.mjs` validates every task's front matter and the dependency graph, and `--write` regenerates `.plan/TRACKER.md` byte-identically. It runs in `pnpm check`.

## Why

With several agents working in parallel, the tracker is a contention point (R-12). Making it a generated view of the front matter (PROTOCOL §2) removes merge conflicts and stops drift.

## Read first

- [PROTOCOL §2 (schema), §3 (eligibility), §4 (statuses)](../../../PROTOCOL.md)
- the current `.plan/TRACKER.md` (target format)

## Deliverables

- `scripts/check-plan.mjs`: parses front matter (a tiny YAML subset: scalars, `[a, b]` lists, `- item` lists; **js-yaml is already a devDependency**, so use it), validates the schema, id = filename prefix, unique ids, deps exist, **no cycles**, `done` tasks have all deps `done`, claimed/in-progress/review tasks have an `owner`, `needs-human` tasks have a `human_gate`; reserved `ccr:` numbers are unique across tasks and higher than the register's high-water mark at reservation; warns on `touches` overlaps between active tasks; `--write` renders TRACKER.md deterministically
- unit tests (cycle, missing dep, bad status, overlap warning)
- a check-step module (T-M0-13 convention)

## Instructions

1. Phase titles: read from each phase README's h1 (`# <ID> — <title>`), so the tracker and the READMEs can't drift. Match the current TRACKER.md layout exactly, so the first `--write` produces no diff.
2. Sort by phase order `M0,P0,P1,P2,P3,P4,PS,P5,P6,P7,P8`, then numeric id, with `EXIT` last.
3. Exit 1 on errors, 0 with warnings printed.

## Acceptance criteria

- [x] `node scripts/check-plan.mjs` exits 0 on `main`
- [x] `node scripts/check-plan.mjs --write && git diff --exit-code .plan/TRACKER.md` exits 0
- [x] `pnpm vitest run tests/check-plan.test.ts` passes
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep the script dependency-free except js-yaml. It runs in STATIC_PRE before anything else.

## Out of scope

- Changing plan content

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:38Z · codex-b · in-progress → review
- Did: added `scripts/check-plan.mjs` for YAML schema, dependency, CCR reservation and active-touch validation; added deterministic tracker rendering, the `10-plan-lint.mjs` static check step, and five focused tests.
- Acceptance: `node scripts/check-plan.mjs` → exit 0, 146 tasks valid; `node scripts/check-plan.mjs --write && git diff --exit-code .plan/TRACKER.md` → exit 0; `pnpm vitest run tests/check-plan.test.ts` → 1 file / 5 tests passed; `pnpm check` → exit 0, 46 files / 249 tests passed; two consecutive `--write` runs plus `cmp` → exit 0; `git diff --stat main...HEAD` → only the five declared touch paths.
- Evidence: implementation commit `9aae6df`; `.plan/TRACKER.md` is the generated baseline.
- Deviations: none.
- Open: none.
- Next: reviewer should regenerate `.plan/TRACKER.md` after rebasing onto current `main`, then rerun all four acceptance commands before merge.

### 2026-09-26T07:42Z · codex-r · review → approved
- Did: independently reviewed the linter, deterministic tracker renderer, static check-step integration, focused tests, schema/dependency/CCR/overlap behavior, declared scope, and current generated tracker. Rebased onto current `main` and regenerated the tracker so the concurrent T-M0-02 claim and every current status are represented.
- Acceptance: fresh review worktree `node scripts/check-plan.mjs` → exit 0 (`146 tasks valid`); two consecutive `node scripts/check-plan.mjs --write` runs plus byte comparison and `git diff --exit-code .plan/TRACKER.md` → exit 0; `pnpm vitest run tests/check-plan.test.ts` → 1 file / 5 tests passed; `pnpm check` → exit 0 with `check-steps: 1 modules`, plan lint 146 tasks valid, 46 test files / 249 tests passed; `git diff --check main...HEAD` → exit 0; changed paths are exactly the four declared deliverables plus this task file.
- Evidence: reviewed rebased implementation and generated tracker commit `7ebb1a7`; tracker summary during review is todo 139 / claimed 1 / review 1 / done 5, with T-M0-02 claimed by codex-a and T-M0-12 in review.
- Deviations: none.
- Open: none.
- Next: fast-forward merge under the main mutex, mark T-M0-12 done, regenerate the tracker from front matter, commit the final generated state, and remove task/review worktrees.

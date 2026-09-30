---
id: T-PS-13
title: "The spec pass leaves its `.ts-lean-specs-*` directory in the user's project when the process is interrupted"
phase: PS
lane: front
status: claimed
owner: omp-smt-2
claimed_at: 2026-09-30T02:36:00Z
size: S
priority: normal
depends_on: [T-PS-12]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-13 — The spec pass leaves its temporary directory behind on SIGINT/SIGTERM

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-PS-12 review (omp-reviewer, 2026-09-30).

## Goal

An interrupted extraction does not leave `.ts-lean-specs-*` directories in the user's repository root, or the next extraction removes the ones no live process owns.

## Why

`attachSpecAnnotations` creates `<root>/.ts-lean-specs-XXXXXX/` (a generated `tsconfig.json` extending the user's, and `specs.ts`) and removes it in `finally`. `finally` does not run when Node is killed by a signal with the default handler: measured on a 400-function annotated project, SIGINT and SIGTERM sent while the pass ran each left the directory behind (`.ts-lean-specs-XAgOXD/{specs.ts,tsconfig.json}`). A leftover does not change later extractions (it is a dot-directory, which TypeScript's include globs skip; verified: identical output with and without it), but it is an untracked file in the user's tree that the tool created (it shows up in `git status`, and a user who adds the directory to a commit ships it).

## Instructions

1. Choose one: (a) create the directory under `os.tmpdir()` if the spec wrappers need nothing from the root (they import nothing; check `extends` with an absolute path and `@types` resolution), or (b) keep it under the root and, while the pass runs, install `SIGINT`/`SIGTERM` handlers that remove it and re-raise the signal (removed afterwards), plus a stale-directory sweep (a directory whose owner pid, recorded inside it, is not alive).
2. Test: spawn an extraction of an annotated project, kill it with SIGINT and SIGTERM once the directory exists, assert nothing remains (or that the next run removes it).

## Acceptance criteria

- [ ] SIGINT and SIGTERM mid-pass leave no `.ts-lean-specs-*` directory (or the next run sweeps it), by test
- [ ] extraction output unchanged (goldens byte-identical)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

---
id: T-P6-373
title: "Turn the layers of the front end and the translator into packages"
phase: P6
lane: process
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-371, T-P6-372]
human_gate: null
touches:
  - "packages/**"
  - "pnpm-workspace.yaml"
  - "package.json"
  - "tsconfig.json"
  - "vitest.config.ts"
  - "tests/import-layers.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-373 — Turn the layers of the front end and the translator into packages

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
Each layer has its own `package.json`, its own tests and only the dependencies its layer allows.

## Why
A build tool and a cache see packages, not folders.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Start with the memo: which layers become packages, judged by what each saves in the replay of the last 100 merges. A package that saves nothing is not made.
2. Move files with `git mv`, tests with their code.
3. Do it in a quiet hour: it touches everybody. The orchestrator stops new claims in the package being moved.

## Acceptance criteria
- [ ] The replay before and after is in the handoff
- [ ] No behaviour change: the byte comparison of the splits
- [ ] Every test file still belongs to exactly one project
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T12:17Z · obj-O2 · todo → dropped
- Decided by the coordinator on this memo (instruction 1: "a package that saves nothing is not made"). No code was written, and the task was never claimed.
- Why: layers as packages save no test time beside the results per test file (T-P6-375). A key by package is the same key, coarser, so it can never ask for less.
- Measured: the 418 landings on main since 2026-12-01, replayed against the files that each of 860 test files read (records of T-P6-375, measured at 9a0308ee4; 10,374 s of test time). A change in a file that was split since is matched to today's modules by its declaration (25 of about 6,400 not found). Share of the test time a landing asks for:

  | Rerun rule | Median, all | Mean, all | Mean, the 302 that change `src` |
  |---|---|---|---|
  | whole suite per package, today | 99 % | 97.9 % | 98.9 % |
  | whole suite per package, 17 layers as packages | 96 % | 95.4 % | 97.2 % |
  | per test file, by today's packages | 63 % | 58.6 % | 72.5 % |
  | per test file, by layers | 62 % | 58.1 % | 71.8 % |
  | per test file, by the files it read (T-P6-375) | 62 % | 57.0 % | 70.3 % |

- The cause: tests enter at the top. Of 260 test files that read the front end and not the translator, the middle one reads 119 of its 123 modules; 2.1 % of the test time is in files that read less than half of it.
- The rest that could speak for it: the check-steps start the CLI, which loads every layer; the type check of everything takes 3.4 s; the import rules are held by the layer tests (T-P6-371, T-P6-372).
- The cost it would have had: about 255 source files, 567 test files with a relative import of them, 581 lines that name a path, 137 open tasks.
- Limits: the replay says what a landing would rerun in today's tree, not what was rerun. Changes of the environment and of `vitest.config.ts` are not in it.
- Next: T-P6-377 does not wait for this task any more, and is judged by this table.

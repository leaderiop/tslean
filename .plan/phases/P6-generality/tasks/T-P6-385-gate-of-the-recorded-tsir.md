---
id: T-P6-385
title: "The gate before a merge is one command"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-27T12:00Z
size: M
priority: critical-path
depends_on: [T-P6-363, T-P6-376]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
  - "vitest.config.ts"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-plan.mjs"
  - "tests/gate.test.ts"
  - "tests/check-plan.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-385 — The gate before a merge is one command

> **Filed 2026-12-26 by wf198-impl-T-P6-363.** T-P6-363 needs these lines and could not write them: T-P6-376 held both files (PROTOCOL §6.3 (c)).

## Goal
`node scripts/gate.mjs` picks and runs the checks a merge waits for, and `node scripts/gate.mjs --merge` merges only what they judged. A change that would turn `main` red by a known rule is seen before its merge, not by the sentinel after it.

## Why
`tests/recorded-tsir-fresh.test.ts` runs in every full check, so a stale recording is never silent for long. But no rule of the gate before a merge names it, so a front-end task can turn `main` red.

That was one rule of many: PROTOCOL §9.2 rule 3 has grown to a page of prose that each reviewer turns into commands by hand. `main` was red after rules nobody had listed, and T-P6-360 was merged after `main` had moved, without the reruns ([OBJECTIVES.md](../../../OBJECTIVES.md), O3, Found on the way).

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), decision 2
- the header of `scripts/record-tsir.mjs`

## Instructions
1. PROTOCOL §9.2 rule 3: a diff that touches `packages/front`, `packages/tsir`, or the TypeScript version (`pnpm-lock.yaml`) also runs `npx vitest run tests/recorded-tsir-fresh.test.ts`; stale recordings are made again with `node scripts/record-tsir.mjs --all`, and the handoff says what changed in them. After a rebase the script runs again.
2. PROTOCOL §7, generator map: a row for `node scripts/record-tsir.mjs --check` (reads the programs of the tests, `packages/front/src`, `packages/tsir/src`, TypeScript; also run by `tests/recorded-tsir-fresh.test.ts`), and the line "what you changed" for `packages/front/src` and `packages/tsir/src`.
3. `vitest.config.ts`: put `tests/recorded-tsir-fresh.test.ts` in `LONGEST_FIRST` when it takes about a minute (54 s for 345 recordings at a load of 64; seconds with the first three).
4. `scripts/lib/gate-rules.mjs`: one table, a row per check: which changed paths ask for it, which can change its result, its command, its reason. A path that no row knows asks for every check. The guards and the tests that read the source of every package run always.
5. `scripts/gate.mjs`: reads the diff to `main`, runs the cheap checks first and stops at a red one, then the others side by side through the queue of `scripts/heavy.mjs`. It keeps the tree and the result of each check; a second call runs only the checks whose result the changes since then can affect.
6. `scripts/gate.mjs --merge`: the merge and both trackers under the §5 lock. It refuses when `main` has gained anything but `.plan/` and `.tasks/` changes, when a check is missing, red or older than a change it reads, and when the status of the task is not `done`.
7. The table is tested against the merges since 2026-12-24 and the red checks of the sentinel. PROTOCOL §9.2 rule 3 becomes a few sentences that name the command.

## Acceptance criteria
- [ ] `npx vitest run tests/gate.test.ts` exits 0; it holds one row per red check of the sentinel since 2026-12-24 that a rule can catch, and one per refusal of `--merge`
- [ ] `npx vitest run tests/check-plan.test.ts` exits 0 after the edit of PROTOCOL
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Any change of what is accepted, refused, emitted or reported.
- Which test files of a suite run (T-P6-375), `scripts/run-check.mjs`, `scripts/heavy.mjs` and the sentinel: the gate calls them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T23:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- Instruction 1 is done, by a plan commit, because its absence turned `main` red (718587e1f). It also names a diff of the recordings themselves. Instructions 2 (generator map) and 3 (`vitest.config.ts`) are left; `--check` takes 58 s for 383 recordings.

### 2026-12-27T12:00Z · obj-O3 · plan amendment (PROTOCOL §6.3), claimed
- Widened from naming one check to the whole gate as one command (slice of O3, asked for by the orchestrator): instructions 4 to 7, the touches `scripts/gate.mjs`, `scripts/lib/gate-rules.mjs` and `tests/gate.test.ts`, size M. Instructions 2 and 3 stay.

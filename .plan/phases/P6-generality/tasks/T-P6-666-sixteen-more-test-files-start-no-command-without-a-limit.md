---
id: T-P6-666
title: "Sixteen more test files start no command without a limit"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T22:51Z
size: S
priority: normal
depends_on: [T-P6-507]
human_gate: null
touches:
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "packages/smt/test/solver-memory.test.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/gate-main-moved.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/spec-changes.test.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-666 — Sixteen more test files start no command without a limit

> **Filed 2026-12-29T22:51Z under PROTOCOL §16** (O3) by obj-O7-rev-421, a slice of T-P6-495: the files that no open task holds.

## Goal
`LEFT` in `tests/blocking-calls-guard.test.ts` has 38 calls in 11 files, and no longer 61 in 27.

## Why
A command that hangs holds the whole run for good. The rest of T-P6-495 waits for files of others; these need not.

## Instructions
1. As T-P6-495 says: `runCommand` or `outputOf` of `tests/support/run-command.mjs`, and `chmodSync` for `chmod`. A converted row still refuses what it refused before.
2. `running` in `packages/cli/test/helper-ends.test.ts`: a `ps` that was killed or not started is no answer.

## Acceptance criteria
- [x] The 16 files are off `LEFT`, and no number is raised
- [x] A `ps` that is killed at its limit does not count as "not running"
- [x] Every changed test file was run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:20Z · obj-O7-rev-421 · claimed → review
- **Did:** 23 calls in 16 files have a limit now. `chmod` is `chmodSync`; the others go through `runCommand`, or through `outputOf` where the row wants exit code 0. `LEFT` has 38 calls in 11 files.
- **`ps` in `helper-ends.test.ts`:** exit code 1 says that there is no such process. A `ps` that was killed at its limit or not started throws.
- **Stricter than before:** two calls of `git rebase` in `gate-main-moved` and `gate-merge` ignored their exit code, and have to end with 0 now.
- **Tests:** the 18 changed files, 426 passed, none failed.
- **Flake seen:** `helper-ends.test.ts`, "says so after 10 s, with the process that holds the lock", was red once in a run with three workers beside two gates, and green alone and in the whole run after it. I did not find out why: I ended that run before it printed the reason. This branch changes only `running` in that file, which the row does not call.
- **Not run:** `pnpm check`.

### 2026-12-30T01:26Z · obj-O1-rev-430 · review → done (head c8094043c)
- **Did:** read the whole diff of the 18 files, the helper `tests/support/run-command.mjs` and the handoff. No code changed by me.
- **Acceptance:** the first three hold. Whole suites: in the gate. `pnpm check` is left to the sentinel (PROTOCOL §9.2).
- **Tree:** c8094043c on 97d6e155f, clean but for `.reports/tsl/smt/`.
- **Probes:** by reading. `nodeLoad` gave `null` for a command that was killed, and throws now; its rows ask for 0, for 3 or for a `ReferenceError` in the text, so none can turn green by a kill. `running` answers "not running" for each exit code of `ps` but 0, and a `ps` that is killed or not started throws. The two `git rebase` stop at `break` with exit code 0, which the green rows show. `container-reads` asks for exit code 0 now, and did not before.
- **Mutants:** none planted.
- **Commands:** nine test files together, 312 passed: `helper-ends`, `gate-main-moved`, `gate-merge`, `blocking-calls-guard`, `constant-calls-function`, `constant-initialiser-16`, `spec-changes`, `container-reads`, `program-config`. The static steps of the gate passed.
- **By the author, not repeated by me:** the 18 changed files, 426 tests; `check-test-types`.
- **Not run by me:** the other ten changed files; `pnpm check`.
- **Limits:** the row of `helper-ends` that the author saw red once under load was green here. The branch does not change what it calls, and why it was red is not known.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and a rebase that `git range-diff` shows as equal.

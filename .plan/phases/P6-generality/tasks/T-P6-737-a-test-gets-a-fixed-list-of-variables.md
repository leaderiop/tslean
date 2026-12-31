---
id: T-P6-737
title: "A test gets a fixed list of variables, so a stray one neither reaches it nor ends its records"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T21:36Z
size: M
priority: critical-path
depends_on: [T-P6-723]
human_gate: null
touches:
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/test-record.mjs"
  - "packages/cli/src/lean/build-lock.ts"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/test-variables.mjs"
  - "scripts/gate.mjs"
  - "scripts/heavy.mjs"
  - "tests/test-variables.test.ts"
  - "tests/test-record.test.ts"
  - "tests/made-record.test.ts"
  - "tests/source-rows-guard.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/memory-scope.test.ts"
  - "tests/run-command.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/reuse-repository.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-737 — A test gets a fixed list of variables

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. It ends all records, so it lands in one round with T-P6-717, 718, 720 and 723.

## Goal
Two runs of a test have the same key when nothing differs but the shell or the session that started them. The key stays right: what is not in it does not reach the test.

## Why
Today every variable that is not on a list of exceptions is handed on and is a part of every key. On 2026-12-30 the shell of a landing place exported `MERGE=--merge`. Its gate then ran 80 test files of `translate` and reused one, although over 200 of them were green at the same code in the same worktree.

## Scope
1. A test gets these variables and no others: `HOME`, `USER`, `LOGNAME`, `LANG`, `LC_*`, `TZ`, `SHELL`, `TERM`, `PATH`, those of nvm and of Node, and those that our own sources read by name. Alone, and in vitest.
2. Of `PATH` a run gets only the folders that hold a program that the tests start, each once, in the order given. The folder `~/.claude/rm-guard/<id>` belongs to a guard of the session: the run keeps it, and the key holds it without its id.
3. A test over the sources finds each variable that one of them reads and that no list names.
4. The log names what differs inside a shared part: the variable, the script, the tool. When a record exists with the same inputs and only shared parts differ, the suite says so in one line, and the gate repeats it.

## Acceptance
- [ ] Rows: a stray variable changes no key and reaches no test, alone and in vitest; a listed one does both; a folder of a session in `PATH` changes no key; the line of the suite and of the gate with the name that differs
- [ ] The scan of the sources is red for a new name in a source
- [ ] `pnpm check` exits 0

**2026-12-30, a091-successor-2: two additions on the coordinator's order.** (1) `whyNoRecord` compares with the newest record that was made with this machine part and this environment. In main's check of ed19a8663 it said "the machine changed" for 59 files, and only the time zone was another one: runs by hand set `TZ=UTC`. For 61 files (375 s of test time) such a record differs in machine and environment alone. (2) `build-lock.ts` asks `ls -ln`, not `ls -l`: the names of the owners come from the user database, and that connection took the key of `verify-shipped-build` at 22:15.

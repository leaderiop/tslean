---
id: T-P6-737
title: "A test gets a fixed list of variables, so a stray one neither reaches it nor ends its records"
phase: P6
lane: process
status: done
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

### 2026-12-31T01:11Z · a091-successor-2 · claimed → review
- Did: `record-key.mjs` holds the lists: a test gets the variables on them and no others, alone and in vitest; of `PATH` only the folders with a program that the tests start; the guard folder of a session counts by what it holds, not by its name. `test-variables.mjs` (new) finds the variables that our sources read. `whyNoRecord` and the line of the suite, which `gate.mjs` repeats, name what alone differs. A run that did it again and has not ended green is named before any other reason. `build-lock.ts` asks `ls -ln`, so no user database is asked.
- Acceptance: on 2b09f0643: `node scripts/gate.mjs --only static-steps` exit 0; `--only source-readers` exit 0; 11 test files that count or list what changed, 224 of 224: made-record, gate-table, gate-again, run-command, test-reuse-commands, test-reuse-modules, test-reuse-answers, gates-on-the-repository, vitest-projects, test-variables, source-rows-guard. On bc8d4335b, which differs in `made-record.test.ts` alone: 579 of 579 in test-record, declared-inputs, test-reuse, test-reuse-changes, test-reuse-during, noted-extractions, heavy-killed, memory-scope. `pnpm check` deferred to the sentinel (§9.2).
- Not run here: the rest of the named files: run by place 2 on the join (the coordinator's order). These are 29: packages/drt/test/worker-isolation.test.ts, packages/front/test/front-hygiene.test.ts, affected-tests, blocking-calls-guard, ci-scope, front-doors, gate-landed-before, gate-main-moved, gate-merge, gate-readers, gate-stages, gate-together-made, gate-together, gate, handed-over, heavy-queue, import-reader, kept-results, mutation-equivalents, noted-extractions-traced, required-tools, run-check-known-failures, run-generators, same-installation, shadow-extractions, suite-record, temporary-room, tests-of-packages, ts-canary-modules-guard. `kept-results` was red on bc8d4335b in two rows, and is so on 19a66058d without this task: T-P6-718 makes them red and has repaired them in d261eaeb3, which is not below this head. `check-gate-readers` was green on 859738d39, before the join, and not run since. The test files that reach a changed one only through another script are left to the gate, and the tests of the mutation runner do not run in this profile (D-21).
- Tree: base 9c2cc5e3c, that is T-P6-717, 718, 720 and 723 on main 4e7c66ca2. Two places of `test-record.mjs` were merged with T-P6-718 and T-P6-720: the list of the scripts in the shared part holds `extraction-recorder.mjs`, and `whyNoRecord` asks `isUnmarked`. `made-record.test.ts` of T-P6-718 had a row about a variable that no list names. The kept answer of a generator holds the variables that the generator gets, and no other; two rows say so now.
- Baseline-only: no
- Probes: none. The user has allowed no deliberate faults for this task.
- Regenerated artifacts: unchanged. Step 86-drt-mutation-fresh was green on 9cda540dc, an earlier head on T-P6-723, and was not run again.
- Flakes: none
- Evidence: 2b09f0643
- Deviations: 1. A row of this task imported `build-lock.ts` past the doors of its module; step 82 was red for it on the head before it. 568f173f3 repairs it: the row reads the text, and `source-rows-guard.test.ts` says why it runs in no first check.
- Open: 1. The guard folder's modification time moves (175 stamps in 56,433 looks over ten minutes); the list, the mode and the content of `rm` in it stayed the same. 2. In main's check of ed19a8663 the log said "the machine changed" for 59 files, where only the time zone was another one; 61 files (375 s) had such a record. 3. Limit of `whyNoRecord`: marks are kept once for each list, in `<list>.json`. A later run in another time zone with the same looks overwrites them, and the log then says "its newest record is of a run with another time zone". That is true, and it decides nothing. 4. A guard folder without a program still gives another key than a PATH without the folder (the reviewer's remark, no condition).
- Next: this ends all records, so it lands in one round with T-P6-717, 718, 720 and 723.

### 2026-12-31T01:15Z · obj-O1-rev-262 · review → done
- Reviewed: 4b4e09470 on `tsl/T-P6-737-round`, code 2b09f0643, on T-P6-717, 718, 720 and 723. **Approved.** No code of mine is on the branch.
- **The rule:** a test gets a fixed list of variables, alone, in vitest and as a generator, and the key holds the values of the same list. So a variable that no list names can neither change a test nor end its record. `test-variables.test.ts` finds a variable that our sources read and no list has.
- **The two places merged with T-P6-718 and T-P6-720** in `scripts/lib/test-record.mjs`: the list `scripts` of the shared part holds all ten files and `record-key.mjs`. `whyNoRecord` asks for the mark first, the mark of the whole file too. A run without a key that began before the file was dropped had got another reason; a row holds the order now.
- **2b09f0643**, in `made-record.test.ts` only: `runRecorded` starts the generator with the list that its key holds, so a stray variable ends no kept answer, and one row shows that the generator does not get it.
- **Ran by me on 4b4e09470:** the rows that name this task or T-P6-718, the variables, or the weight of a run, in test-record, made-record, test-variables and memory-scope: 54 of 54 green; `static-steps` and `source-readers` exit 0.
- **On an earlier head** (859738d39, before the merge with T-P6-718 and 720): ten test files, 791 of 793. The two red rows are in `memory-scope.test.ts`; the packages of my worktree were not those of a fresh installation, and `run-check` refused. Both are green on 4b4e09470 with fresh packages.
- **Not run by me:** `guards`, `source-rows` and the long test files. By the coordinator's order the named test files run once at landing place 2, on the join of the round before its gate, and the rest in the gate. A red one there reopens the task.
- **The guard folder of the session was not written to.** The rows use a folder of the same form in a place of their own.
- **For the landing:** the change ends all records, and it is in the key of every `drt-mutation` result; the run of all 717 on `main` comes after it.
- Whole suites: in the gate.
- **Landed 2026-12-31 in 9a7ca4eec, in one gate with T-P6-717,** although both change files that no rule of the gate knows and §9.2 lets the second such branch land alone. Decision of the coordinator, for this landing only: that rule is there to lay a red on one task, and this exact code had been judged whole (37 checks green on ef4c660ca; the landed tree differs from it only in the plan and in two generated lines of `spec/CHANGES.md`). The chain is linear, all eight tasks were `done`, and the touches were checked layer by layer. A later red on `main` is laid on one of the eight by their layers in the chain, not by the gate. [obj-landing-2]

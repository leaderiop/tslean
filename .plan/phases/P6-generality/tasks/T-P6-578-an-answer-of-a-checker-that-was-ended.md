---
id: T-P6-578
title: "An answer of a TypeScript process that was ended from outside is no answer"
phase: P6
lane: front
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T23:50Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/index.ts"
  - "packages/front/test/ended-checker.test.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/ended-checker.test.ts"
  - "docs/cli.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-578 — An answer of a TypeScript process that was ended from outside is no answer

> **Filed 2026-12-28T23:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
When the TypeScript process is ended from outside, the whole run ends with a plain sentence and an exit code that is no verdict. No result, no store and no record holds an answer that it gave after that.

## Why
Shown on TypeScript 7.0.2: a process that gets SIGTERM while it works out the type errors of a program still answers, as if all were well. In 5 of 7 tries the one real error was missing and 16 to 20 were there that do not exist. The next question failed ("Unexpected EOF"). `contain` in `tsapi.ts` takes a failed question for a panic of the checker, so an ended process can read as "nothing there" too.

**No false result comes out of `verify`** (shown after the filing; so the priority is normal and T-P6-316 does not wait). The server looks for its end mark before it reads a question, so at most one answer after the mark is wrong, and it is the last. When we close a program, the client asks a last question itself, `release`; in an ended process that fails and stops the run. That is luck: nothing of ours says so, the sentence is "project refused: EPIPE", and the kept process of the tests does not close after a program.

When we close the process ourselves, no question is open: the client waits for each answer. The lines "context canceled" in the logs come from there.

## Instructions
1. **Prove the base first.** What the process still answers after the signal: many moments, every kind of question the front end asks, SIGTERM, SIGINT and SIGHUP. If a second wrong answer can follow the first, one question at the end is not enough.
2. After the last real answer of each program, and before anything of it is written, cached, noted or recorded, one question whose answer is compared by its content.
3. If it fails, the run fails: "the TypeScript process was ended from outside; run it again". Never a refused declaration, never a panic of one declaration.
4. Every other place that starts TypeScript is named, also when it is safe.
5. A test signals only the child it started, through its handle.
6. The cost for one program is measured.

## Acceptance criteria
- [ ] The table of instruction 1 is in the handoff, with the version of TypeScript
- [ ] A row that ends the process at the last question that can matter: red before, the plain sentence after
- [ ] A row for each store: nothing of such a run is in it
- [ ] `verify` says that the TypeScript process was ended from outside, with an exit code that is no verdict on the project, and writes no report
- [ ] A row that turns red when a later TypeScript drops `release`, or answers after its end mark in another way
- [ ] The kept process of the tests is asked too, before a result can become a record
- [ ] The list of instruction 4
- [ ] The cost
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

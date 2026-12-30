---
id: T-P6-718
title: "The gate keeps the answer of a generator by the content of what it reads"
phase: P6
lane: process
status: review
owner: obj-O7
claimed_at: 2026-12-30T19:27Z
size: S
priority: normal
depends_on: ["T-P6-738"]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/made-record.mjs"
  - "tests/made-record.test.ts"
  - "tests/kept-results.test.ts"
  - "tests/test-record.test.ts"
  - ".github/workflows/check.yml"
  - ".harness/03-spec-validation/README.md"
  - "scripts/make-recorded.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-718 — The answer of a generator is kept by the content of what it reads

> **Filed 2026-12-30T18:06Z under PROTOCOL §16** (O3) by landing-2, on the coordinator's order.

## Goal
A generator that was asked about a layer once is not asked again while nothing that it reads has changed: not at a second start of the gate, and not after a run ahead.

## Why
On 2026-12-30 the round of nine tasks (T-P6-597 to T-P6-709) was refused at 18:53 for four recordings that stood one layer too high. Before the next start the generators ran outside the gate for two layers, T-P6-311 (236 s) and T-P6-556 (459 s, of which 236 s in the queue). The gate that began at 19:04 could use none of it.

## What is there (T-P6-509)
`scripts/gate-together.mjs` keeps the answers of the makers in `makers.kept`, and says "not run, it has been asked on the same tree". Three things limit it:
1. An answer holds only for a tree that differs in the plan alone. A changed test or document asks every generator of the layer again.
2. The file is in the git directory of one worktree. The other landing place and a second worktree do not see it.
3. `scripts/run-generators.mjs` neither writes answers nor reads them.

## Scope
1. The key of an answer is the content of what the generator reads, with what the key has now: the command, Node, the installed packages, our variables.
2. `run-generators.mjs` and the gate use the same answers, in every worktree of the repository.
3. An answer holds the files that the generator wrote, so that they can be put back.

4. The checks that need only records and tables, `gate-readers` first, are asked before the generators. On 2026-12-30 it was red at 19:15, after eight minutes of generators, for a row that was missing from the start.

## What applies
- **A wrong answer is a false green.** `reads` in `MAKERS` was written to choose generators, and nobody has shown that it is complete; the row of `docs/unsupported-features.md` has none. Before it becomes a key, it is held against what each generator really opens, its own scripts and imports too. Where that cannot be shown, the key stays the whole tree.
- A generator that failed leaves no answer, and neither does one whose inputs changed while it ran.
- Two processes can write at once: no answer is lost or half written.
- No check of the gate is left out because of an answer. Only the generator is.

## Acceptance criteria
- [x] A row: a layer that `run-generators.mjs` has been through, in another worktree, runs no generator in the gate.
- [x] A row: a change of a file that the generator does not read keeps the answer; a change of one that it reads, of its script or of an import of it ends it.
- [x] A row that is red when a generator opens a file that its key does not have.
- [x] A row: a failed run and a run with inputs that changed on the way leave no answer.
- [x] A row: a test that no row of the tables runs turns the gate red before a generator has begun.
- [ ] The time of the generators at a second start of one real round, before and after, in the log.

## Log

### 2026-12-30T21:00Z · obj-O7 · claimed → review
**What it does**
- `scripts/lib/made-record.mjs` keeps one answer for a generator: it moved nothing. The key is what a run of it really looked at, by the tracer of the test records, with every file and folder that `writes` names, Node, Lean, the installed packages and the environment. `gate-together.mjs` and `run-generators.mjs` ask and write the same answers, in every worktree. When all generators asked for are known, `run-generators.mjs` takes no place in the queue.
- No answer is kept after a red run (it also ends the older ones), when any file moved, when an input changed during the run, or when the run can have no key. A wrong bookkeeping never changes the exit code of a generator.
- `reads` of `MAKERS` is no part of the key. Held against the trace it is not complete: the goldens read 143 files of `packages/translate/src` that it does not name, and `record-tsir` reads 231 test files.
- `gate-together.mjs` asks the `early` checks (`gate-readers`) before the first generator and stops there when one is red. Not with `--go-on`, where the layers are placed one by one.

**Differs from the scope, on the coordinator's order of 2026-12-30**
- Scope 3 is not done: an answer that holds the written files is not kept; a generator that moved a file is asked again. The older answers for the same tree in the same worktree (`makers.kept`) stay, and they do hold them.

**Always asked again**: the digest (it reads the load of the machine and the network state) and the tests of tsir (they list processes). They have no key by the rules of the test records.

**Measured, at low weight beside other runs**
- `run-generators.mjs` for the changes since 97f1409da~1: four generators, 384 s (349 s of it `record-tsir --all`). Again in the same worktree: 2 s. In another worktree with one more file that nobody reads: 4 s.
- With these real answers, one line added and taken back: `packages/front/src/extract.ts` ends all four; `packages/translate/src/program.ts` all but `record-tsir`; `packages/cli/test/cast-assumption-report.test.ts` and `scripts/record-tsir.mjs` only `record-tsir`; `docs/unsupported-features.md` only its generator; `.plan/TRACKER.md` none.
- Before, from the logs: the start of 19:19:27 on 2026-12-30 took 10 min 52 s to its first check, with five runs of `record-tsir --all` (522 s, 45 min of processor time) whose content had all been asked at 19:04. The run ahead of round 3 at 21:20:46 had three of them, 271 s.
- **Open:** the generators of round 3, layer by layer, twice. It waits in the queue behind the landing, and the figures follow here.

**Mistakes made on purpose**, twelve, each red at its own row: the written files or folders not in the key; a file that another process read left out; an answer kept though files moved, though an input changed, though it cannot have a key; an older answer left after a red run; the row of the table not in the name; the gate or `run-generators` asks no answer; the gate writes none; the records not asked first.

**Run, green:** static-steps and source-readers of the gate; types of the tests; the four changed test files with their records (91 rows); `check-gate-readers` over all 1,224 records; `affected-tests.mjs --run` (exception (a), 35 files). **Not run:** 25 test files that reach a changed script only through another one, a whole `gate-together` with real branches, the full check.

**For the landing:** `test-record.mjs` exports one more function, and its text is in the key of each test record, so all of them end once. T-P6-720 does the same and T-P6-717 ends them too: they belong in one round.

Two comments that said "task files alone" are corrected for T-P6-724, on the coordinator's word.

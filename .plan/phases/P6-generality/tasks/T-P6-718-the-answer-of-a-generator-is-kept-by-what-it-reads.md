---
id: T-P6-718
title: "The gate keeps the answer of a generator by the content of what it reads"
phase: P6
lane: process
status: claimed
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
- [ ] A row: a layer that `run-generators.mjs` has been through, in another worktree, runs no generator in the gate.
- [ ] A row: a change of a file that the generator does not read keeps the answer; a change of one that it reads, of its script or of an import of it ends it.
- [ ] A row that is red when a generator opens a file that its key does not have.
- [ ] A row: a failed run and a run with inputs that changed on the way leave no answer.
- [ ] A row: a test that no row of the tables runs turns the gate red before a generator has begun.
- [ ] The time of the generators at a second start of one real round, before and after, in the log.

## Log

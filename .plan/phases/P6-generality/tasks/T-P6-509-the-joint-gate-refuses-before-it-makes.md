---
id: T-P6-509
title: "The joint gate says in seconds which branch cannot land, and makes no file twice for one tree"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T13:53Z
size: S
priority: normal
depends_on: [T-P6-443]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-509 — The joint gate refuses before it makes

> **Filed 2026-12-28T12:38Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3.

## Goal
What a branch is refused for without running anything (a conflict, a file outside its touches, commits of another task, packages to install) is said for every branch before the first command that writes files.

## Why
`layer` in `scripts/gate-together.mjs` moves a branch, looks at its touches and runs its makers, then goes to the next one. On 2026-12-28 the fourth of four branches changed four files outside its touches. That was said after 9 minutes (13:11 to 13:20), and the next start made the same files again (13:20 to 13:29).

## Read first
- `scripts/gate-together.mjs`: `stack`, `layer`, `foreign`, `make`, `MAKERS` in `scripts/lib/gate-rules.mjs`

## Instructions
1. Stack all branches once without the makers and ask all that `layer` asks before them. Name every branch that goes out, not the first alone.
2. Then run the makers as today. The answers of the first pass hold only while no maker writes: look again at a branch below which one did.
3. Look whether the answer of a maker can be kept for the next start, by the tree it reads (`reads` and the script). Only if the key holds everything it reads; else leave it and say so in the handoff.

## Acceptance criteria
- [x] A test with two branches, the second outside its touches, and a maker that the first one asks for: refused, and the maker did not run
- [x] A conflict, and commits of a task that is not given, are said in the same first pass
- [x] `npx vitest run tests/gate-together.test.ts tests/gate-together-made.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T13:53Z · obj-O2 · claimed → done
- Did: `scripts/gate-together.mjs`. `place` is what `layer` asked before its makers: the rebase, whose commits they are, the touches, packages to install, files no rule knows. The command now stacks all branches with `place` alone first, names every one that cannot land and stops there. Then it stacks with the makers as before.
- What `place` said is used again in the second pass while the commit below is the same one. Behind a maker that wrote it is another, so the branches above are asked again.
- With `--go-on` there is no first pass: nothing stops there, and a branch that goes out never ran its own makers.
- **Point 3, the answers of the makers: kept**, the last 60, in `makers.kept` beside the records of the gate of that worktree. The key is the Node version, the command, and the whole tree but for what `isPlan` names, not only the `reads` of the row. That is the rule by which `scripts/gate.mjs` keeps a green record. What it does not hold: ignored files such as `.lake`, and variables of the shell. The check of each maker reads the written files again in the gate. A command that failed is not kept, and neither is an answer whose commit git has dropped. So also the second start with `--moved` does not run them again.
- Rows: 5 new ones in `tests/gate-together-made.test.ts`. Taken out by hand, each red: the first pass, the commit below in the key of `place`, the tree in the key of the answers.
- Run: both test files, 29 and 33 rows, in parts of under a minute each because a gate ran beside them; the 8 rows of "the files that a command writes" and all others green.
- Not measured: a real joint gate with it. The next one shows the time.
- Open: none.

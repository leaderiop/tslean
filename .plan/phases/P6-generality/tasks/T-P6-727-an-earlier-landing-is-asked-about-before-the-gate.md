---
id: T-P6-727
title: "Whether an earlier landing is still whole is asked before the gate runs, and what the round itself takes away stands apart from what main has lost"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T22:35Z
size: S
priority: critical-path
depends_on: [T-P6-723]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "tests/gate-landed-before.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
  - ".plan/LANDED-BEFORE.md"
  - ".plan/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-727 — An earlier landing is asked about before the gate runs

> **Filed 2026-12-30T20:04Z under PROTOCOL §16** (O7) on the coordinator's order. obj-O7-rev-421 takes it after T-P6-723.

## Goal
No green gate is refused at the merge for a question that git could have answered before it, and the answer shows at once what the round itself takes away.

## Why
On 2026-12-30 the gate of landing place 1 was green at 21:02:33 after 15 minutes, and the merge was refused at 21:02:39: "landed before, and what would land now does not have all of it", for T-P6-444 (b013168df), T-P6-703 (a8f763bcc) and T-P6-701 (0f7959f19). The end of `/home/yopu/Project/Perso/tsl-landing-1/.tmp/together-204756.log` has the list.

- `scripts/gate.mjs` asks in `merge` only (`requireLandings`), so after every check. `scripts/gate-together.mjs` asks in `placeNow`, when it puts the branches on top of each other, before their checks.
- The list has 55 lines that name a file, for 26 files. Six of them name "this branch". The others name commits that are on main already. The two kinds stand mixed.

## Read first
- `goneLandings` and `changedSince` in `scripts/lib/gate-rebase.mjs`; `requireLandings` and `judge` in `scripts/gate.mjs`; `tests/gate-landed-before.test.ts`.

## What the guard was made for (T-P6-437)
A loss that is on main already. Somebody takes a landing back there; the branch that goes on from it lies after the merge base, so no rebase brings the landing again, and the follow-up lands without it. So "it is gone on main" is not by itself a reason to ask nothing. Rows that stand for it today:
- main took the landing back by `git revert`, or by hand among other changes;
- another task's rebase lost the landing. The comment of the row says that nothing tells this from a change that was meant.

## Scope
1. `gate.mjs` asks before the first check, also when it only judges. A refusal there names the `--without` that answers it, as now.
2. At the merge it asks again only when main or the tree has changed since, and only about what is new. An answer counts for the landing, the files and the commits that it was given for, not for later ones.
3. The output has two parts: first what this round takes away, then what main has lost already, with the commit.
4. What main has lost already raises no question only where git can prove that nothing was lost by mistake. Where it cannot, the gate asks (fail closed).

## Decided (2026-12-30T20:04Z, coordinator)
A loss on main stays a question, also when a later landed task changed the lines: it fails closed, is asked at the start, and stands apart from what the round itself takes away. Letting it through by the name of the commit would let the loss of T-P6-437 through.

So that nobody answers it by habit:
5. An answer is written down once, with its reason, for the earlier landing and the later change that touched it. It is not asked again until one of the two changes. Both landing places read the same answers.
6. An answer without a reason does not count. The gate never writes one by itself. An answer that cannot be read counts as none.

## Acceptance criteria
- [ ] First, before the change: rows for a real loss (a revert on main, a loss by hand, a rebase of another task that lost it, a loss in the round itself) are refused, and they still are after it.
- [ ] A row: the question comes before any check has run.
- [ ] A row: main loses the landing while the checks run; the merge is refused.
- [ ] A row: an answer that was given at the start is not asked for again at the merge, and does not cover a loss that came later.
- [ ] Rows: a written answer with its reason is not asked for again, also by the next round; it is asked for again when a further change touches the landing, or when the landing is another; without a reason, or unreadable, it does not count.
- [ ] A row: a written answer about main does not cover what the round itself takes away.
- [ ] A row: what the round takes away stands first, apart from what main had lost.
- [ ] The case of 2026-12-30, replayed in a worktree of its own without its checks: the time until the answer, and how many lines are left in each part.

### 2026-12-30T22:35Z · obj-O7-rev-421 · todo → in-progress
- Written on top of T-P6-723, branch tsl/T-P6-727. The written answers get a file of their own, .plan/LANDED-BEFORE.md.

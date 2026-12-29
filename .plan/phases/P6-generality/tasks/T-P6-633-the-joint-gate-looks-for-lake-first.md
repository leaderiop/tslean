---
id: T-P6-633
title: "the gate for several branches says that lake or z3 is missing before it stacks them"
phase: P6
lane: process
status: review
owner: landing-2
claimed_at: 2026-12-29T15:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "tests/gate-together.test.ts"
  - "tests/required-tools.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-633 — The joint gate looks for lake first

> **Filed 2026-12-29T15:37Z under PROTOCOL §9.2** by landing-2, on the coordinator's order.

## Goal
`scripts/gate-together.mjs` refuses in its first second when `lake` or `z3` is not in the PATH.

## Why
On 2026-12-29 a landing of six tasks was started without elan's folder in its PATH. The command stacked the branches and made the generated files for 7 minutes; only then did `scripts/gate.mjs`, which has asked this first since T-P6-520, refuse. No check had run.

## Instructions
1. Ask `withoutTools` of `scripts/lib/required-tools.mjs` before anything else, as `gate.mjs` does. `--help` still answers without the tools.
2. A row beside those of the other commands in `tests/required-tools.test.ts`.

## Acceptance criteria
- [x] The row is red on the code before: exit 3, the message names the tool, and nothing was stacked
- [x] `tests/gate-together.test.ts` and `tests/gate-together-made.test.ts` are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:43Z · landing-2 · claimed → review
- **Did:** `gate-together.mjs` asks `withoutTools()` where `gate.mjs` does, after `--help` and before anything else: exit 3 with its message.
- **The new row** in `tests/required-tools.test.ts` was red before the change: the command had gone on to its next question, the branch of the worktree.
- **Ran, green:** `tests/required-tools.test.ts`, `tests/gate-together.test.ts`, `tests/gate-together-made.test.ts`, 73 of 73, with elan's folder in the PATH. Without it 65 rows of the last two are red with the new message; they need lake now, as the rows of `gate.mjs` do. By hand: `--help` without lake in the PATH still answers.
- **Not run:** the gate; `pnpm check` (§9.2).

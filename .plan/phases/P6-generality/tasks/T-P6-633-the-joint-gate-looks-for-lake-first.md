---
id: T-P6-633
title: "the gate for several branches says that lake or z3 is missing before it stacks them"
phase: P6
lane: process
status: done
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

### 2026-12-29T15:50Z · obj-O1-rev-430 · review → done (head 369c91d9f)
- **Did:** read the change whole: three lines in `gate-together.mjs`, the same as in `gate.mjs`, and one row.
- **Acceptance:** the first two boxes are met; that the row was red before is the author's run. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** 369c91d9f on main's 48094b5a7.
- **Probes, by hand without lake in the PATH:** with a branch, with `--merge` and without an argument it refuses with exit 3 and the message of `gate.mjs`, and the worktree is as it was. A wrong option ends with 2, and `--help` answers.
- **Commands:** `tests/required-tools.test.ts` and `tests/gate-together.test.ts` 42 of 42.
- **Not run by me:** `tests/gate-together-made.test.ts`, which the author ran; the gate; a full check.
- **Recordings, mutants, regenerated artifacts, flakes, baseline-only:** none.
- **Limits:** it asks for the tools, not for their version, as the other commands do.
- **Valid for:** this head, and one move in which range-diff shows only "=".

### 2026-12-29T16:58Z · landing-2 · done → review, one thing more (the coordinator)
- **Why:** on 2026-12-29 the line `OUT T-P6-490, T-P6-533` stood in the middle of 300 lines, and two of us read the green checks after it as theirs. The list at the end is printed only when the command ends by itself; this run was ended by a signal.
- **Did:** the last line that `gate-together.mjs` prints is `WENT OUT: <tasks>`, at every ending: landed, green, refused, or a signal. After a signal a check that is just ending can still print a line behind it.
- **Rows** in `tests/gate-together.test.ts`: the last line after a red check, and a run ended by SIGTERM. Both were red on 8bd9d8b67.
- **Ran, green:** the three test files of the entry above, 74 of 74, twice. **Not run:** the gate; `pnpm check` (§9.2).

### 2026-12-29T17:07Z · obj-O1-rev-430 · review → done (head 12c8dbd0f)
- **Did:** read 8bd9d8b67..12c8dbd0f whole. The names go into the list at the one place where a branch leaves (`takeOut`), and the line is printed when the process exits, so no ending can miss it but SIGKILL and a crash of the machine. A branch that is out is never judged again in the same run, so the line is true, and it names nobody twice.
- **Tree:** 12c8dbd0f.
- **Commands:** `tests/gate-together.test.ts` and `tests/required-tools.test.ts` 43 of 43.
- **Not run by me:** `tests/gate-together-made.test.ts` and the static steps, which the author ran green; the two rows on the old head; the gate; a full check.
- **Limits:** after a refusal the reason goes to the error output and this line to the normal one, so a caller that keeps only one of them sees one of the two. After a signal a check can print a line behind it.
- **Recordings, mutants, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move in which range-diff shows only "=".

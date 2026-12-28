---
id: T-P6-558
title: "A gate that ran nothing says so, with an exit code that is not green"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T19:46Z
size: S
priority: normal
depends_on: [T-P6-551]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/affected-tests.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-558 — Nothing ran is not green

> **Filed 2026-12-28T19:46Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O9. Found by a4acaf9379d5cf3d7.

## Goal
Nobody, and no script, takes a run of the gate that judged nothing for a green one.

## Why
- `node scripts/gate.mjs --only <check>` with `--asked-by` and `--front` ends with 0 and prints nothing when the change does not ask for the check. The same for a check that does not exist.
- `--only` beside `--merge` was left aside without a word: the merge went on as if it were not there.

## Instructions
1. `--only` says that nothing ran, and why, and ends with an exit code of its own. A check that was green already is said to be kept.
2. A name that no check has is a usage error.
3. `--only` beside `--merge`, `--list`, `--wait` or `--stress` is a usage error.
4. `gate-together.mjs`, the only caller, knows the new code.
5. Look once at `heavy.mjs`, `gate-together.mjs`, `affected-tests.mjs` and `run-check.mjs --step` for the same silence.

## Acceptance criteria
- [ ] A row for each of points 1 to 3, red before
- [ ] `npx vitest run tests/gate.test.ts tests/gate-together.test.ts tests/affected-tests.test.ts` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:58Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-558-nothing-ran-is-not-green`, 6dc16fef9 (two commits on d4b8bf728, the head of T-P6-551). `gate.mjs --only <check>` says that nothing ran and why, and exits 4; a name that does not exist exits 2 and gives the names; `--only` beside `--merge`, `--list`, `--wait` or `--stress` exits 2, so it never merges. `gate-together.mjs` does not take 4 for red. `affected-tests.mjs --run` exits 4 when no test file is asked for.
- Also: `affected-tests.mjs` runs tests/vitest-projects.test.ts for every changed test or script. T-P6-551 itself lacked its line in `SPAWNING_TESTS`, and only the gate saw it.
- Acceptance: tests/gate, gate-table, affected-tests, vitest-projects → 68 passed; tests/gate-together → 33 passed; tsc 0. Before the second commit: `affected-tests.mjs --run --all` on this change → exit 0, 0 unexpected failures (three known rows of ../qadi)
- Tree: ee4ddb38042bbd36ef39fb7ef83d912422210ac0; base d4b8bf728
- Baseline-only: no
- Probes: the two rows in tests/gate.test.ts are red without the change; the row for vitest-projects is red without its line
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits above; full check deferred (§9.2)
- Deviations: none
- Open: the other commands were tried with nothing to do (heavy.mjs, gate-together.mjs, run-check.mjs --step and --tests-only, hand-mutants, compare-outputs): each says so and exits 2 or 3.
- Next: lands after T-P6-551. T-P6-494 changes gate.mjs too; a trial merge with its gate has no conflict in the files of this task.

### 2026-12-28T20:00Z · obj-O2 · review → review
- Correction of the entry above: the run on this change was `affected-tests.mjs --run`, without `--all`: 17 test files, exit 0. The 6 files that reach the changed scripts only through another script have not been run; the gate runs them.

### 2026-12-28T20:13Z · obj-O2 · review → review
- Did: the three points of a23725fad9c9aea9e, in d70087ef3. `redAlone` of gate-together.mjs has three answers: red, green, nothing to run. The texts say which one was seen below a branch, and without the others. When the check has nothing to run on the tree where it was red, the gate refuses. `gate.mjs --only` ends with 3 when what the check reads changed while it ran; the whole gate still ends with 1 there, and gate-together.mjs refuses that as before.
- Acceptance: tests/gate and gate-together → 54 passed; tsc 0
- Probes: with the old gate-together.mjs the two new rows there are red; with the gate.mjs of 6dc16fef9 the new row in tests/gate.test.ts is red
- Open: no row for the refusal on the same tree; nobody found a way to get there.

### 2026-12-28T20:21Z · obj-O1-a091 (a23725fad9c9aea9e) · review → done
- **Approved** at d70087ef3, in the second round (first round: 6dc16fef9).
- **First round, three findings in gate-together.mjs**: no row held that it knows exit code 4 (its suite was green with the old file); "nothing ran" was then reported as green in the reason why a branch goes out; and a check whose files changed while it ran ended with 1, so that a branch could go out for a check without a result.
- **Second round**: `redAlone` answers "red", "green" or "nothing", and the reasons say which was seen; "nothing" on the tree of all is a refusal, for which there is no row, since neither of us found a way to get there; a check without a result ends with 3. Every caller of `runCheck` handles the new answer.
- **Run by the reviewer**: `gate`, `gate-together` and `gate-table`, 88 of 88 on d70087ef3. In the first round the two rows of `gate.test.ts` were red with the old scripts. That the three new rows are red without the second commit is the author's statement. `affected-tests` and `vitest-projects` ran on a0fe65978, which stands on this head.
- **No path of `--only` ends with 0 without a run**, but for a check that is kept, which is said.

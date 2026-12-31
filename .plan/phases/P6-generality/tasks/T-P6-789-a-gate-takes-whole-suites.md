---
id: T-P6-789
title: "A gate can be told to take whole suites: the cli and drt suites of a wide task no longer wait behind the gate"
phase: P6
lane: process
status: done
owner: obj-landing-1
claimed_at: 2026-12-31T18:58Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-789 — A gate can be told to take whole suites

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by landing place 1, on the coordinator's order. The proposal is of landing place 2, who read the code for it.

## Goal
`node scripts/gate.mjs --suite cli --suite drt` runs those suites as checks of the gate, and a merge waits for them.

## Why
A changed path asks for the checks of the gate. A change of `packages/front` alone asks for no `cli-suite` and no `drt-suite`; the gate says so (`NOT RUN HERE`). For a task that its reviewer calls wide, the landing places run both by hand. The queue of `scripts/heavy.mjs` holds such a run back while a landing runs, so it begins when the gate has ended. In the last landing, T-P6-787, the gate was green at 19:02 and the run beside it had only begun. A script at each landing place, and no rule of the gate, then kept the merge from going without it.

## Plan
1. `--suite <name>`, more than once, for `front`, `translate`, `cli` and `drt`. `pick` adds those rows to the ones that the paths ask for. As checks of the gate they go before a run that can wait.
2. What was asked is kept with the records of the gate, for each task. A later gate of that task and its `--merge` ask for the same suites; without a green record the merge is refused.
3. `scripts/gate-together.mjs` hands the option on, also when it looks for the branch at fault.
4. One sentence in PROTOCOL §9.2: a wide task names its suites with `--suite`.

## Rules
- The option only adds checks. It never takes one away.
- A name that is no suite is an error (exit 2), before anything runs.
- A gate without the option, for a task that never had it, does what it did.

## Acceptance
- [x] `tests/gate-table.test.ts`: a row for each rule above
- [x] A test of the merge: refused while an asked suite has no green record, also when the merge does not name the suite
- [x] A test of `gate-together.mjs`: the option reaches the gate, the merge and the question for one check
- [x] Hand-applied mutants of each rule are killed
- [x] `node scripts/check-gate-readers.mjs --any`, `node scripts/check-test-types.mjs` and the tests that read `gate-rules.mjs` are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:13Z · obj-landing-1 · claimed → review
- Did: `pick` takes the names of suites and adds their rows (`SUITES`, `notASuite` in `scripts/lib/gate-rules.mjs`). `gate.mjs --suite <name>` keeps them by task in `tsl-gate/suites.asked` of the worktree; the list, the gate, `--only`, `--merge` and the gate of the merged tree all read them at one place, `checksOf`. `gate-together.mjs --suite` hands them to the gate and the merge; the question for the branch at fault finds them in that file. PROTOCOL §9.2 "What it leaves to the sentinel" has the sentence, and the line `NOT RUN HERE` names the option instead of "run them by hand".
- To know:
  - `--suite front` is the whole suite, with its stress part, as `--whole-front`.
  - What was asked stays in that worktree. No option takes it back, and it does not follow the task to another worktree.
  - `--list --suite` shows the checks and keeps nothing. `--merge --suite` keeps the name, and refuses until a gate has run that suite.
  - A check that runs `within` an asked suite is no longer a row of its own, as when a path asks for the suite.
- Acceptance: the 12 test files of the gate, its table and its readers, with `check-plan` → exit 0, 611 passed. `check-gate-readers.mjs --any` and `check-test-types.mjs` → exit 0. `gate.mjs --only` for `guards`, `source-readers`, `static-steps`, `source-rows` and `documents` → exit 0. The seven other test files that name `gate-rules.mjs` or judge the inputs (`affected-tests`, `ci-scope`, `declared-inputs`, `made-record`, `run-check-known-failures`, `run-generators`, `source-rows-guard`) → exit 0, 225 passed.
- Seen on the real table: `--list --suite cli --suite drt` on this branch gives the list without it, and `cli-suite` and `drt-suite`.
- **Not run:** `cli-suite` and `drt-suite` through the new option on real code; the first landing of a wide task does that. Whole suites of the packages: no package changes.
- Tree: 4c8bc0d042b35bd55bc2ae9d0e3e8c8ed55f18e2
- Probes: 15 faults, each alone, on `-t T-P6-789`, after a green run without a fault; all red. Two were alive at first. The option not handed on by `gate-together.mjs`: my red file was a path that no rule knows, so every check ran anyway. Only the first task of a slice kept: no row had two tasks. Both rows are repaired.
- Flakes: none
- Deviations: none
- Open: T-P6-312 and T-P6-785 have `scripts/lib/gate-rules.mjs` in their touches too.
- Next: review by a7951d5ea849e3dc6 (landing place 2).

### 2026-12-31T19:20Z · obj-landing-1 · changes requested → review
- Did: a row for the reviewer's fault that survived, a new ask that forgets what another task was asked for; it is red with that fault. `--only` no longer hands the suites to `pick` for its message: an asked suite always has a job, so that line never saw one. `.plan/TRACKER.md` is as on main.
- Acceptance: the four test files of the gate → exit 0. Rebased onto main.
- Next: the reviewer.

### 2026-12-31T19:25Z · landing-2 · review → done (head 96063d98d)
- **Verdict:** approved. I read the whole change at a97821ab8, and of 96063d98d the difference: the new row, and the `suites` that `only` no longer takes. The tracker is off the branch.
- **The three choices** (`--suite front` with the stress part; what was asked stays in the worktree; `--merge --suite` keeps the name and then refuses) can only make a landing stricter. Agreed.
- **Mutants of mine:** nine at a97821ab8, seven killed. `...kept` left out of `keepSuites` survived: a gate for one task forgot what another one was asked for. The new row kills it. The other one was the dead argument in `only`, now gone. At 96063d98d the four of the kept suites ran again, all killed.
- **Run by me on 96063d98d, exit 0:** `gate`, `gate-merge`, `gate-table`, `gate-together` (170 tests), `check-plan.test.ts`, `check-gate-readers --any`, `check-test-types`, `check-plan --touches-diff` (10 paths, all inside). `--list --suite cli --suite drt` on the real table names both suites.
- **From the author, not run by me:** the other test files of the gate and the readers of `gate-rules.mjs`, the quick checks. **Run by nobody yet:** a real landing with the option, the gate of this branch, and `pnpm check` (the sentinel, PROTOCOL §9.2).

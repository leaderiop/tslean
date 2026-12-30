---
id: T-P6-684
title: "What a check of the gate compares with a fresh run is made before the gate"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T01:46Z
size: S
priority: critical-path
depends_on: [T-P6-670]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/gate-together.mjs"
  - "scripts/gate.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/left-files.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/qadi-publish.mjs"
  - "scripts/run-check.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/take-made.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/tsl-census.mjs"
  - "tests/census-generality.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate.test.ts"
  - "tests/qadi-publish.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/step-record.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/take-made.test.ts"
  - "tests/worker-result.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-684 — What a gate compares is made before it

> **Filed and claimed 2026-12-30T01:46Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
No gate goes red because a committed file is old that a command of this repository makes.

## Why
In the night of 2026-12-29 to 30 the gate of place 2 was red after 18 minutes: `.reports/tsl/census/qadi-e2e.json` was old. The generators of a landing (`MAKERS` in `scripts/lib/gate-rules.mjs`) do not make it, though the check `qadi-e2e` compares it. And where a generator is there, its check measures all of it a second time.

## Instructions
1. Each committed file that a check of the gate compares with a fresh run is made in the generator step of a landing. Which ones those are follows from the table of the gate; nobody types a second list. A command that takes hours, or a file that no change of ours moves, stays out by name and with its reason.
2. A row that is red when a check compares a committed file and no generator makes it.
3. A generator and the check that compares share one run: what the generator has written is recorded as green under the inputs of the step (`scripts/lib/step-record.mjs`), so that the gate reuses it. A changed input, a red run and a killed run leave no such record.

## Acceptance criteria
- [x] The list of what was missing, with what was done for each
- [x] The row of 2 is red without the generator of `qadi-e2e.json`
- [x] Rows for 3: reused after the generator; not reused after a change of an input, after a red one, and after one that was ended
- [x] The time of the generator and of the check behind it, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T02:35Z · obj-O7-rev-421 · claimed → review, on top of tsl/O3-final (bd0a9ffaa: T-P6-638, 447, 452, 662, 670)
- What was missing, found from the table of the gate (every `--check` it runs, itself or in a check-step), from the scripts called `gen-*` and from the variables with which a test writes its golden. All five are made now:

| File | Compared by | Command | Alone, at weight 5, load about 70 |
|---|---|---|---|
| `.reports/tsl/census/qadi-e2e.json` and the two documents with its sentence | `qadi-e2e`, step 88 | `tsl-census.mjs --translate` | 198 s |
| `.reports/tsl/census/qadi.json` | `outcomes`, step 71 | `tsl-census.mjs` | 579 s |
| `packages/cli/test/fixtures/lean/*.scenario.json` | `lean-scenarios`, step 81 | `lean-scenarios.mjs --write --build` (new flag: it builds the library first) | 271 s |
| `docs/unsupported-features.md` | `front-suite` | `gen-unsupported-features.mjs` | 9 s |
| `packages/tsir/test/fixtures/mutation-catalogue/` | `tsir-suite` | the test with `TSL_UPDATE_CATALOGUE_GOLDEN=1` | 6 s |

- The generality census had a generator, but only a change of `fixtures/generality/` or of the census itself asked for it, while its check runs for each change of the pipeline. It is asked for as its check is now (356 s).
- Not made, with the reason in `NOT_MADE` or in the test: `drt/mutation.json` (hours), the other evidence of `.reports/` (no check makes it again), the rows of `spec/CHANGES.md` (`gate.mjs --merge` writes them), `lookalikes-table.ts` (from a file of Unicode that is not here).
- Limit of the row: a test that compares a committed file with a fresh one, and has neither a `--check`, a `gen-*` script nor a `TSL_UPDATE_` variable, is not found by it. The goldens of the first extractor (`fixtures/golden/`) are of that kind, and I did not look for others.
- `GENERATED` follows from `MAKERS` and `NOT_MADE` and is no second list. A maker without `reads` is asked for when its check is. That of the number of qadi is asked for by the whole pipeline too: the gate leaves that check to the sentinel, so an old file would turn main red.
- These long ones run once on top of all branches (`gate-together.mjs`). When one moves a file or fails there, it runs behind each branch that asks for it, so that the right branch goes out.
- One run: `scripts/keep-made.mjs <step> -- <command>` records the check-step for what the generator wrote, and the gate runs those four steps with `--step --kept`. The checks behind the four generators took 1 s each and said REUSED.
- `tsl-census.mjs --translate` takes a recorded answer of Lean too, and a stale file is reported with the fields that differ (wish of a7951d5ea849e3dc6).
- Cost to weigh: the long ones run one after the other before the gate, where their checks ran beside others. The work is the same, but the gate begins later. How much at the weight of a landing is not measured.
- Real runs: each of the six commands ran once here. No file moved but `qadi-e2e.json`, which is old on the base; the two changes behind that are in the landings (7abd6192f, bc11bafb5), so it is not in this branch.
- Tests: 40 files, 1,441 of 1,446 green on 02ce16f34; the five red rows were from this change and are repaired; their files and the guards ran green after that. `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists` and `documents` green on 5252fdf39. `check-test-types` ok.
- Hand mutants, all red: the generator of `qadi-e2e.json` taken out; a record although another input changed; a record after a red command; a record that begins after the command; the top of the stack not asked. Not run: the whole suites and `pnpm check` (the gate, the sentinel).

### 2026-12-30T03:58Z · obj-O7-rev-421 · review → review, new design after the review of 1394d8051 (code: 2895c3a12)
- This entry replaces the design of the entry above on two points: the long generators no longer run before the gate, and nothing but a check-step records a check-step. `keep-made.mjs` is gone.
- Did:
  - The four long steps (71-census-freshness, 81-lean-scenarios, 88-census-generality-fresh, 88-qadi-e2e-fresh) are the only run of what they make. They begin with the other suites of the gate, in a lane of their own, longest first. The short generators stay before the gate.
  - A step that finds a moved file is red at once. It leaves the new file in `.tmp/made/<step>` (`scripts/lib/left-files.mjs`), names the fields that differ, and prints the command that takes it (`scripts/take-made.mjs <step>`). The other checks run on and keep their results.
  - In a landing of several branches (`gate-together.mjs`) no branch is blamed for a moved file. The new file is put behind the topmost branch that asks for it, by the command that the gate prints.
  - Only `run-check.mjs` records a step, after its own green comparison. A moved file records nothing, so after the commit that one step runs again. `take-made.mjs` accepts names of steps only and records nothing.
  - For the preparation of a round: `node scripts/run-generators.mjs --long [<base>]` runs those four at the weight of its caller.
  - `tsl-census.mjs` ends with 1 when a module was lost to a panic, step 71 is red when one is lost twice, and a failed extraction is a violation of the generality census.
  - Step 88-qadi-e2e reads of the two documents only the sentence between its marks. The rest of a document does not void its record.
- Rows for the four cases asked for: the false green with `QADI_SRC`, a moved file and a foreign command in `tests/take-made.test.ts`; a lost module in `tests/worker-result.test.ts`.
- A plan commit does not void a record: row in `tests/gate-table.test.ts` over the inputs of the four steps.
- One gate's table for a change of front and translate, private queue, each check a sleep of 1/20 of its seconds in the table (no real checks):

| | Before the gate | Gate | The long ones begin |
|---|---|---|---|
| 1394d8051 | the generators one after the other: 579 + 356 + 198 s, and 271 s for the Lean scenarios (measured alone at load about 70) | 918 s | before it |
| 2895c3a12 | nothing long | 867 s | at 107 s, behind the quick checks and the Lean build; the last ends at 652 s |

- Real run of `--long` on 2895c3a12 (weight 5, real queue, load 77 at its start): all four ended green in 25 minutes: step 71 490 s, 88-census-generality 435 s, 88-qadi-e2e 151 s red and 137 s green, 81-lean-scenarios 235 s. `qadi-e2e.json` is old on this base; the step was red, named the fields (818 to 819 translated declarations, 592 to 593 synthesized types and the entries behind them), the file was taken and the step ran once more. The new file is byte for byte the one of main, so it is not in this branch.
- Acceptance: 55 affected test files on 04c1b6466, 2,445 of 2,450 green. The five red rows came from this change and are repaired in 2895c3a12; gate-table, step-record, source-rows-guard, declared-inputs, qadi-publish, qadi-e2e-fresh and gate-readers ran after that, 337 of 337. `check-test-types` ok. `pnpm check` and the whole suites: not run (PROTOCOL §9.2).
- Probes: six hand mutants, all red: no lane of their own; a moved file blamed on a branch; old left files stay; a lost module ends with 0; `qadi-e2e` not asked for by the pipeline; a lost module not red in step 71.
- Deviations: 1. The order said "beside its other checks"; the four begin behind the quick checks and the Lean build, not at second 0. 2. Instruction 3 above is replaced by the coordinator's later order (a record comes only from the step itself).
- Limits: the gate now runs `qadi-e2e` for each change of the pipeline (about 190 s of the table, in its own lane). Nobody asks whether a moved file was old on main already. The limit of the row of instruction 2 stands as written above.
- Open: T-P6-689 (`tests/test-reuse-commands.test.ts` cannot say what it reads).
- Next: rebase behind T-P6-671, which changes `tsl-census-generality.mjs` and `worker-result.test.ts` too.

### 2026-12-30T11:08Z · obj-O7-rev-421 · review → review, rebased on tsl/O3-l2 (0a223769b), code 291ba93f1
- Did: the rebase only. `git range-diff bd0a9ffaa..2af13553a 0a223769b..1317aced4` shows the code commits as equal; in this file the list `touches` is that of main. T-P6-671 is below it.
- Before the rebase, on 2af13553a: after the run of `--long` and one more commit that changes only this file, `run-check --step --kept` said REUSED for 71-census-freshness, 88-census-generality-fresh and 81-lean-scenarios. All six gate parts named below were green there.
- Acceptance on 1317aced4: the nine touched test files and five of their guards, 498 of 498. `check-test-types` ok. Gate parts `static-steps`, `guards`, `source-rows`, `documents` green.
- `source-readers` and `test-lists` are red there, and not from this task: `spread-calls.test.ts`, `vitest-projects.test.ts` and `recorded-tsir-shares.test.ts` are red on 0a223769b without it too (calls of T-P6-521 in `packages/front/src/lower/`, a recording last changed by T-P6-554).
- Not run: the whole suites, `pnpm check`; `--long` on the new base.
- Next: the landing behind the O3 stack; `git rebase --onto` the final form of that stack.

### 2026-12-30T11:20Z · obj-O7-rev-421 · review → review, two lines that the review of cf462cc95 asks for
- `--kept` counts for the whole command. So the check `outcomes` of the gate also takes a record of 71-tsir-determinism, 72-tsir-goldens and 73-assumptions, which it ran each time before. That is the rule of the full check, and new in the gate.
- Files left by an older gate can be offered again when a step is red before it begins. That gives no false green: after they were taken the step compares once more.
- For `done`, the reviewer waits for the final base behind the O3 stack: a range-diff with "=" only, and `source-readers` and `test-lists` green there, or their red shown on the base.

### 2026-12-30T13:27Z · obj-O1-rev-262 · review → done
- **Did:** compared the commits on e1a5e8369 with cf462cc95 and 1b60b5c71, which I approved. The code is the same. What differs is the list `touches`, and the pair of commits on `test-reuse-commands` that cancelled each other out is gone, since T-P6-689 is on main.
- **My two conditions:** the final base behind the O3 stack, and `source-readers` and `test-lists` green there: both met.
- **Run by me on 5b9696dee**, the head that holds T-P6-684, 693 and 699: the twelve touched test files and `gates-on-the-repository`, 751 of 751; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`: 0.
- **By the author, not repeated by me:** the hand mutants. None by me.
- **Still running when this was written:** the author's `gate.mjs --only script-tests` on 5b9696dee. If it is red, this `done` does not hold until the cause is known.
- **Not run:** `pnpm check`, a whole gate, `--long` on this base. Whole suites: in the gate.
- **Valid for:** 702972cec, and a move of it whose range-diff shows only "=" outside of plan files.

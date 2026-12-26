---
id: T-P6-390
title: "One shared tool that compares the output of every program before and after a change"
phase: P6
lane: process
status: review
owner: wf199-impl-T-P6-390
claimed_at: 2026-12-26T20:05Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/compare-outputs.mjs"
  - "scripts/lib/output-baseline.mjs"
  - "tests/compare-outputs.test.ts"
  - "scripts/lib/output-worker.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/output-store.mjs"
  - ".plan/PROTOCOL.md"
  - "scripts/check-extract-callers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-390 — One shared tool that compares the output of every program before and after a change

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
`node scripts/compare-outputs.mjs` says which programs changed their TSIR, their Lean text or their outcome against the commit the branch started from. The "before" side is computed once per commit for all agents.

## Why
Agents write this script themselves in most tasks and run about 600 programs twice. Scripts of agents and their checkers were about a quarter to a third of our processor time in the sample. The "before" side is the same for everybody on the same commit.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. The baseline is stored outside the repository, by the content of what made it: the sources of the packages, the program, the installed packages and the tool versions (the environment part of `scripts/lib/suite-record.mjs`). A changed input means a new baseline; a damaged one is computed again.
2. Programs: every fixture project of `packages/*/test/fixtures` and `fixtures/`. Options: only one package's output, a filter, a number of parallel parts with a safe default, and `--fresh`.
3. Run the changed side only for programs the change can reach when that is certain; otherwise all.
4. Output: the list of changed programs with a short difference, and one line with the count, for the handoff. Exit 0 with no change, 1 with changes.
5. Name the tool in PROTOCOL §7 and §9 in one sentence, so that agents stop writing their own. Run `npx vitest run tests/check-plan.test.ts` before and after.

## Acceptance criteria
- [x] A one-line change that alters one fixture is reported, and only that one
- [x] The second agent on the same commit computes no baseline
- [x] The result is the same as with `--fresh` on 20 recent commits
- [x] Processor time for one comparison before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:00Z · wf199-impl-T-P6-390 · in-progress → review
- Did: `scripts/compare-outputs.mjs` (command and report), `scripts/lib/output-baseline.mjs` (keys, the two sides, the processes), `scripts/lib/output-store.mjs` (texts and records), `scripts/lib/output-worker.mjs` (runs the programs of one checkout), `tests/compare-outputs.test.ts` (55 tests on a small stand-in repository). `installedPackages` of `suite-record.mjs` is exported. One sentence each in PROTOCOL §7 and §9. One `SPAWNING_TESTS` entry.
- How: a program is a tsconfig below a fixture directory. Its two stages, TypeScript → TSIR and TSIR → Lean, are each stored under the content of all that made them. So "which programs can the change reach" is no estimate: equal keys are not run, and a front-end change that leaves a TSIR document alone does not run the translator. A run reports the code and the sources it loaded; one outside the key is an error or keeps the result out of the store.
- Acceptance:
  - One line added to `packages/translate/test/fixtures/regex-match/input.ts`, then `node scripts/compare-outputs.mjs` → exit 1, `1 of 611 programs changed (outcome 1, TSIR 1, Lean 1) … before 0 run, 611 from the store; after 3 run, 608 from the store`, and that program is the only one listed. A one-line change of front-end code that alters one program: the test "the one program a line of the front end changes, and only it".
  - The same command twice on one base → exit 0 both; first `before 611 run`, second `before 0 run, 611 from the store`. From another worktree, and two agents at once: tests of those names.
  - 20 commits, `0a26d767e` to `d7aa2d4ca` (every commit of that stretch that touches `packages` or `fixtures`; 9 of them change front-end source): 19 comparisons of neighbours from the store, then 10 with `--fresh` that run every program of all 20 commits again and compare each result with the stored one → no result differed (0 lines `THE STORE WAS WRONG`), none was unsteady, and the 10 pairs report the same counts both ways. The first attempt was stopped and repeated because the keys changed (see Deviations 3).
  - `npx vitest run tests/compare-outputs.test.ts` → exit 0, 55 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0 before the PROTOCOL edit (255 passed) and after it
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Processor time (user + system, `/usr/bin/time`, load 76 to 80):

  | Comparison | Two runs by hand | With the tool |
  |---|---|---|
  | first agent on a commit, nothing changed | about 1,050 s (both sides, 525 s each) | 525 s |
  | every later agent, nothing changed | about 1,050 s | 4.6 s |
  | later agent, one fixture changed | about 1,050 s | 9.4 s |
  | later agent, translator changed | about 1,050 s | 65 s, measured on an earlier version of the tool (20 s of it the program without an end, T-P6-388) |
  | later agent, front end changed | about 1,050 s | about 490 s (from the replay) |

  "By hand" is measured as `--fresh`: 928 to 1,056 s over the ten pairs.
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0; `check-plan --touches-diff T-P6-390` → 0; `check-extract-callers` → 0. Check-steps 10, 82, 84, 85 → 0 each. No generator reads a changed file. `npx vitest run` of check-plan, vitest-projects, suite-record, check-extract-callers, heavy-queue, id-grammar-guard → passed; test-tree-purity → 1 failure that is main's (see Open).
- Tree: e621b6f88453a9aacd16d3affef13570aa10c602 before this entry; base 92f42ee3d
- Baseline-only: no full check was run (§9.2)
- Probes: 78 hand-applied mutants of guards, branches and fallbacks in the four files, each with its killing test (list: apply, run `tests/compare-outputs.test.ts --bail 1`). 15 survived at first and got rows (one of them by simpler code), and each was then killed. Every mutant was run on the version its code was written in and again when its code changed; the whole list was not repeated on the last version, to spare the processor. Mutation → killing test, by group:
  - store: hash of a text, sum of a record, missing text, touching on use, once-a-day limit → "a damaged or missing text and a damaged record are made again", "what nobody asked for is dropped"
  - keys: code of each stage, its dependencies, tests left out, program, fixture directories and what they lead to, what is above them, installed packages, links, limits → "the one program a line of the front end changes", "a change of the translator, without the front end", "two programs of one directory are two results", "a program is made again when a fixture it leads to changes", "… above a program, is found by TypeScript", "an installed package …", "a link …", "a program without an end …"
  - trust: stray code, stray source, changed files, times and packages during the run, unsteady answers, wrong stored result, packages above a checkout → the tests of "a result that cannot be trusted is not stored", "--fresh …", "another installation …", "the installed packages change while the programs run"
  - processes: watchdog, end of all processes, no new one after the end, removal and sweep of checkouts, the lock → "leaves no process behind after …", "a comparison that fails leaves no process running", "two agents that start at once"
  - report and options → "the command", "its parts"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; the replay is repeated with `node scripts/compare-outputs.mjs --fresh --base <a> --head <b>`
- Deviations:
  1. The claim was made at 15.5 % idle processor, below the 25 % of §14: my script printed the reading and did not stop on it. Later scripts wait for it.
  2. `scripts/lib/output-worker.mjs` is a new entry of the allowlist of `check-extract-callers.mjs`. 61 of 603 programs are rejected by TypeScript on purpose and the front-end tests lower them; through the type-valid door a change in them would be reported as "no change". The reviewer decides whether the reason holds, as for the two entries of T-P6-363.
  3. The replay cost about 4.1 h of processor time (4,831 s from the store, 9,890 s fresh), at nice 19, plus about 0.6 h for a first attempt that I stopped when I found that a `package.json` or `node_modules` between a fixture and its package was missing from the key.
  4. Lean and Z3 versions are not in the keys: neither stage starts them.
- Open: `tests/test-tree-purity.test.ts` "holds for every test-side .ts file" fails on main alone too, at `packages/front/test/receiver-mutation.test.ts:660, 661, 670`, since the commits of T-P6-296 (run in the primary checkout at 92f42ee3d). It is the sentinel's (§9.2 rule 5); no file of this task is involved. The one program without an end is T-P6-388.
- Next: the splits T-P6-360 to T-P6-362 can prove "not one byte of output changed" with `node scripts/compare-outputs.mjs` → exit 0. An agent that changes dependencies sets TMPDIR outside its worktree; the tool says so.

---
id: T-P6-390
title: "One shared tool that compares the output of every program before and after a change"
phase: P6
lane: process
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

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

### 2026-12-26T23:30Z · wf199-rev-T-P6-390 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in the code (finding 1), so §9.2 rule 2 sends it back; findings 2 to 4 go with it. Everything else held.
- Findings:
  - [x] **1. Exit 0 without an answer.** A program whose process dies (or hangs, `it waited without an end`) on both sides is counted as unchanged: `{ died }` twice gives the same outcome text on both sides, `runJobs` marks it unsteady, `main` ignores `unsteady`. Reproduced on the stand-in repository: `packages/front/test/fixtures/a/input.ts` = `!die cat`, committed, then `"dog"` → `"cow"` in the front end. Result: exit 0, last line `0 of 3 programs changed (outcome 0, TSIR 0, Lean 0) … before 3 run, 0 from the store; after 3 run, 0 from the store`. The header promises 2 for a comparison "that cannot be trusted", the handoff cites the last line alone, and the splits T-P6-360 to T-P6-362 take exit 0 as proof. Rule to implement: a program whose last answer on a side is no answer of the program (died, hung, or an error that was another one the first time) was not compared; the exit is 2 and the last line counts it. A program that died once and then answered is compared (the second answer counts) and may stay as it is. Tests: died on both sides, with and without a change of the front end; two different errors that happen to be the same pair on both sides; the last line and the exit through the command.
  - [x] **2. The last line is silent on programs that throw on both sides.** They have no TSIR or Lean text to compare, like the ones "without an end on both sides", which it does count. Count them in the same way. An error can also come from the machine (the `tsc` child process killed, no memory to start it) and is then stored when it comes twice.
  - [x] **3. `json` of `output-worker.mjs` drops what its comment says it never drops.** An `Error` becomes `{}`, a field that is `undefined` disappears, `[undefined]` equals `[null]`. Reproduced: an outcome with `why: new Error("one")` → `new Error("two")` is reported as no change. No such value occurs in the 77 programs of `fixtures/n*` and `fixtures/e*` today, so no stored result is wrong; the comparison would miss the first one that does. Spell them out (or fail on a value it does not know).
  - [x] **4. Surviving mutants** (guards with no test; each needs a row or a reason why it is equivalent): `GIT_*` variables no longer removed in `git()` (the `git` of `compare-outputs.mjs` does not remove them at all: use one); `patches/` taken out of `installationOf`; `.npmrc` taken out of `installationOf`; `INSTALLED.test(file) ||` taken out of `isKnownSource` and out of `isKnownCode`; the branch that ends a hanging process; `neutral` taken out of the outcome text (only the thrown error is covered); `Set`, `function` and not-finite numbers in `json`; `TZ` of a worker.
- Accepted as equivalent or not testable: `front.text === null ||` in `complete` (only takes the lock for nothing), one lane in place of `parts`, `process.version` in the key.
- Judged deviations: (1) the claim below 25 % idle: noted, no effect on the result. (2) the entry on the allowlist of `check-extract-callers.mjs`: accepted, the reason holds; the project errors stay in the outcome and nothing is claimed from the output. (3), (4): accepted.
- Reviewer runs, all in this worktree at d3018a99a:
  - `npx vitest run tests/compare-outputs.test.ts tests/check-plan.test.ts` → exit 0, 310 passed
  - `node scripts/compare-outputs.mjs` twice → exit 0 both, 0 run, 611 from the store on both sides, 4.6 s of processor each
  - one function added to `packages/translate/test/fixtures/regex-match/input.ts` → exit 1, `1 of 611 programs changed`, that one only, 9.7 s
  - a text of `packages/front/src/ownership/realm.ts` changed, `--filter fixtures/regex` → 8 of 8 changed, TSIR only
  - `--fresh --filter fixtures/l --base HEAD~3 --head 0a26d767e` (35 and 33 programs) → no stored result was wrong. The 20 commits were not repeated in full.
  - SIGKILL of the tool with 4 workers and their `tsc` children running → all gone within 5 s; the next run removed the checkout
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-390`, `check-extract-callers` → 0; `npx vitest run` of vitest-projects, suite-record, check-extract-callers and `tests/*guard*` → 251 passed; no tracker on the branch
- Mutations (independent): 33 run on copies of the tree, 19 killed, 14 survived, of which 3 accepted above and 11 in finding 4.
- Not run: rebase, R4 and the pre-merge gate (only for an approval).
- Baseline-only: no full check was run (§9.2)

### 2026-12-26T23:30Z · wf199-impl-T-P6-390 · in-progress → review (after the change request)
- Did, by finding:
  1. A stage whose last answer is none of the program (its process died or hung, or it threw another error than the first time) has the result `failed: "no answer"`. The program is then NOT COMPARED in that stage and in the ones after it: it is listed with what happened on each side, counted in the last line (`1 NOT COMPARED`), and the exit is 2, also beside real changes. What the other stages say is still compared (a translator that dies leaves the TSIR compared). A program that died once and then answered is compared by its answer, as before. A program only one side has is not compared by definition and does not change the exit; it is still named as not stored.
  2. The last line counts `… with an error thrown on both sides`, for the same stage on both sides. On the real programs it is 1 of 611: the lone surrogate of `packages/front/test/fixtures/literal-union-keyed-record-access`, in the translator.
  3. `spell` in place of `json` in `output-worker.mjs`: two values with the same text are the same. Undefined, -0, NaN, bigint, Map, Set, Date, RegExp and Error (all fields but the stack, which names lines of code) have a word of their own without quotes, so no string looks like one. A function, a symbol, a cycle, an array with holes and any other class stop the comparison (exit 2) with the name of the program. Neighbours with the same cause, fixed too: a field with an empty list, an empty map and no field gave the same lines; so did one item and a list of one item; a thrown value that is no Error was `undefined: undefined`; the fields of a thrown error (`code`, `cause`) were lost.
  4. Each of the eleven mutants is killed (list below). `compare-outputs.mjs` uses the `git` of `output-baseline.mjs`.
- Found on the way, fixed here: **the tool never ended when TMPDIR shares no directory but `/` with the worktree, so with the default `/tmp`.** `isUnder(file, "/")` was false, and `refusePackagesAbove` stayed at `/` for ever, at one full processor. A run on the real repository stood there for 28 min of processor time. The advice of the tool ("set TMPDIR to a directory outside it") led into it. Test: "a checkout with no directory above it that the worktree shares, such as one in /tmp"; with the old line it does not end (killed after 30 s).
- Acceptance and gates:
  - `npx vitest run tests/compare-outputs.test.ts` with check-plan, vitest-projects, suite-record, check-extract-callers and `tests/*guard*` → exit 0, 587 passed in 14 files (81 in compare-outputs)
  - `node scripts/compare-outputs.mjs` with TMPDIR in `/tmp` → exit 0, `compare-outputs: 0 of 611 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides; 38d7bd4b3 → worktree; before 611 run, 0 from the store; after 0 run, 611 from the store`, 520 s of processor. Again → exit 0, 0 run on both sides, 4.7 s. No program holds a value `spell` does not know, and none was unsteady.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-390`, `check-extract-callers` → 0 each; check-steps 10, 82, 84, 85 → exit 0
  - The replay of the 20 commits was not repeated: the keys and the store are unchanged but for the text of an outcome and the new field of a result. A new version of the tool starts a new store.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Mutations: 51 run on copies of the tree with a green control, all killed by a named test. Four had survived and got rows. Mutation → killing test:
  - finding 4: `GIT_*` kept → "a program without an answer on both sides is exit 2 …" (GIT_DIR names another tree); `patches/`, `.npmrc` → "another installation is installed …"; `INSTALLED` in `isKnownSource`, in `isKnownCode` → "a program may read an installed package, and code may load one"; the end of a hanging process → "a program that hangs is not compared"; `neutral` of the outcome → "the second agent on a commit runs nothing …"; Set, not-finite numbers → "two values that are not the same are a change"; function → "a function, which has no text, stops …"; TZ → "the caller's environment does not reach a program"
  - finding 1: each condition of `NO_ANSWER`, its way into the next stage, either side of `unanswered`, the skipped stages, the exit, the last line → "a program that dies / throws two different errors … is not compared and not stored, whatever changed", "a program with an answer on one side only …", "a program without an answer on both sides is exit 2 …"
  - finding 2: either side of the count, its words → "a program that throws on both sides …", "the report names the side …"
  - finding 3: every branch of `spell`, `lines` and `failure` → the tests of "the outcome holds every value in full"
- Tree: 6f7105aafb301201d02da1c79beeb9e29e09e35d before this entry
- Baseline-only: no full check was run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none (load 44 to 66)
- Deviations: none from the touches. A first round of mutants was void: the copies lacked `packages/cli/src/lean`, so every test file failed to load. It was run again with a control and with the name of the failing test required.
- Open: process 775245, an `output-worker.mjs` of the reviewer's mutant copy `wf199-rev-T-P6-390/m1`, has used a full processor for more than 70 min; its parent and its checkout are gone. It is not mine, so I did not end it.

### 2026-12-26T23:47Z · wf199-rev-T-P6-390 · review → done (approved, merge first per §9.2)
- Verdict: approved. The four findings of the first review are fixed by general rules and each has tests; the endless walk above a checkout in `/tmp` is fixed and tested. Diff inside the touches, no tracker on the branch.
- Runs, before the rebase (acbe6489b):
  - `npx vitest run tests/compare-outputs.test.ts tests/check-plan.test.ts` → exit 0, 336 passed
  - `node scripts/compare-outputs.mjs` twice → exit 0 both, 0 of 611 changed, 0 run, 4.1 and 4.4 s of processor
  - one function added to `packages/translate/test/fixtures/regex-match/input.ts` → exit 1, that program only, 8.3 s
- Runs, rebased onto df76be45d:
  - `node scripts/compare-outputs.mjs` → exit 0, `0 of 613 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides; df76be45d → worktree; before 613 run, 0 from the store; after 0 run, 613 from the store`, 447 s of processor
  - with TMPDIR in `/tmp`: `--fresh --filter fixtures/l` → exit 0, 0 of 37 changed; `--filter fixtures/re --base 0a26d767e` from the store and with `--fresh` → exit 1 both, the same one program of 40, no stored result was wrong; no process and no checkout left. The replay of the 20 commits was not repeated.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-390`, `check-extract-callers` → 0; the static steps of §9.2 rule 3 → exit 3 (their pass)
  - `npx vitest run` of compare-outputs, check-plan, suite-record, check-extract-callers, vitest-projects, spread-calls, mutation-scope, t-p5-08-adapter-boundary, version, form-migration, sourcemap, adapter-effect → exit 0, 741 passed; the source guards → 271 passed; test-tree-purity and unsound-programs-open-tasks, with the status done → 38 passed
  - No file of a package changes, so no package suite is due; R4: no regenerated artifact.
- Mutations (independent, on copies, with a green control): 39 run, 38 killed by a named test, 1 (the end of the walk at `/`) runs without an end, as the handoff says; no survivor. All eleven of finding 4 but three are among them (Set, function and not-finite numbers have been rewritten as branches of `spell`; their rows were read, not mutated again).
- Known limit, accepted: `spell` tells an array with a hole or a field of its own by the count of its keys, so an array with exactly one hole AND one field of its own is written without the field (`Object.assign([, 2], { index: 0 })` and `{ index: 1 }` both give `[,2]`). No outcome holds an array with a hole or a field. To be closed when the file is next opened.
- Process 775245 is a mutant of the first review (the watch for a dead parent taken out, killed by "leaves no process behind after SIGKILL"), not a fault of the tool. This run did not start it and left it alone.
- Baseline-only: no full check was run; deferred to the sentinel (§9.2)

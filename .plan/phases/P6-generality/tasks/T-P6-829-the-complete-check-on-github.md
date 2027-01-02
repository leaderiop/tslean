---
id: T-P6-829
title: "GitHub's complete check of main has been red since 2026-12-26: 22 test files that hold only on the machine of the owner"
phase: P6
lane: process
status: done
owner: obj-O6
claimed_at: 2027-01-01T14:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "scripts/lib/required-tools.mjs"
  - "packages/drt/test/module-form.test.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/text-makers.test.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/**"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/test-record.test.ts"
  - "scripts/gate-together.mjs"
  - "scripts/new-worktree.mjs"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/test/empty-tuple.test.ts"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/test/values-of-an-instance.test.ts"
  - packages/front/src/tsapi.ts
  - packages/front/test/a-node-without-an-answer.test.ts
  - packages/front/test/syntax-against-node.test.ts
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-829 — The complete check on GitHub is green again

> **Filed 2027-01-01 under PROTOCOL §16** by obj-O6, on the order of the coordinator: a slice of O3.

## Goal
`check` on GitHub is red only when something is wrong, and when it is red, the log that the coordinator reads says so.

## Why
The last green complete run is 52002241770 (2026-12-26). T-P6-516 repaired a part and left the rest to be seen on main; nobody looked. The runs 53108910247 and 53099045765 are red in the same 22 files, 153 tests and one suite: Ubuntu 26.04, Node 22.22.0, few processors.

Sorted from the log of 53108910247. "Seen": repeated on our machine. "Read": from the log or the source. "Open": not known yet, and what stands there is a guess.

| Cause | Files | |
|---|---|---|
| `z3` is not installed. `run-check` and `test-record` ask for it since T-P6-520, and a test that plays a local machine takes `GITHUB_ACTIONS` away | `check-order`, `gates-on-the-repository`, most of `kept-results`, `made-record`, `memory-scope` (3 of 4) and `test-reuse-commands`; by the exit code 2 probably also `load-flakes`, `run-check`, `step-record`, `take-made` and four rows of `test-record` | read |
| Node 22.22.0 lacks a member: the export `module.exports`, `Promise.try`, `RegExp.escape` | `exports-object` (4), `text-makers` (2), `type-predicates-named` (27) | read |
| Node 22.22.0 does not start the program of the row | `module-form` | seen |
| Node 22.22.0 does not read `using`, which a program of the row has | `changed-built-in` | seen |
| The first limit of a call is 1 s, by the wall clock on Node 22; the function takes 0.86 s of processor time here | `throw-free-compared` | read |
| The processor is slower: 83 s where 75 are allowed | `scale-sweep` | read |
| The machine has less than 16 GiB | `memory-scope` (1) | read |
| `GITHUB_ACTIONS` is set, so the command compares nothing | `gate-readers` (2) | seen |
| Node 22 removes an empty folder without rights, Node 26 does not | `declared-inputs` | seen |
| dash and uutils in place of bash and GNU's tools (seen), and AppArmor forbids a namespace of users (read) | `test-record` (some 18) | both |
| `GITHUB_ACTIONS` is set, so the kept result is not used | `run-generators` | seen |
| The wall | `lean-wall` | T-P6-816 |

No value that Lean gives was found to differ between Node 22.22.0 and 26.13.0. The built-ins that Node 22 lacks and that we accept are T-P6-830.

## Instructions
1. Each cause is repaired where it is, and tried in a container with Ubuntu 26.04 and Node 22.22.0, or in a run on GitHub. No limit is raised and no row is left out. A row that cannot hold there says so by name.
2. `z3` is installed by the workflow.
3. A proposal, not built here: how the result of the last complete run reaches the history of the sentinel, and the smallest check under Node 22.22.0 before a push.

## Acceptance criteria
- [x] A complete run on GitHub has none of these files red, `lean-wall` excepted
- [ ] The proposal is with the coordinator
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `lean-wall`: T-P6-816.
- The sentinel itself: the coordinator changes it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T15:09Z · obj-O6 · claimed → review (code head b181de387, on T-P6-830 4e371c931)
- Did, by cause:
  - z3: the workflow installs it.
  - Node 22: `exports-object` names in four rows what Node 22 says instead; `changed-built-in` writes `using` out as the compiler does; `type-predicates-named` does without `RegExp.escape`; `text-makers` gives the program that it runs the `Promise.try` of the standard; `module-form` starts its row in a form that both read, and a new row says that Node 22 does not start the old form; `declared-inputs` puts a file into the folder that has to stay.
  - `GITHUB_ACTIONS`: the rows of `gate-readers` and `run-generators` that are about the comparison unset it.
  - Time: the function of `throw-free-compared` does less, so it stays below the first limit of a call there; its recording is new. The long chain of `scale-sweep` is measured against passes of the checker on the same processor, and not in seconds: 53 to 75 in six runs, 100 allowed, and a doubling gives 106 or more.
  - Memory: `memory-scope` expects the limit or what the machine has, whichever is less.
  - `test-record`: what it says of `cat`, `wc` and `timeout` is asked of GNU's tools, wherever they are; `dash` gets numbers below 10 for files. Rows that need a namespace of users ask first whether the machine gives one, and a row names AppArmor's setting as the only reason why not.
- No limit is raised. Where a namespace of users is forbidden, rows are skipped by name: that is the one case which the task allows.
- Acceptance: in a container with Ubuntu 26.04, Node 22.22.0 and `GITHUB_ACTIONS=true`, 14 files of `tests/`: 720 passed, 28 failed. 27 of those came from my container (`/tmp` and no toolchain); after that was repaired `made-record` and `test-record`: 300 passed, 2 failed, both for the container (the row with another lock file: also with pnpm it fails there, where pnpm finds no package offline; GitHub's red of it was z3, so only the run there shows whether it holds; `/proc/1/comm` of another user). The six files of `packages/` under Node 22.22.0 on this machine: 1,724 passed, 1 failed, and T-P6-830 repairs that one.
- Not shown by a container: AppArmor's ban, the speed of GitHub's machine, and `lean-wall` (T-P6-816). The run on GitHub shows them.
- Not run: the whole suites; `pnpm check`.
- Next: a complete run on GitHub from this branch. The criteria stay open until it has ended.

### 2027-01-01T18:40Z · obj-O6 · review → review (after the first run on GitHub)
- Run 53159977151 on e1bf9be4f: 4 of 1,348 files red, 6 rows; 41,580 passed, 13 skipped. By cause:
  - The row of `made-record` with another lock file. The entry above names a wrong cause ("pnpm finds no package offline"). The gate removes `node_modules` below every entry of `packages/`, one of them is the file `.keep`, and Node 22 throws `ENOTDIR` there. `gate-together.mjs` and `new-worktree.mjs` now take folders only. Green under Node 22.22.0.
  - Node 22 has another word for a file whose types it cannot strip ("Not a pattern"); `STRIPPED_ONLY` in `support/throw-free.ts` knows it. The fixture `fresh-container-targets` was compared under Node 22: green.
  - `scale-sweep`, the round trips of the literals to the checker: our code. The scan for values of type `any` asked for each node alone: 25 of the 55 requests for a literal were its own. It now asks for 64 nodes at once, and that gives 30.4 requests for a literal. The limit goes down from 4 to 2.6. After a contained panic each node is asked alone, as before, so a panic still makes an unknown of one node only.
- Found besides: a row of `values-of-an-instance` was red where the folder for temporary files is not below this repository, because no `package.json` said that the program is a module. The program now has its own.
- Rows that do NOT run on GitHub, so its green says nothing about them. They run here, in the full check and the gate:
  - `tests/test-record.test.ts`, 12 rows: 9 that need a mount of their own (`ownMounts`) and 3 that need one inside another (`nestedMounts`). AppArmor on Ubuntu 26.04 forbids a namespace of users; a row that does run says so.
  - `tests/lean-wall-trial.test.ts`, 1 row: programs of the folder for temporary files may not be started. It needs a mount too.
- Left out on GitHub AND in our full check (profile `ci`) until D-21 ends: step 68 and the seven files `drt-mutation-real-runs`, `mutation-enumerate`, `-incremental`, `-ledger`, `-runner`, `-timeouts` and `-gate`. Only `TSL_CHECK_PROFILE=local` runs them.
- Near tests on this state: 17 files of the front end and the translator, 1,810 tests, green (empty-tuple, sibling-declarators, lower-panic*, panic-survivors, node-lacks, tsapi, front-hygiene and the others). Not run: outcomes and the whole suites.
- Not shown here: the limit on the chain and the round trips under Node 22 on GitHub's machine. The next run there shows both.

### 2027-01-01T19:05Z · obj-O6 · review → review (the condition of the coordinator)
- An answer of the checker for fewer nodes than were asked: a value of type `any` that got no place in it was taken for one with a harmless type. That was so since the scan asks for many nodes at once; the same hole stood in `symbolsAt` before this task, where an assumption about an early call vanished. Nobody has seen the checker answer so. The adapter now compares the two numbers in `typesAt` and `symbolsAt` (`oneForEach`, `tsapi.ts`) and asks each node alone where they differ. One row, seen red for the types before the repair, and red without the rule for the symbols.
- `check-test-types.mjs` had not run on 9b520ed04, and `spec-readers` is none of the nine quick checks. All nine and `outcomes` run on this head.
- The run on GitHub is 53182499458, on 9b520ed04 (branch `tsl/T-P6-829-run2`).

### 2027-01-01T23:53Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (review of the judged head c2371bc6a)
- **Reviewed:** the whole branch at 8d6889e8b, with cb3611363. Its 8 commits are on this head with the same patches.
- **An answer of the checker for fewer nodes than were asked** hides no value of type `any` and no early call: another length is asked again node by node, and a hole at one place counts as a panic at every caller. I cut the answers to their first entry in four more programs (6 to 10 cuts each), and codes, assumptions and outcomes stayed the same.
- **One older hole beside it:** `importTargets` and `symbolsAtPlaces` compare no numbers either. They are repaired on T-P6-860 with the function of this task.
- **The gate of place 1 is green:** 41 checks on a71272443, the same patches above T-P6-474 before that one was on main, and then on c2371bc6a, where the checks that main had changed ran again. Outside of `.plan/` the two differ only in spec/CHANGES.md. Its records: front 416 files, 24,266 tests; translate 470 files, 5,930; drt 52 files, 1,144; cli 133 files, 3,256. Many files were reused by their records from runs just before.
- **Not proven yet:** a complete run on GitHub with the last two repairs (8d6889e8b, and T-P6-865 for the row that passed its limit). The first run of main after the merge shows it; the box stays open until then.
- Not run: `pnpm check` (the sentinel's, §9.2); mutation tests.

### 2027-01-02T04:12Z · obj-O1 (reviewer) · done → done (the complete run on GitHub)
- Run 53223225566 on e673fc266, which has dc20e4223 in it, ended with success at 2027-01-02T04:10Z. I read the conclusion of the run and of its job `check` with `gh`. By the report of a7fb9eca0ca867727, who read the log: 1,365 of 1,365 test files passed, 42,123 rows passed and 14 were skipped.
- Skipped there by the owner's rule for CI, from the same report: step 68-test-time-budget, six test files on the mutation runner, and tests/mutation-gate.test.ts.
- The box of `pnpm check` stays open: this is no run on the machine of the owner.

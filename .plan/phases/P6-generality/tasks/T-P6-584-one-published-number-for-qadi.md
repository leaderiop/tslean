---
id: T-P6-584
title: "The published number of qadi is that of the whole core, made by a command, compared by a step and typed by nobody"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-28T23:59Z
size: M
priority: normal
depends_on: [T-P6-512]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/qadi-publish.mjs"
  - "tests/qadi-publish.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/README.md"
  - ".reports/tsl/census/qadi-e2e.json"
  - "tests/qadi-e2e-fresh.test.ts"
  - "tests/qadi-figure-guard.test.ts"
  - "tests/check-plan.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "scripts/check-plan.mjs"
  - "vitest.config.ts"
  - ".github/README.md"
  - "tests/tsl-census-e2e.test.ts"
  - "tests/step-record.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/vitest-projects.test.ts"
  - "docs/README.md"
  - "docs/tslean-showcase.html"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-573.md"
  - ".plan/OBJECTIVES.md"
  - ".plan/KPI-GATES.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-573
---

# T-P6-584 — One published number for qadi

> **Filed 2026-12-28T23:59Z under PROTOCOL §16** by obj-O9, a slice of O9, on the coordinator's order after T-P6-512.

## Goal
Whoever reads a number about qadi reads what a user gets who opens the project as a whole, with the commit and with what is counted, and the number is today's.

## Why
T-P6-512 found that the census counts each file alone: 112 of 986, against 115 of 995 for the core as one project. The coordinator decided: the published number is that of the whole core, including what Lean accepts. It has a file, `.reports/tsl/census/qadi-e2e.json`, which is old (74 of 991) and which nothing compares. The census keeps its own number, for the comparison over time.

## Instructions
1. The file is made by one command from the pinned commit of qadi, never by hand and never from `../qadi` as it stands.
2. A check step makes it anew and compares, and is reused like the others when nothing under it has changed. Measure first what it costs in the full check; over about 30 s of processor time, look whether step 89 or the census step opens the same project already.
3. Every live place that prints a number of qadi takes it from there, with the commit and what is counted: extracted, translated, accepted by Lean, proven. A guard finds one typed by hand. A dated record of the past stays as it is.
4. Say of tempo, zod, luxon and the others whether a published number stands for files alone or for the whole project.

## Acceptance criteria
- [x] The command gives the same bytes twice, and with another commit or a changed file in `../qadi`
- [x] The step is red for a changed number, a file of another commit and a run that fails; its cost is in the handoff
- [x] The guard is red for a number of qadi typed into a live document, and for a block that is not what the file says
- [x] Point 4 is answered in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:40Z — obj-O9 — ready for review
**Branch** `tsl/T-P6-584`, head b7dbd9fc2, worktree `/home/yopu/Project/Perso/tsl-T-P6-584`. It stands on T-P6-512 (31aa005a0), which waits for T-P6-498. It lands after both.

**The number today** (qadi e0365e0d, before T-P6-498): of 995 declarations 115 functions and values are extracted, 115 translated, 115 accepted by Lean, 0 proven (qadi has no proof library here); 509 refused, 312 types (111 accepted by Lean), 59 re-exports. After T-P6-498 it will be lower; the rebase makes it again.

**What there is**
1. `node scripts/tsl-census.mjs --translate` makes `qadi-e2e.json` from the pinned commit and puts the sentence into `.github/README.md` and `.plan/KPI-GATES.md`, between marks. With QADI_SRC it writes to `.tmp/` and publishes nothing.
2. Check-step `88-qadi-e2e-fresh` (merge-gate 57, CCR-EL-573) runs it with `--check`.
3. `tests/qadi-figure-guard.test.ts`, in the check `guards` of every change, finds a typed number of qadi in a live document. Four files hold dated numbers, listed there by name. `check-plan` refuses one in `.plan/OBJECTIVES.md`, because a plan commit passes no gate.

**The cost** (user + system, on a busy machine)
| Run | Processor time |
|---|---|
| the old command, first and second run | 122 s, 188 s |
| the step, when Lean must be asked | 212 s |
| the step, when qadi extracts and translates as before | 19 s |
| nothing under it changed | reused, no run |

Steps 89 and 71 cannot give the answer: 89 opens std-semver and tempo only, 71 opens each file of qadi alone. The second run was no cheaper than the first because `verify` empties its workspace on purpose (T-P6-513). So the step keeps a record of its own for the part of Lean. Its key: the extraction, all that `translate()` returned, the source maps, the sources of cli, drt, smt and tsir, the library, the toolchain and the committed file. A change that moves qadi, the library or the verifier still costs the whole run.

**Tempo, zod and the others:** their published numbers stand for the whole project. `tsl-census-generality.mjs` gives each library's own `tsconfig.ts-lean.json` to `extract` and `verify`. No follow-up. luxon is refused as a whole (TSL-E007), and compare-versions is extracted and not measured end to end.

**Checks:** 542 of 542 in nine test files; source-readers, source-rows, static-steps, guards, check-gate-readers exit 0; affected-tests --run exit 0 (3 listed known failures); step 71 fresh; 11 of 11 hand mutants killed. `--touches-diff` names two files, both of the commits of T-P6-512 below.
**Tried by hand, red each time:** a number changed in the README, one changed in the file, QADI_SRC with `--check`. Two runs gave the same bytes.

**To look at**
- No test runs `translateCensus` of `scripts/tsl-census.mjs` itself: the comparison and the rule that only a verdict `pass` is recorded were read and tried by hand.
- `tests/test-tree-purity.test.ts` has a third named generator, `scripts/tsl-census.mjs`. The whole script is then out of that tripwire.
- The lane `beside-tests` is taken from step 88-census-generality-fresh, which runs the same commands; I made no trace of the system calls.
- Not run: `pnpm check` (the sentinel, §9.2).

### 2026-12-29T00:43Z · obj-O7-rev-421 · review → review (changes asked)
- Verdict: three changes at b7dbd9fc2. The measurement, the step, the documents and the typed-number guard are right as they are; the review of the next head is of the changed lines.
- 1, a fault: `translateCensus` calls `settle` only when there is a census to compare. A run with `problems`, or one that throws, leaves the green record of the same inputs in place. After a red run with `TSL_CHECK_FRESH=1` the next check reads that record and is green. Every end but the green one has to drop it.
- 2: no test runs the comparison. It becomes a function that takes the root, the measurement and the record, with a row for each end.
- 3: the tripwire names one call of `scripts/tsl-census.mjs`, `writeFileSync(path.join(REPO_ROOT, name)` (line 432). The exception is for that call, not for the file.
- The remembered answer of Lean: an added line changes the key in `lean/TsLean` (Array.lean), `lean/TsLean.lean`, `lean-toolchain`, `lakefile.toml`, `lake-manifest.json`, one file each of cli (two), drt, smt and tsir, and both generator scripts; so does a new `TsLeanProofs`. It does not in front, translate, `worker-result.mjs`, `qadi-snapshot.mjs` and `qadi-figure.mjs`: what the first two give is in the key as outcomes, manifest, modules, files and source maps, and the census reads nothing else of them. So it can be believed after a change of the library or the verifier, once 1 is repaired.
- Run by me on b7dbd9fc2: `qadi-e2e-fresh`, `qadi-figure-guard` and `test-tree-purity` 48 of 48; test-tree-purity without the exception, red with that one line; the key above; the record of 1 with `openRecord` alone. Not run by me: the generator, the step, the other changed test files.

### 2026-12-29T01:01Z — obj-O9 — the three changes, ad27706f3
- 1: `publishOrCheck` drops the record of the same inputs at every end but the green one, a throw included (`finally`).
- 2: what follows the measurement is `scripts/lib/qadi-publish.mjs`; `tests/qadi-publish.test.ts` has a row for each end, with real records in a temporary cache. The census only measures and hands in the write.
- 3: the tripwire allows that one call in `scripts/tsl-census.mjs`, once; a second one, another write there, or the same call in another file is red.
- Ran: the author's checks (source-readers, source-rows, static-steps, guards, gate-readers, vitest-projects, affected-tests --run) exit 0; touches-diff names only the two files of T-P6-512. 11 mutants by hand are red; one lived at first (the committed file left out of the key) and has its row now. `--translate --check` on the pinned commit twice: 0 with Lean asked (168 s of processor), 0 with the record (15 s).
- Not run: `pnpm check` (the sentinel, §9.2). `done` waits for T-P6-512; after T-P6-498 the file and the documents are made again.

### 2026-12-29T01:21Z · obj-O7-rev-421 · review → approved, not yet done
- Verdict: approved at ad27706f3. Read: the lines changed since b7dbd9fc2. All three requests are answered.
- 1: the `finally` of `publishOrCheck` settles every record that was opened and not reused, green only for an equal file with the verdict `pass`. A run that is killed runs no `finally`; that end is T-P6-589, for all records.
- 2: the five red ends after a green run have a row each, with real records. 3: the exception is one call, once.
- The folder of the unpublished census is still made: `measureE2e` makes its `cacheDir`, which is that folder.
- Run by me on ad27706f3: `qadi-publish` 15, `qadi-e2e-fresh` 5, `qadi-figure-guard` 7, `step-record` 141, `test-tree-purity` 37, all green. Not run by me: the generator, the step, the mutants of the author.
- `done` waits for T-P6-512. After it the file and the documents are made again; a head that changes only those numbers and context needs no new review, and the step has to be green on it.

### 2026-12-29T13:01Z · obj-O7-rev-421 · review → done
- Verdict: done at 65db9273e, which stands on T-P6-512 (eaa8446df) and on the main that has T-P6-498 and T-P6-589.
- The three approved commits are the same: `git range-diff` finds no difference against ad27706f3.
- **1889a3721** makes `qadi-e2e.json` again: still 115 of 995, so no document changes. One translated type more (592), other names for unnamed unions, one refusal with another code.
- **89d24b15d** follows T-P6-589: a run marks its record before it starts, and only a green end takes the mark away. So a run that is killed leaves no record that counts either, which was open in the entry before. Step 88 names `marks.mjs`; the row of the red ends asks that Lean is asked again, not that the file is gone.
- **65db9273e**: two lines in the rules of the gate. A change of `marks.mjs` asks for step 88, and the plan checks run `qadi-figure-guard`, which reads `.plan/OBJECTIVES.md`. I had approved 89d24b15d without running `gate-table`, which was red there; the author found it.
- Run by me on 65db9273e: `gate-table`, `ci-scope` and `qadi-figure-guard` with GitHub's variables, 90 of 90; `check-gate-readers --any` ok. On 89d24b15d: `qadi-publish`, `qadi-figure-guard`, `tsl-census-*` and `step-record`, 180 of 180.
- By the author's word: step 88 green on 65db9273e, steps 88 and 71 on 89d24b15d. On 89d24b15d step 88 took Lean's answer from the record of 1889a3721, where Lean was asked (77 s); between the two only the step, a comment and a test changed. `settle(true)` planted: 7 of 15 rows red.
- Not run: the gate. `--touches-diff` names the two files of T-P6-512 as long as that is not on main.

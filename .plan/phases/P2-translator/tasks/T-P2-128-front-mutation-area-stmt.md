---
id: T-P2-128
title: "Front mutation area stmt: 3 files reaches a strict full-denominator score ≥ 80 on a cold narrowed run (T-P2-64 area 7 of 14)"
phase: P2
lane: front
status: done
owner: wf73-impl-T-P2-128
claimed_at: "2026-12-13T17:28:22Z"
size: L
priority: normal
depends_on: [T-P2-95, T-P2-109, T-P2-120, T-P2-121]
human_gate: null
touches:
  - "packages/front/test/mutation-stmt*.test.ts"
  - "packages/front/test/fixtures/mutation-stmt*/**"
kpis: []
adrs: []
evidence: []
---

# T-P2-128 — Front mutation area `stmt`

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) Decisions 1, 8, 9, 10. Filed by wf49-impl-T-P2-64 (T-P2-64 instruction 1, PROTOCOL §6 step 5) from T-P2-64's census; T-P2-64 depends on it.

## Goal

The area `packages/front/src/lower/stmt.ts`, `packages/front/src/lower/context.ts`, `packages/front/src/lower/gen.ts` reaches a **strict full-denominator** score ≥ 80 over its enumerated mutants, measured by a **cold, non-incremental** run narrowed to the area at the branch's own head (D-15 Decision 1). This is a work unit: its acceptance is progress evidence, not a claim about the file or the package. The package claim is T-P2-64's attestation.

## Why (measured)

T-P2-64's census (`node scripts/mutation-enumerate.mjs --package front --json --timing`, `main` c641b568, 2026-12-12; T-P2-102's 45 dry-run failures passed through `TSL_STRYKER_SKIP_FILE`, see T-P2-120): the area has **1737 mutants, 1474 static** (1422 hybrid, 52 only-static), 263 non-static, 0 NoCoverage. Per file: `lower/stmt.ts` 1413 (1181 static); `lower/context.ts` 178 (168 static); `lower/gen.ts` 146 (125 static). Front runs without `ignoreStatic` (profile `iterate` and `audit` alike), so each static mutant runs every test (7,762 tests, net 1,321 s at the census): the area's summed covering-test time is 541 machine-h (survivor bound), about **422 machine-h** for one run with T-P2-99's k = 0.78. That is why it waits on T-P2-121 (front's static mutants) and T-P2-120 (the dry run). No front mutation run has ever completed, so no per-file score exists: the areas are ordered by mutant count, largest first (T-P2-64's handoff has the census table).

## Read first

- `.tasks/decisions/D-15-mutation-ledger.md` Decisions 1, 7, 8, 9, 10; T-P2-64's handoff (census); T-P2-121's handoff (the static count after its change).
- T-P2-95's `fullDenominatorScore` in `stryker.config.gate.mjs`; `.plan/mutation-equivalents.json` (T-P2-109).
- T-P2-111 (a cold area run, with the report checks) and T-P2-63's handoff (golden-of-observable-output kills for data tables).

## Deliverables

- New in-process test files `packages/front/test/mutation-stmt*.test.ts` (fixtures under `packages/front/test/fixtures/mutation-stmt*/`) if the first cold run is below 80.
- The handoff entry: head commit, command, standard and strict scores, counts, timeout split, report sha256 and path, and the byte-equality and enumeration checks below.

## Instructions

1. Re-run the enumerator narrowed to the area at the head (`node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/stmt.ts,packages/front/src/lower/context.ts,packages/front/src/lower/gen.ts --json --timing`) and project the run's cost from its covering-test time before starting. If it is still above about 100 machine-h, stop and report (§10) instead of starting.
2. Run `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/stmt.ts,packages/front/src/lower/context.ts,packages/front/src/lower/gen.ts npx stryker run stryker.config.mjs` with `TSL_STRYKER_INCREMENTAL` unset and no `incremental.json` present (a cold run), detached (nohup, exit file, repeated foreground `timeout 540` polls), under the §14 load guard and the Stryker cap of 3. Copy the JSON report to `.tmp/` in the worktree and record its sha256.
3. Check the report: every `files[*].source` and `testFiles[*].source` equals `git show <head>:<path>`; the mutant set equals step 1's enumeration.
4. Compute the strict full-denominator score with `fullDenominatorScore`: detected = Killed + `Hit limit reached` Timeouts + time-based Timeouts re-confirmed at 1-minute load ≤ 24 with `timeoutFactor` ×2 (D-15 Decision 9); denominator = every enumerated mutant. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109).
5. If the strict score is below 80, kill survivors in the new files above (assert behaviour the spec or a model states, not the mutant's text; a data row of a built-in or adapter table is killed by a test that reads that row's observable effect; spawn no process; check each kill by applying the mutant alone and restoring the source), then repeat steps 2 to 4 once at the new head.

> **§6.3 amendment (D-16 Transition, 2026-12-14; applied by the §9 reviewer wf73-rev-T-P2-128, the next agent spawned for this task):** the area is **front-rest** (D-16 decision 2(c), advisory). The task becomes a **test-only landing**: the 5-file test diff lands; each kill is listed as `mutation -> killing test` (hand-applied); `npx vitest run packages/front` green; `packages/*/src` and `stryker.config*` diffs empty; through the merge train. The ≥ 80 cold-run criterion is removed (its run, which was live when D-16 landed, is progress evidence only), and no further Stryker run is started.

## Acceptance criteria

- [x] ~~the final **cold, non-incremental** run at the branch head reaches a strict full-denominator score ≥ 80 over the enumerated mutants; cite the head commit, the command, the standard and the strict score, the Killed/Survived/NoCoverage/RuntimeError/Timeout (Hit-limit vs time-based) counts, the report path and sha256~~ removed by the D-16 amendment above (run 3 at `2a84416c0`, strict 84.49, kept as progress evidence only)
- [x] ~~every report source and test file is byte-equal to `git show <head>:<path>`, and the mutant set equals the enumeration at the head (cite both results)~~ removed by the D-16 amendment above (checked anyway as progress evidence)
- [x] each kill of the new test file is listed as `mutation -> killing test`, verified by hand-applying the mutant (D-16 amendment)
- [x] `npx vitest run packages/front` green
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- An incremental run, a run at another commit, or a report copied from another worktree is not acceptance evidence (D-15 Decisions 1 and 7). Line-range slices of a file are not an area (cut-spanning mutants, D-15 Findings).
- A handoff-only equivalent never adjusts the score (D-15 Decision 10); more than 2 % registered equivalents in front stops for an owner decision. `// Stryker disable` stays forbidden.
- Without T-P2-120 the committed config's dry run fails (45 source-text tests); a run with a private `TSL_STRYKER_SKIP_FILE` is not acceptance evidence.
- New test files that spawn processes must be classified (`vitest.config.ts` `SPAWNING_TESTS`, `tests/vitest-projects.test.ts` rule (d)); prefer in-process tests.

## Out of scope

- `src` and Stryker config changes; the other areas; the package attestation (T-P2-64).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf49-impl-T-P2-64 · created
- Filed by T-P2-64 instruction 1 from its census (area 7 of 14, by mutant count).

### 2026-12-14T21:56Z · wf73-impl-T-P2-128 · in-progress → review
- Did: instructions 1 to 5. The first cold run (run 2, `ecb2acccf`) scored strict **79.35** (< 80), so I added one in-process test file and two fixtures (commit `2a84416c0`): `packages/front/test/mutation-stmt.test.ts` (6 tests), `packages/front/test/fixtures/mutation-stmt/{input.ts,tsconfig.json}` (statement forms of `lower/stmt.ts` no front test reached: the `default` statement refusal, `++` of a non-place, a logical assignment to an element, the three switch fall-through refusals, the for…of head refusals, unknown/outside `break`/`continue`, a destructuring catch binding, a tuple rest parameter and its call, `**=`, a parenthesized assignment statement, `continue` of an outer label, and the hoisted-update prefix rule on a sibling field/element), `packages/front/test/fixtures/mutation-stmt-gen/{input.ts,tsconfig.json}` (two located TSL-E401 Effect.gen refusals of `lower/gen.ts`, and the block-lambda captures of an assign-only block and a for…of block), plus direct tests of the `lower/context.ts` invariants (`bug`, `reserveLocalId` twice, `beginDeclaration` with locals in scope). No source, config or other file changed. Each test extracts its fixture itself, one test per fixture: a test that read another test's cached extraction would carry no per-test coverage in the mutation run and kill nothing (`adapter-effect.test.ts`, which pins the same Effect refusals, is a SPAWNING_TESTS file and is excluded from mutation runs, which is why gen.ts's refusals had no covering test). Then repeated instructions 2 to 4 once at the new head (run 3).
- Instruction 1 (cost projection): `node scripts/mutation-enumerate.mjs --package front --mutate packages/front/src/lower/stmt.ts,packages/front/src/lower/context.ts,packages/front/src/lower/gen.ts --json --timing` at `ecb2acccf448756040f6f7b42264b9b809578017` (2026-12-13, prior session of this owner) → exit 0; dry run 7,330 tests. **1,734 mutants** (census 1,737), **21 static** (21 hybrid, 0 only-static; census 1,474: T-P2-121's reduction), plan `Run` for all; 97 with no covering test. Per file: stmt.ts 1,413 (21 static, 66 uncovered, median 67 covering tests), context.ts 175 (0, 10, median 1,570), gen.ts 146 (0, 21, median 98); 633,381 (mutant, test) pairs. `netTime` 405,154,097 ms = **112.5 machine-h** (survivor bound); k = 0.78 → **about 88 machine-h**, under the 100 machine-h stop line, so instruction 2 ran. Output `.tmp/enum.json` (scratch), sha256 `98b8add8e43f916ad25b6e3604464155482ce1044cdb9c98c2bd3511fcddc479`. Front `src` and `stryker.config.*` are byte-identical between `ecb2acccf` and `2a84416c0` (`git diff --stat ecb2acccf 2a84416c0 -- packages/front/src 'stryker.config.*'` empty), so that enumeration is the mutant set at the final head too (and run 3's report keys equal it, below).
- Run 1 (prior session, `ecb2acccf`): its log stops at 2026-12-13 ~21:57Z at 244/1,734 (0 survived, 8 timed out) and no process remained after the machine reboot of 2026-12-14 ~01:56Z; no report; not evidence.
- Run 2 (first complete cold run, **not** the acceptance run): same command as below at `ecb2acccf448756040f6f7b42264b9b809578017`, clean tree, started 2026-12-14T04:18:30Z at 1-minute load 22.24 with 2 other Stryker-class runs live (this was the third), 564 min. Standard 79.76, **strict 79.35** (1,376 / 1,734): Killed 1,374, Survived 254, NoCoverage 97, RuntimeError 0, Timeout 9 (2 hit-limit, 7 time-based, none re-confirmed). Report `.tmp/run2/mutation.json`, sha256 `4c98d2d25ff8d8a0aa4ff3060d8fc92cc1c849f00f557112a09330a7aa343ca2`; sources 3/3 and 121 test files byte-equal to `git show ecb2acccf:<path>`; mutant set = enumeration (1,734/1,734, 0 extra, 0 missing).
- Survivor work (instruction 5): every one of run 2's 360 undetected mutants (Survived, NoCoverage, Timeout) applied alone to the source (spliced from the report's own source text), `npx vitest run packages/front/test/mutation-stmt.test.ts`, source restored (scratch script; `git status` clean after): **93 killed** by the new file (55 NoCoverage, 35 Survived, 3 Timeout), 267 not. Results `.tmp/measure1.tsv`.
- **Acceptance run (run 3)**: `TSL_STRYKER_PACKAGE=front TSL_STRYKER_MUTATE=packages/front/src/lower/stmt.ts,packages/front/src/lower/context.ts,packages/front/src/lower/gen.ts npx stryker run stryker.config.mjs`, `TSL_STRYKER_INCREMENTAL` unset, no `.reports/tmp/stryker/front/incremental.json` (checked by the launch script), cold, default concurrency 4, at head **`2a84416c098253ecd0e80d480d9bc603fa840060`**, clean tree (`git status --porcelain` empty), started 2026-12-14T14:11:23Z at 1-minute load 23.81 with 2 other Stryker-class runs live (`pgrep -xc stryker` + the runner's worker pattern; this was the third), detached; dry run 7,336 tests (7,330 + the 6 new) in 15 min 47 s; done in 464 min, exit 0.
  - **Standard 85.24, strict full-denominator 84.49** (`fullDenominatorScore` of `stryker.config.gate.mjs` with the enumeration above and the committed register `.plan/mutation-equivalents.json`, which has 0 entries: detected 1,465 / total 1,734).
  - Counts: Killed 1,462, Survived 215, NoCoverage 41, RuntimeError 0, CompileError 0, Ignored 0, Timeout 16 = **3 Hit limit reached** (detected) + **13 time-based** (counted undetected; none re-confirmed: the score clears 80 without them). Per file (Stryker): stmt.ts 86.41 (1,206 K / 15 T / 163 S / 29 NC), context.ts 89.14 (155 / 1 / 16 / 3), gen.ts 69.18 (101 / 0 / 36 / 9).
  - Report `.reports/tmp/stryker/front/mutation.json`, copied to `.tmp/run3/mutation.json` in the worktree, sha256 **`e87f003af384bb5bf4d740ac6e0f2fa1d90a7a965fc4f4d22751dbe4f6ad7014`**; log `.tmp/run3/run.log`.
  - Byte-equality: every `files[*].source` (3) and `testFiles[*].source` (122) equals `git show 2a84416c0:<path>` → 0 mismatches. Mutant set: report keys (`mutantKey` of `scripts/mutation-enumerate.mjs`) = enumeration keys, 1,734 = 1,734, 0 only-in-report, 0 only-in-enumeration.
- Acceptance:
  - strict ≥ 80 on the final cold run → **84.49** (above) ✔
  - byte-equal sources and mutant set = enumeration → 0 mismatches, 1,734/1,734 (above) ✔
  - `npx vitest run packages/front` at `2a84416c0` → exit 0, **138 files, 8,256 tests passed** ✔
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty ✔
  - `pnpm check` exits 0 → deferred to §9 step 5 (or the merge train §9.1)
- Cheap gates (at `2a84416c0`, before this entry): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (692 tasks valid, warnings only: the branch's stale trackers and the T-P6-05/T-P6-07 overlap, not mine); `npx vitest run tests/vitest-projects.test.ts packages/front/test/mutation-stmt.test.ts` → 2 files, 13 tests passed (the new file reaches no child-process API: unit project, not SPAWNING_TESTS). Check-steps: none applies (the diff adds only front tests and their fixtures; no refusal code, extraction outcome of a corpus, TSIR, translator output or Lean input changes). Generators: none.
- Implementer mutations (each applied alone to the worktree source, `npx vitest run packages/front/test/mutation-stmt.test.ts`, source restored; all killed): stmt.ts:201 default refusal message → `""` and code → `""`; stmt.ts:432 paren unwrap removed; stmt.ts:465 `++` non-place refusal removed; stmt.ts:601 `a.name === b.name` → `!==`; stmt.ts:602 `return false` → `true`; stmt.ts:850 / 879 fall-through refusals removed; stmt.ts:1030 / 1046 for…of head refusals removed; stmt.ts:1178 / 1192 message and code → `""`; stmt.ts:1183 / 1200 unknown-label refusals removed; stmt.ts:1220 catch-pattern refusal removed; stmt.ts:304 bug message → `""`; gen.ts:40 / 43 refusals removed and their code / message → `""`; gen.ts:97 for…of binding not bound; gen.ts:101 `!==` → `===`; gen.ts:102 assigned root not used; context.ts:235 / 242 / 277 messages → `""`; context.ts:276 `bug` returns; context.ts:337 tuple-rest call message → `""` → **30/30 killed** by `mutation-stmt.test.ts` (log `.tmp/mutate2.log`). The 267 run-2 mutants the file does not kill are left for the package attestation; among them are unreachable internal-error and defensive branches (e.g. stmt.ts:186–193 `YieldExpression` as a statement, gen.ts:46 a function expression without a body, gen.ts:98 a catch binding inside a block whose `try` is refused); none is registered as equivalent (D-15 Decision 10).
- Probes: the fixture forms were first probed at `extractProgram` (outcome and diagnostic dump) before the assertions were written. Flakes: none. Regenerated artifacts: unchanged.
- Deviations: 1. The orchestration prompt framed this as a reviewer change request; the handoff log had no reviewer entry (only the `in-progress` flip from the prior session of this owner), so the work was instructions 1 to 5 of the task. 2. Instruction 1's enumeration is the prior session's at `ecb2acccf` (not re-run at `2a84416c0`): the mutated sources and Stryker config are byte-identical between the two commits, and run 3's mutant set is checked against it directly. 3. The acceptance run's head is `2a84416c0`; this entry is committed after it and changes only this task file (no report source or test file). 4. §14 counting: I counted Stryker runs with `pgrep -xc stryker` plus `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`, since `pgrep -fc 'exec stryker run'` misses runs whose process title is `stryker` (as T-P2-133 reported). 5. The branch is based on `1ec4ae6c3`; it is not rebased (the reviewer rebases, §9 step 5).
- Next: review. Scratch evidence in the worktree's `.tmp/` (`enum.json`, `run2/`, `run3/`, `measure1.tsv`, `mutate2.log`).

### 2026-12-14T22:10Z · wf73-rev-T-P2-128 · review (approved (train))
- Verdict: **approved (train)**. Rebased onto `main` `ceb80b05f` (clean, no conflicts); reviewed head `1d0ec8848` + this entry. Status stays `review`; the merge train runs the full gate and merges (§9.1).
- D-16 (plan commit `77a8bb623`, landed while run 3 was live): `lower/stmt.ts`, `lower/context.ts` and `lower/gen.ts` are front-rest (advisory). Its Transition table prescribes for T-P2-128 a §6.3 amendment to a test-only landing, delivered through the next spawned agent and checked present by the §9 reviewer. It was not present, so I applied it verbatim to this file (amendment note above the acceptance criteria; the two score criteria struck as removed, the hand-applied-kills criterion added). No Stryker or mutation-enumerate run was started by this review (D-16 decision 3).
- §9 step 1: diff `main...HEAD` = this task file, `packages/front/test/mutation-stmt.test.ts`, `packages/front/test/fixtures/mutation-stmt{,-gen}/{input.ts,tsconfig.json}`: all inside `touches`; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` → empty; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Tests are in-process (no child-process API), assert located refusal codes and explanations, outcomes and block-lambda captures at `extractProgram`, not mutant text. Deviations judged: (1) no prior reviewer entry: confirmed, harmless; (2) enumeration from `ecb2acccf`: `git diff --stat ecb2acccf 2a84416c0 -- packages/front/src 'stryker.config.*' scripts` empty, accepted; (3) run 1 lost at reboot: not used as evidence, accepted; (4) acceptance head `2a84416c0`, later commit task-file only: confirmed; (5) Stryker counting with `pgrep -xc stryker` + worker pattern: correct count (D-16 Facts record the same miss); run 3 started as the third Stryker-class process, legal under the cap of 3 the implementer's prompt named, above the cap of 2 set later on 2026-12-14 — moot now, the run is progress evidence only; (6) not rebased: rebased here; (7) load-guard waits: no finding.
- §9 step 2 (re-run): run-3 report re-verified independently (private script importing `fullDenominatorScore` and `mutantKey`): `.tmp/run3/mutation.json` sha256 `e87f003af384bb5bf4d740ac6e0f2fa1d90a7a965fc4f4d22751dbe4f6ad7014` ✔; 3 source + 122 test files byte-equal to `git show 2a84416c0:<path>` (0 mismatches); report keys = enumeration keys 1,734/1,734 (0 extra, 0 missing); register 0 entries; Killed 1,462 / Survived 215 / NoCoverage 41 / Timeout 16 (3 hit-limit, 13 time-based, 0 confirmed); standard 85.24, strict **84.49** (1,465/1,734): matches the implementer's entry. Progress evidence only (D-16). `npx vitest run packages/front/test/mutation-stmt.test.ts` → 6 passed (before and after the rebase).
- §9 step 3 (independent probes, each applied alone, `npx vitest run packages/front/test/mutation-stmt.test.ts`, source restored, `git status` clean after): stmt.ts `isStrictPrefix(...)` call → `true` → killed; `isStrictPrefix` local base `return false` → `true` → killed; `hasIndex` → `return true` → killed; default-after-case `pending.length > 0` → `> 1` → killed; case fall-through `completesNormally` → `false` → killed; last-case `pending.length > 0` → `false` → killed; for…of `var` guard never true → killed; `continue` label guard disabled → killed; `continue` outside `loopDepth === 0` → `< 0` → killed; catch pattern `!==` guard inverted → killed; `++` non-place guard → `false` → killed; `samePlace` name check removed → killed; gen.ts asterisk check dropped → killed; parameters `> 0` → `> 1` → killed; captures `var` use removed → killed; `let` not bound → killed; context.ts `locals.size !== 0` → `> 2` → killed; `ids.add` removed → killed; `issued(ctx).clear()` removed → killed. Survivors of the new file alone: for…of `declarations.length !== 1` → `> 1` (0 declarations is a parse error: unreachable); `break` outside `&&` → `||` (killed by `lower-stmt.test.ts`, 3 failed); gen.ts `id.startsWith("l:")` filter removed (survives `mutation-stmt`, `block-lambda`, `lower-gen` tests: a pre-existing gap of front-rest gen.ts, advisory under D-16, not a defect of this diff). Test/fixture probes: expected E236 → E230 → fails; captures `["l:xs"]` → `[]` → fails; explanation text altered → fails; fixture `debugger` removed → fails; sibling update made a prefix write → fails; sibling expected code E314 → E215 → fails; loop body reading `xs.length` instead of `x` → still passes (captures unchanged: correct, not a gap). 19/22 source probes killed by the new file, 20/22 by the front suite.
- §9 step 4 / pre-merge gate on the rebased tree (`1d0ec8848`): `npx vitest run packages/front` → exit 0, **145 files, 8,339 tests passed** (478 s, load 23.8); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (706 tasks valid; warnings only: the branch's stale tracker and the T-P2-64 touch overlaps, which T-P2-64's `depends_on` orders); `npx vitest run tests/vitest-projects.test.ts packages/front/test/mutation-stmt.test.ts` → 2 files, 13 passed (unit project, not SPAWNING_TESTS). Check-steps: none applies (front tests and fixtures only; no refusal code, corpus outcome, TSIR, translator or Lean input changes). Regenerated artifacts: none listed, R4 nothing to run. Spec: unchanged.
- `pnpm check` exits 0 → the merge train's full gate (§9.1); baseline-only: n/a (no full run by this reviewer).
- Flakes: none. Load at gate start 19.2–23.8.
train: ready

### 2026-12-14T22:57Z · wf73-train-3 · review → done
- full gate: train wf73-train-3, pnpm check exit 0 (baseline-only: ratchet 16412 tests, 0 unexpected, the 3 KNOWN-FAILURE evaluate-decision.differential tests) on stack top ff1fb7616 over main ceb80b05f. Train: T-P2-132, T-P2-128 (stack order).
- First full run on the same stack top aborted at check-step 14-determinism (`fixtures/apps/volume-quote.ts extraction diagnostic: first differing byte offset 0`; run-check is fail-fast, 5 steps run); that step re-run alone → exit 0, 51 fixtures passed (load 18.80 at start, 20.43 at end): load flake per §11.10, the test-only diff does not reach its input. The second full run is the gate (load 19.91 at start).
- R4: no carried task lists a regenerated artifact; nothing regenerated.
- Main moved during the gate by `da4e131b5` (plan-only: files T-P6-48, `.plan/TRACKER.md`); per §9.1 step 6 the stack was re-applied onto it (tree = gated tree + that commit) and `node scripts/check-plan.mjs` → exit 0 (707 tasks valid, warnings only).
- Status: done; merged `--ff-only` by the train under the §5 lock.

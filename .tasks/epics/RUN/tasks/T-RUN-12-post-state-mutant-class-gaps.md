---
id: T-RUN-12
title: "Close the T-RUN-11 gaps in the post-state mutant class: a `post-long` mutant, a spawn test for `main()`'s `0 targets` exit (also under `--list`) and the `error` status of a non-compiling post mutant, the corpus path run for real, and the per-class synthetic fallback decided"
phase: RUN
lane: drt
status: done
owner: claude-run12-implementer
claimed_at: 2026-10-08T11:03:32Z
size: M
priority: normal
depends_on: [T-RUN-11]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "tests/drt-mutation-post-state.test.ts"
  - "packages/cli/test/support/drt-post-state-program.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-012]
evidence: []
ccr: null
decision: [D-06]
findings: [C06.12]
fulfils: []
relates: [T-RUN-06, T-RUN-07, T-RUN-11, T-OUT-03, T-P3-10, T-P0-48, T-P4-07]
---

# T-RUN-12 — Close the T-RUN-11 gaps in the post-state mutant class

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-RUN-11 reviewer's "Open" items 1 to 3 and the implementer's "Open / gaps" (merged on `main` @ e0481472; handoff in `.tasks/epics/RUN/tasks/T-RUN-11-post-state-mutant-class.md`; `[claude-gapfiller3]`). **Checked first:** `rg -n "post-long|0 targets|per-class|synthetic fallback|stillborn" .tasks/epics .plan/phases` finds only T-RUN-11 itself (the `0 targets` rule and its pure helper tests) and T-RUN-04's unrelated `stillborn` wording; T-RUN-07 regenerates `mutation.json` and owns its staleness gate, not the class; T-P3-10 / T-P0-48 (backward functions in the corpus) say nothing about the mutation script. No open task covers any of the four items, so one task. **Ordering:** T-RUN-07 (regenerates `.reports/tsl/drt/mutation.json`, `scripts/drt-mutation.mjs` in its `touches`) `depends_on` this task, so the report is regenerated once, after the class is final (a new `post-long` mutant changes it); the plan edit that adds the edge is in the filing commit.

## Goal
`node scripts/drt-mutation.mjs` measures the post-state channel completely and is itself tested where T-RUN-11 left it to hand checks:

1. **`post-long`**: a fifth mutant class, the oracle's `encPost` list gains one extra value (the mirror of `post-short`), expected to be detected as a harness failure naming the wrong size, never as agreement. A harness that took an extra post value for agreement (`compare.ts` checking `post.length >= mutated.length`) now fails the class. The reviewer proved the gap: with that mutation of `packages/drt/src/compare.ts` the T-RUN-11 run is 11/11 killed.
2. **`main()` is tested.** A spawn test runs the script as a process against a root with no backward function and no usable synthetic program (a stubbed empty program): `--list` and a run both exit 1 with `drt-mutation: post-X: 0 targets ...` for each empty class, before any build; and a post mutant whose edit does not compile is reported with status `error`, counted in the exit code (1), never `stillborn`. Today the pure helpers (`emptyPostClasses`, `emptyPostMessages`, `judgePost`) are tested, but `main()` and `runMutant`'s error path are only confirmed by hand (reviewer mutations m09, m10, m11 survived).
3. **The corpus path of the class runs for real.** Today only the pure enumerator and judge cover it, because the corpus has no backward function. A test builds a scratch repository root whose corpus (`lean/TsLeanCorpus/Apps/<M>.lean` + `Apps/<M>/Oracle.lean`) contains the synthetic backward program as an app, and runs the real `--only post-` against that root once: `postTargets` picks `program: "corpus"`, `runMutant` applies the multi-file edits, `judgePost` kills every mutant. This is the run the T-RUN-11 implementer left to "the first task that admits a mutated parameter"; it needs no front-end change, only a corpus-shaped root.
4. **The per-class synthetic fallback is decided, with the reason recorded in the script header and the handoff.** Today a class with no corpus target fails loudly (`0 targets`) even when the synthetic program has one, once the corpus has any backward function. Decide between (a) keep: the corpus is authoritative, an empty class in a non-empty corpus is a signal that the corpus lost a shape (a function that throws after a write) and must fail loudly; (b) fall back per class to the synthetic program for that class only, reported as `(synthetic)` in `--list` and in the report's `postState.targets`. Whichever is chosen, a test pins it with a corpus that has a backward function but no throwing one.

## Why
- **The class is the measure of the channel, so it must not have a blind direction.** `post-short` catches a harness that accepts a short post list; the symmetric `post-long` was not enumerated (T-RUN-11 reviewer's probe G: a long post list treated as agreement passes all 11 mutants).
- **A guard that is only confirmed by hand is not a guard.** The `0 targets` exit is the point of T-RUN-11's "never let the class be empty and green" pitfall, and the pure tests cannot see `main()`: the reviewer's mutants "`--list` ignores an empty class" and "the run ignores it" survived the pure file and were killed only by a manual run with a bogus class. The `error` status (deviation 4 of T-RUN-11: an enumeration defect must not remove a mutant silently) is likewise confirmed by one hand run.
- **An unexercised path rots.** The corpus path (oracle files read from `Apps/<M>/Oracle.lean`, multi-file edits through `runMutant`) is the one that will run when T-P3-10 gives the corpus a backward function; it should have run once before then.
- **The fallback question has a deadline.** It is cheap to decide now and expensive to discover when the corpus gains its first backward function and the class goes red for a reason nobody recorded.

## Findings addressed
- C06.12: closed in full.

## Decision
- **D-06 / ADR-EL-014** (the harness mutation score is KPI TSL-S3): no re-decision; this completes the class.
- **`post-long` expected kind:** a harness failure whose detail names the wrong size (`post-state of the wrong size: N declared-mutated parameter(s), the oracle answered M value(s)`, the same record as `post-short`); `judgePost` treats the two alike (KILLED only by a harness record, never by a divergence).
- **The test seam for `main()`:** a `--root <dir>` option (default: the repository root, as today), exit 2 on a root that is not a repository-shaped tree; it is the only change to the CLI surface. The test builds a temp root with no `Apps/` backward function and a program-source list that does not exist (or an empty one), runs `node scripts/drt-mutation.mjs --root <tmp> --list` and a run, and asserts the exit code and message. If the implementer finds a smaller seam (an exported `main(argv, io)`), take it and say so.
- **Fallback (4):** the implementer decides and records it; the default recommendation is (a), keep loud, because a corpus with backward functions but no throwing one is a corpus whose DRT coverage of the throw path is zero, and the class should say so rather than hide it behind a synthetic program. A different choice needs its reason in the handoff.

## Read first
- `scripts/drt-mutation.mjs`: `POST_OPS`, `POST_EXPECTED`, `enumeratePostState`, `postMutantTexts`, `shortEdits`, `emptyPostClasses`, `postTargets`, `judgePost`, `runMutant`, `runSynthetic`, `main`, `corpusFiles`.
- `tests/drt-mutation-post-state.test.ts` (the pure rows and the class's end-to-end rows, already in `SPAWNING_TESTS`) and `packages/cli/test/support/drt-post-state-program.ts` (the shared builder; `PROGRAM_SOURCES`).
- `packages/drt/src/compare.ts` (the wrong-size harness failure), `packages/translate/src/oracle.ts` (`encPost`).
- T-RUN-11's handoff (implementer "Open / gaps", reviewer "Open", probes G, m09, m10, m11).

## Deliverables
1. `scripts/drt-mutation.mjs` (+ `.d.mts`): `post-long:<module>#<decl>` enumerated next to `post-short` (a `longEdits` that appends one value to the oracle's `encPost` list of the declaration), added to `POST_OPS`, `POST_EXPECTED` (harness), `--list`, `--only post-`, the report's per-mutant `kind` / `killedBy`; the `0 targets` message for the class; `--root <dir>`.
2. Pure rows in `tests/drt-mutation-post-state.test.ts`: the enumerator finds one `post-long` per backward declaration and the edit differs from the original exactly at the `encPost` site; `judgePost` kills it only by a harness record; a divergence-only report is a survivor.
3. Spawn rows in the same file: `main()` against a temp root with no backward function: `--list` exit 1 and a run exit 1, each with the `0 targets` message naming every empty class and no build started (assert no `.lake` was created in the temp root); a post mutant whose edit does not compile (a corrupted edit injected through the existing seam of `runSynthetic` or a program with a type error in an edited line) has status `error` in the report and exit 1; the control (the real program, unmodified) exit 0.
4. The corpus-path run: a scratch root with the synthetic program as a corpus app; `--only post-` exits 0, every `post-*` mutant (now 15) killed, `postState.program === "corpus"`; and the fallback decision (4) pinned by a corpus with a backward function and no throwing one.
5. The handoff records one real run of each of the two new heavy tests (`--only post- --jobs 2` on the repository, and on the corpus-shaped root) with the per-mutant statuses.

## Interface
```text
node scripts/drt-mutation.mjs [--root <dir>] [--only post-] [--list] ...
  new mutant ids: post-long:<module>#<decl>
  --root <dir>: the repository root to read the corpus and program from (default: this repository)
  a post class with 0 targets: exit 1 before any build, also under --list (unchanged); the fallback rule is the one decided in the handoff
```

## Instructions
1. T-RUN-11 is `done`. Write the new test rows first: `post-long` rows fail (no class), the `main()` rows fail only after the seam is removed (they pass on a correct script; the control is that each of m09 and m10 below fails them).
2. Implement `post-long`, then the seam, then the corpus-shaped root; run the heavy tests one at a time (PROTOCOL 14).
3. Do NOT regenerate `.reports/tsl/drt/mutation.json` (T-RUN-07 owns it and runs after this task).

## Tests replaced (deleted / moved)
- **New at the interface:** the rows listed in Deliverables 2 to 4, in `tests/drt-mutation-post-state.test.ts`.
- **Deleted:** none. **Kept unchanged:** T-RUN-11's pure rows (the id lists they pin gain the `post-long` ids: updated, not deleted), T-RUN-06's seeded-bug tests, every old class id and count in `--list`.

## Acceptance criteria
- [x] `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts` exits 0.
- [x] `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exits 0 with every `post-*` mutant killed (the 11 of T-RUN-11 plus one `post-long` per backward declaration), kinds recorded in the handoff; the old classes' ids and counts in `--list` are unchanged apart from the added `post-long` lines.
- [x] Named mutation probes of the real harness, each run `--only post- --jobs 2`, files restored after each: (G) `packages/drt/src/compare.ts` treats an EXTRA post value as agreement → CAUGHT (`post-long` survives, exit 1; the T-RUN-11 run was 11/11 killed); (G2) a harness that ignores the post list entirely → CAUGHT.
- [x] Mutation probes of the new code, recorded KILLED or SURVIVED with the killing test: (M1) `post-long` appends nothing → KILLED by the enumeration row; (M2) `post-long` judged by a divergence → KILLED by the judge row; (M3, was m09) `--list` ignores an empty class → KILLED by the `main()` `--list` row; (M4, was m10) the run ignores an empty class → KILLED by the `main()` run row; (M5, was m11) a non-compiling post mutant reported `stillborn` → KILLED by the `error` row; (M6) the corpus preferred never (`postTargets` always synthetic) → KILLED by the corpus-root run (`program: "corpus"`); (M7) `--root` ignored (always the repository) → KILLED by the `main()` rows; (M8) the fallback rule inverted → KILLED by the pinning row of Deliverable 4. Each KILLED claim names the run that fails.
- [x] `git diff --exit-code .reports/tsl/drt/mutation.json` is clean (T-RUN-07 regenerates it).
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A `main()` test must not build.** The `0 targets` exit happens before any build; assert that (no `.lake` in the temp root, a short wall-clock bound is not a proof), or the test hides a regression that moves the check after the build.
- **Do not weaken `0 targets`.** If the fallback decision is (b), the synthetic program stands in for ONE class only and is reported as such; an empty class with no synthetic target either still exits 1.
- **Sites by structure, not names or line numbers** (T-RUN-11's rule): `post-long` finds the `encPost` site by the same parse as `post-short`.
- **Do not rebuild `lean/TsLean`;** edit only scratch trees. One heavy command at a time.

## Out of scope
- Regenerating `.reports/tsl/drt/mutation.json` and its staleness gate (T-RUN-07).
- Admitting mutated parameters in the front end, or a real backward function in the corpus (T-P0-48, T-P3-10).
- Any change to the post-state protocol or `compare.ts` (T-RUN-06); `compare.ts` is mutated in probes and restored, never committed.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T14:30Z - claude-run12-implementer - in-progress -> review
- Did (`scripts/drt-mutation.mjs`, `.d.mts`, `tests/drt-mutation-post-state.test.ts`, `packages/cli/test/support/drt-post-state-program.ts`; no other file):
  - **`post-long`**: fifth post class, enumerated next to `post-short` (`longEdits`: the oracle's `encPost` list repeats its last value, found by the same parse as `post-short` through a shared `oracleListEdit`); `POST_OPS`, `POST_EXPECTED` (`harness`), `--list`, `--only post-`, report `kind`/`killedBy`/`postState.targets`, `0 targets` message. Ids `post-long:<module>#<decl>` (4 on the synthetic program: 15 post mutants).
  - **Seam**: `export async function main(argv, deps)`; `deps.program` replaces the synthetic program (a stub for a test), `--root <dir>` (default: this repository; exit 2 when `lean/TsLeanCorpus/Apps` is absent). The gate (`packages/cli`) always runs from this repository with `--root <root>`. The only CLI surface change is `--root`.
  - **Fallback decision: (a), the corpus is authoritative.** The synthetic program replaces the corpus as a whole, never one class. Reason (script header): a corpus with backward functions but none of a shape has zero DRT coverage of that shape, and a per-class fallback would score the harness on the synthetic program and report green, hiding the hole the exit exists to show. The corpus-program message now names the shape the class needs (`POST_SHAPES`). Pinned by a pure row and two spawn rows (corpus with backward functions but no throwing one: `--list` and a run exit 1 on `post-throw-stale` alone, no `(synthetic)` line, nothing built).
  - **Two defects found by running the corpus path for real, fixed** (not in the task text): (1) a post mutant whose edit is in an ORACLE file (`post-short`, `post-long`) reached no module through the import graph (it holds the module files only), so it ran the whole corpus and, with only those selected, no unmutated baseline at all (`baseline.report` of null); a post mutant now runs on its own module (`modulesOf`), asserted via the report's `modules`. (2) `EQUIVALENT` and its stale-claim check are claims about THIS repository's corpus: on another root every claim was "stale" and exit was 1; another root now has no claims (header documents it).
  - A non-compiling post mutant on the corpus path now says `the mutant does not compile: ...` (as the synthetic path did).
  - **Tests** (44 in the file, 18 new or extended). Pure: id list with `post-long`; `post-long` edit differs at exactly the `encPost` site and grows the list by one; judge (killed only by a harness record, a divergence alone is a survivor); empty-class messages (5 classes, shapes); fallback pin. Spawn, cheap: `main()` against a stubbed empty program (`--list` and a run exit 1 naming all 5 classes; a run with `--keep` leaves the child's TMPDIR empty and prints nothing = no scratch tree, no build); control with the real program exit 0; `--root` refused (2), missing value (2), honoured (`(corpus)` lines of the root); the fallback pin. Heavy, real runs: synthetic program as fallback (15/15 killed), the corpus path (program as an app of a corpus-shaped root `makeAppRoot`: cloned `lean/` and `.lake`, generated Lean corpus, TSIR goldens, app source; 15/15 killed, `postState.program === "corpus"`, every mutant `modules: ["apps/backward.ts"]`), `--only post-long` alone on the corpus path, a non-compiling mutant is `error` (exit 1, `stillborn` 0) on the corpus path (a Lean token `stale_c` makes every mutant that binds it unparseable while the unmutated module builds) and on the synthetic path (stub program whose module has a Lean error appended).
- Acceptance (worktree `../tsl-T-RUN-12`, branch `tsl/T-RUN-12-post-state-gaps`, real exit codes):
  - `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts packages/drt/test/mutation.test.ts` exit 0 (4 files, 66 tests, 124 s at load 31).
  - `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exit 0 (76 s): 15 mutants, killed 15. Kind and cases to detect: post-short bump harness 4; post-ok-stale bump:c post/ok 4; post-long bump harness 4; post-ok-stale bumpGuarded:c post/ok 3; post-throw-stale bumpGuarded:c post/throw 1; post-short bumpGuarded harness 1; post-long bumpGuarded harness 1; post-ok-stale drain:src post/ok 1; drain:dst post/ok 1; post-swapped drain post/ok 1; post-short drain harness 1; post-long drain harness 1; post-ok-stale setLevel:o post/ok 2; post-short setLevel harness 1; post-long setLevel harness 1. Real run on the corpus-shaped root (`--root <root> --only post- --jobs 2`, 45 s): 15/15 killed, kinds as above, `program: corpus`.
  - `--list` against the primary checkout's script: identical except the 4 `post-long` lines and the count (301 -> 305).
  - `git diff --exit-code main -- .reports/tsl/drt/mutation.json` exit 0 (not regenerated; T-RUN-07 owns it).
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings, by design on a branch).
  - ONE full `pnpm check` on the final tree (diff touches `scripts/**`): exit 0, "run-check: all steps passed", 3 KNOWN-FAILURE lines (the evaluate-decision differential), 266 files (265 passed), 8958 tests (8955 passed, 3 failed = the known three); no load-only timeout. A first full run on the previous commit failed on the test-tree purity tripwire (`writeFileSync(entry` aliasing a repository constant in my test wrapper): fixed in bd9bf00d, the second run is the one above.
  - Not run, not required: generators `--check` and DRT pr/nightly (no translator, tsir, schema, Lean or corpus file changed, so no report can move); the census `cmp` (no front end or ../qadi touched; nothing written under ../qadi).
- Tree: `94533cb831711c082b42f1d79cce28df9dbc20de` (code tree HEAD bd9bf00d; base main 29c8843a, the claim commit).
- Baseline-only: yes (3 known failures only).
- Probes of the real harness, each `--only post- --jobs 2`, `packages/drt/src/compare.ts` restored after each (clean `git status`): (G) an EXTRA post value is agreement (`<` instead of `!==` on the size check): CAUGHT, 4 `post-long` survivors, exit 1, 11 killed; (G2) a harness that ignores the post list when the oracle sent one: CAUGHT, 15/15 survive, exit 1.
- Probes of the new code (harness `.tmp/mut.mjs`, none committed): M1 `post-long` appends nothing: KILLED (the "mutated texts differ" and "every mutant changes the text" rows); M2 `post-long` judged by a divergence: KILLED (kinds row, the post-long judge row, the corpus run); M3 (m09) `--list` ignores an empty class: KILLED (the `main()` `--list` row and the selected-out row); M4 (m10) the run ignores an empty class: KILLED (the "starts NOTHING" row); M5 (m11) a non-compiling post mutant `stillborn`: KILLED on the corpus path (the `error` row) and, as M5b, in `runSyntheticMutant` (the synthetic `error` row); M6 corpus never preferred: KILLED (pure target row, `(corpus)` row, fallback pin); M7 `--root` ignored: KILLED (refusal row, `(corpus)` row, fallback pin); M8 per-class fallback: KILLED (pure pin, both fallback spawn rows). Extra: check moved after a scratch tree (M9a) and banner before the check (M9b): KILLED ("starts NOTHING", needs `--keep` for M9a); `post-long` removed from `POST_OPS`, empty-class check excluding `post-long`, corpus message without the shape, no root validation, no program tag in `--list`: KILLED; errors not in the exit code (M19): KILLED; repository `EQUIVALENT` claims on a foreign root (M12): KILLED (corpus run exit 1); drt gate not told the root (M13): KILLED (corpus run). M11 (post mutant module = reach of the edited files) first SURVIVED the single-class row and was killed once the rows asserted the report's `modules`. Last: 22 run, 22 killed, 0 survivors. Equivalent, unkilled: none. `baseline?.report ?? null` (null guard) is unreachable now that a post mutant's modules are never empty.
- Regenerated artifacts: unchanged (none touched).
- Flakes: none.
- Deviations: (1) `main` is exported with `deps.program` as well as `--root`: a spawn test cannot stub the program through the CLI; the wrapper that calls `main(argv, { program })` is written by the test into the temp dir. (2) `EQUIVALENT` applies only to the default root; `modulesOf` for post mutants (both are corpus-path defects found by running it, see Did). (3) `makeAppRoot` lives in the test file, not in the support file: the packages typecheck has no fs/os typings for it. `appCorpus`/`APP_PATH` are in the support file. ACCEPT/REJECT: reviewer. `touches` unchanged.
- Open: none to file. Notes: T-RUN-07 regenerates `mutation.json` after this task (it will carry 15 post mutants, `postState.targets` with `post-long: 4`, the `corpus` digest changes). The heavy rows need a warm `.lake` to be fast (cold: about 70 s each); about 100 s warm. The null-baseline dereference in `runMutant` for a translator mutant whose file reaches no module is pre-existing and unreachable on the committed corpus; not touched.
- Next: reviewer: re-run the acceptance list and the G/G2 probes, confirm the fallback decision (a) and deviations 1 to 3, run the full gate once after rebase, merge.

### 2026-10-08T15:00Z - claude-run12-reviewer - review -> done
- Did: independent review of `tsl/T-RUN-12-post-state-gaps` (rebased onto main twice; final code HEAD below). Verdict: **APPROVED** after three in-task fixes (commit "T-RUN-12 review: ..."): (1) the handoff and the code comments said the fallback decision (a) is "recorded in the script header", but the header still listed four post classes and said nothing of the rule: the header now lists `post-long` and states the FALLBACK RULE and its reason; (2) nothing pinned that the repository's `EQUIVALENT` claims still apply (and a stale one still fails) on the DEFAULT root: mutation M16 (`claims = {}`) survived. Added the `deps.equivalent` test seam of `main` (default `EQUIVALENT`, `.d.mts` updated) and one cheap in-process row: with nothing selected (nothing built) the real claims are all current (exit 0, `staleEquivalenceClaims` 0), a bogus claim fails the default root (exit 1, `STALE EQUIVALENCE CLAIM` line, totals 1) and is no claim of another root (exit 0); (3) `POST_SHAPES` post-long blank survived (M21): each shape must now be non-trivially long.
- Acceptance (re-run in `../tsl-T-RUN-12`, real exit codes): `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts` exit 0 (3 files, 59 tests, before the review row; after it, with `tests/test-tree-purity.test.ts`: 4 files, 92 tests, exit 0). `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exit 0, 15/15 killed (kinds as the implementer's table). `git diff --exit-code main -- .reports/tsl/drt/mutation.json` exit 0. `node scripts/check-plan.mjs` exit 0 (stale-tracker warnings only, by design on a branch). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. `git diff --name-status main...HEAD`: the task file, the support file, `scripts/drt-mutation.mjs`, `.d.mts` and the test only: no `.lake` or other build artifact added (the two `.lake/config/0/lakefile.olean.*` files in `git ls-files` are on main already).
- Probes of the real harness (`--only post- --jobs 2`, `compare.ts` restored by `git checkout` after each): (G) extra post value tolerated (`lean.post.length < sig.mutated.length`): CAUGHT, 11 killed, 4 `post-long` survivors, exit 1. (G2) post list ignored when the oracle sent one: CAUGHT, 15 survivors, exit 1. (A cruder G2, `if (true)` at the undefined-post branch, fails the unmutated baseline: exit 2, not a valid probe.)
- Stale-claim proof (deviation 2): inserted `"bogus:stale-claim"` into `EQUIVALENT` and ran the default root with one mutant: `STALE EQUIVALENCE CLAIM: bogus:stale-claim`, exit 1. Now a permanent row.
- Mutations of the new code (harness in the reviewer scratchpad, restored after each): 22 run, killed unless listed. M1 `longEdits` appends nothing; M1b appends the FIRST value; M2 `post-long` expected `post/ok`; M3 `--list` ignores an empty class; M4 run ignores it (`reportEmpty()` result dropped); M14 run returns 0 on an empty class; M6 corpus never preferred; M7 `--root` ignored; M8 corpus/synthetic message branches swapped; M10 no `--root` value check; M11 no root-shape check; M15 `errors` out of the exit code; M17 `EQUIVALENT` on every root; M16 `claims = {}` on the default root (SURVIVED, killed by the new row); M19 `drt` not told the root; M20 post mutant `stillborn` on the corpus path; M21 blank `POST_SHAPES` entry (SURVIVED, killed by the strengthened row). Remaining SURVIVORS, justified: M18 (`modulesOf` post-state branch removed: the fallback `reach(mutant.file)` is the same single module while no other corpus module imports the backward module; `[mutant.module]` is the stricter rule and stays); M22 (`--out` resolved against the repository instead of the root: the tests pass an absolute `--out`, so equivalent there; a relative `--out` is relative to `--root`, as documented); M23 (`items.length !== decl.mutated.length` guard in `oracleListEdit`, T-RUN-11 logic: every synthetic entry has the right length; unreachable on this program).
- Control: the new `post-long` rows fail against main's `drt-mutation.mjs` (no `post-long` class, no `main` export, no `--root`): run with main's script substituted, the enumeration, judge, empty-class, fallback-pin, `main()` and `--root` rows fail (the named rows fail one by one; the exported names are undefined, not a failed import).
- Deviations judged: (1) exported `main(argv, deps)` with `deps.program` and now `deps.equivalent`: ACCEPTED (the task allowed an exported `main`; spawn tests stub through a wrapper). (2) `EQUIVALENT` only on the default root: ACCEPTED, now pinned in both directions (a stale claim on the real repository run fails it: proven above and by the new row). (3) `makeAppRoot` in the test file: ACCEPTED (the packages typecheck has no fs/os typings). Fallback (a) vs D-06: D-06 says nothing about the fallback; the task text recommends (a); consistent and now documented in the header, `POST_SHAPES` messages, the handoff and three pinning rows.
- Full gate: ONE `pnpm check` on the tree before the second rebase (code HEAD e597567c, main at 02162ce1 plus tracker/plan commits): exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision differential; a 4th grep hit is the control test's name), 268 files (267 passed), 8974 tests (8971 passed, 3 failed = the known three), no load-only timeout, 17.5 min wall at load 17 to 39. Main then moved (T-CHK-31/32 front and translate changes, regenerated `SimplifyPolicy`/`TaggedDataUnion` Lean, none of this task's files): rebased, and per §9 re-ran only what they can affect: `pnpm typecheck:packages` exit 0, `check-front-hygiene` exit 0, the four vitest files above exit 0 (92 tests). Reports cannot move (no translator, tsir, Lean or corpus file in the diff), so DRT pr/nightly were not run.
- Tree: see the merge commit; base main bf015ca9.
- Baseline-only: yes (the known three).
- Regenerated artifacts: unchanged. Flakes: none.
- Open: none to file. T-RUN-07 (`depends_on` includes T-RUN-12) regenerates `mutation.json` after this: 15 post mutants, `postState.targets` `post-long: 4`, new corpus digest.
- Next: T-RUN-07.

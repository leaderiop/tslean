---
id: T-RUN-11
title: "The DRT harness mutation check seeds post-state bugs: a mutant class for a dropped write-back, a stale throw-path post-state, swapped post-states and a short post list, over the backward functions of the corpus or, until it has any, a synthetic backward program"
phase: RUN
lane: drt
status: review
owner: claude-impl-T-RUN-11
claimed_at: 2026-10-08T08:52Z
size: M
priority: normal
depends_on: [T-RUN-06, T-BLT-15]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "tests/drt-mutation-post-state.test.ts"
  - "packages/cli/test/fixtures/drt-post-state/**"
  - "packages/cli/test/support/drt-post-state-program.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/fixtures/backward/**"
  - "packages/cli/test/drt-post-state.test.ts"
  - "scripts/drt-mutation.d.mts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-012]
evidence: []
ccr: null
decision: [D-06]
findings: [C06.11]
fulfils: []
relates: [T-RUN-06, T-RUN-07, T-OUT-03, T-P3-10, T-P0-48, T-P4-07]
---

# T-RUN-11 — A post-state mutant class in the DRT harness mutation check

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-RUN-06 implementer's and reviewer's follow-ups (merged on `main` @ 564fee63; handoff in `.tasks/epics/RUN/tasks/T-RUN-06-drt-post-state-channel.md`, Open (a) and (b); `[claude-gapfiller2]`). **Checked first:** `rg -n "post-state|okPost|throwPost|post/ok" scripts .tasks/epics/RUN/tasks .plan/phases/P4-validation` finds T-RUN-06 (done; the protocol; its seeded bugs live in its own end-to-end test `drt-post-state.test.ts`, which produces them by rewriting one generated line in a temp copy, and it lists `scripts/drt-mutation.mjs` under "Kept unchanged"), T-RUN-07 (regenerates `mutation.json`, which it also owns as stale since T-OUT-01), T-P4-07 (done; the script) and nothing that adds a class to the script. T-P3-10 (the `.plan` task about mutation outside the built-in table) does not admit mutated parameters; the committed corpus has no backward function until the front end does (T-P0-48 and the later front work), so a note in T-P3-10 would be a promise with no owner; the class is built now against a synthetic program instead. T-RUN-06's reviewer also left an untested line of the backward oracle entry (`reachesExternal`, survivor O3; "with T-P3-10 or T-RUN-07"): it is the same fixture area and the same harness evidence, so it is Deliverable 4 here rather than a fifth task.

## Goal
`node scripts/drt-mutation.mjs` seeds post-state bugs, one at a time, into a scratch copy of the Lean tree and requires the real `ts-lean drt` gate to detect each, the same way it does for the translator and model mutants (T-P4-07), so the harness mutation score (TSL-S3) covers the post-state channel T-RUN-06 added. Mutant classes:

- `post-ok-stale`: on the normal-completion path, one mutated parameter's post-state is its pre-state (the write-back dropped). Expected: a confirmed `post/ok` divergence.
- `post-throw-stale`: on the throw path, the post-state is the pre-state (ADR-EL-012: the partial mutation before a throw is part of the backward function). Expected: a confirmed `post/throw` divergence.
- `post-swapped`: two mutated parameters' post-states are exchanged. Expected: a confirmed post divergence naming the arguments.
- `post-short`: the post list has one entry fewer than the mutated parameters. Expected: a harness failure (never agreement); the check counts it as detected when the gate reports it, and the report says which kind.

Also: the oracle's `reachesExternal` answer for a backward function is pinned (Deliverable 4). The targets are every backward function the corpus has and, whenever the corpus has none (today), the synthetic backward program T-RUN-06 builds for its end-to-end test, copied into the scratch tree with its oracle. The class is generic: when the front end admits mutated parameters and the corpus gains backward functions, the same enumeration finds them with no further change.

## Why
- T-RUN-06 proves the post-state comparison with two seeded bugs in its own test. The mutation script is the project's measure of "the harness catches the bugs it exists to catch" (KPI TSL-S3, spec 009 §8.7); a new channel without a mutant class is a channel whose detection is asserted by one hand-written test, and a future refactor of `compare.ts`/`run.ts` that stops comparing one argument is caught only if that test happens to cover it.
- The script derives its mutants from the CURRENT generated corpus text (`lean/TsLeanCorpus/Apps`), so it follows regeneration. It cannot mutate what the corpus does not contain; with no backward function the class would silently be empty. A silent empty class is exactly the false green this task prevents: the script must say `post-*: 0 targets` loudly and fail the score when the synthetic program is missing.
- `.reports/tsl/drt/mutation.json` is stale since T-OUT-01 and T-RUN-07 regenerates it (about 6 hours at `--jobs 3`) after every corpus-changing epic. The new mutants change the report, so T-RUN-07 must run after this task, and the report's `corpus` hash must cover the synthetic program, or a change to it would not make the report stale. T-RUN-07 gains this task in `depends_on` in the same plan commit. T-RUN-06 deliberately left the report alone (its acceptance says "same counts as before").

## Findings addressed
- C06.11: closed.

## Decision
- **D-06 (verification).** The class lives in the existing script (one harness, one report schema `tsl-drt-mutation/0`, new mutant ids prefixed `post-`), not in a second script.
- **Targets and shared builder.** The synthetic backward program is built by one shared helper (`packages/cli/test/support/drt-post-state-program.ts`, extracted from T-RUN-06's test if it lives there; both the test and the script import it). The script never re-implements the TSIR.
- **Scratch only.** Mutants are applied to the scratch copy; the repository tree is never written (T-P4-07's rule). `lean/TsLean` is not rebuilt (its proofs are about the correct definitions); the post-state mutants edit the generated backward function or the generated oracle entry in the scratch `TsLeanCorpus` tree.
- **Equivalents.** A surviving post mutant is either an `EQUIVALENT` entry with the argument that no input distinguishes it (and a listed mutant that is killed is an error), or it counts against the score.

## Read first
- `scripts/drt-mutation.mjs`: the header, `corpusFiles`/`digest`, how a mutant is applied, built and run, `EQUIVALENT`, `--list`, `--only`, the report writer.
- T-RUN-06's task file and handoff: the oracle shapes `okPost`/`throwPost`, `observeBackward` in `lean/TsLean/Oracle.lean`, the fixture program and its two seeded bugs, where the program is built.
- `packages/translate/src/oracle.ts` (the generated entry for a backward declaration), `packages/drt/src/compare.ts` (`post/ok`, `post/throw`, the harness failure for a wrong post size).
- T-OUT-03 (backward mode emission: how the returned tuple of post-states is spelled in Lean, so the mutation sites are found by structure, not by name).

## Deliverables
1. `scripts/drt-mutation.mjs`: the four mutant kinds above, enumerated from the generated Lean of every backward declaration (corpus first, else the synthetic program); `--list` prints them; `--only post-` selects them; the report records for each mutant its kind, target declaration, status, and the first divergence (`post/ok`, `post/throw`, or the harness-failure message). `corpusFiles` (and so the report's `corpus` digest) includes the synthetic program's source files.
2. `packages/cli/test/support/drt-post-state-program.ts`: the shared builder (extracted from T-RUN-06's test; that test imports it from here), and `packages/cli/test/fixtures/drt-post-state/**` extended only if a mutant needs a function with two mutated parameters or a throw after a write (the four kinds need both: if T-RUN-06's fixture lacks them, add them and keep its two seeded-bug tests unchanged).
3. `tests/drt-mutation-post-state.test.ts` (pure, no Lean spawn): the enumerator finds exactly the expected sites in the generated Lean of the synthetic program (one per kind and target), finds none in a text without a backward function and the script then reports `0 targets` and a failing score (the loud empty class), and the mutated texts differ from the original at exactly the intended site.
4. **The `reachesExternal` pin (T-RUN-06 reviewer's survivor O3).** A backward fixture function whose call closure reaches an external, and a test in `oracle-post-state.test.ts` that the generated oracle entry for it answers `{"none":"external"}` (out of model, ADR-EL-014) rather than running; a mutant that drops the `reachesExternal` test of the backward entry is killed by it. Test-only; no source change.
5. The handoff records one real run: `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json`, with the per-mutant statuses.

## Interface
```text
node scripts/drt-mutation.mjs [--only post-] ...
  new mutant ids: post-ok-stale:<decl>, post-throw-stale:<decl>, post-swapped:<decl>, post-short:<decl>
  exit 0: score 100 % over every applicable non-equivalent mutant INCLUDING the post class; 1 otherwise; 2 usage/build/baseline error
  a post class with 0 targets: exit 1 with a message naming the class (never a silent pass)
```

## Instructions
1. T-RUN-06 is `done` (its program builder and oracle shapes are on `main`). Rebase; read its implementer entry for where the builder lives (`packages/cli/test/drt-post-state.test.ts` and `fixtures/drt-post-state/**`).
2. Write `tests/drt-mutation-post-state.test.ts` first (fails: no class). Extract the builder; implement the enumerator, then the build-and-run path for the class.
3. Run the real `--only post-` once (one heavy command at a time, PROTOCOL 14), then `node scripts/drt-mutation.mjs --list` to confirm the other classes are unchanged (their ids and counts equal the committed report's, apart from the added ones).
4. Do NOT regenerate `.reports/tsl/drt/mutation.json`: T-RUN-07 owns it, after every corpus-changing epic.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/drt-mutation-post-state.test.ts`; the shared builder.
- **Moved:** the program-building code of T-RUN-06's `drt-post-state.test.ts` into the shared helper (its assertions stay in place).
- **Deleted:** none. **Kept unchanged:** T-RUN-06's two seeded-bug tests, every existing mutant id and count, `scripts/drt-mutation.mjs --list` output for the old classes.

## Acceptance criteria
- [x] `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts` exits 0.
- [x] `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exits 0 with every `post-*` mutant killed (kind and first divergence recorded in the handoff), or a survivor is an `EQUIVALENT` entry with its argument.
- [x] Mutation probes of the new code (recorded KILLED or SURVIVED with the killing test or run): (M1) the enumerator skips the throw path → KILLED by the enumeration test (no `post-throw-stale` site); (M2) `post-ok-stale` mutates a declaration that has no mutated parameter → KILLED by the site test; (M3) an empty class passes silently → KILLED by the `0 targets` test; (M4) the swap exchanges a parameter with itself (identity) → KILLED by the "mutated text differs" row; (M5) `corpusFiles` omits the synthetic program → KILLED by a digest test (changing the program's source changes the digest); (M6) `post-short` counted as agreement → KILLED by the real run (the harness-failure status is required); (M7) the `reachesExternal` test of the backward oracle entry deleted from `oracle.ts` → KILLED by the new `{"none":"external"}` row.
- [x] The old classes' ids and counts are unchanged (`--list` diff against the committed report: only `post-*` ids added).
- [x] `git diff --exit-code .reports/tsl/drt/mutation.json` is clean (T-RUN-07 regenerates it).
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Never let the class be empty and green.** The first version of a corpus-driven enumerator passes when the corpus has no backward function; the loud `0 targets` exit and its test are the point.
- **Find sites by structure, not by names or line numbers.** T-OUT-03 owns the spelling of the returned post-states; a mutant keyed to a name breaks on the next regeneration (the script's other mutants already follow regeneration).
- **Do not rebuild `lean/TsLean`.** Edit only the scratch `TsLeanCorpus` copy.
- **One heavy command at a time** (PROTOCOL 14); do not kill other agents' processes.

## Out of scope
- Regenerating `.reports/tsl/drt/mutation.json` and its staleness gate (T-RUN-07).
- Admitting mutated parameters in the front end (T-P0-48, T-P3-10 and later front work).
- Changing the post-state protocol or comparison (T-RUN-06).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T11:35Z · claude-impl-T-RUN-11 · in-progress -> review
- Did: the DRT harness mutation check seeds post-state bugs (`scripts/drt-mutation.mjs`, ids `post-*`, same report schema `tsl-drt-mutation/0`).
  - **Enumerator** (`enumeratePostState`, pure, by structure not by name): a backward declaration is a `def` whose result is a `JsResult` and that re-binds a parameter it owns (`let mut p := p`); its ok-path post-state is the last component(s) of every `return`/`pure` tuple, its throw-path post-state those of every `throwJs (e, p..)`, both read as exactly the mutated parameters in order (flat or right-nested, string literals skipped); its oracle entry is the `observeBackward` line under the `(backward mode` doc comment of `v:<module>#<decl>`. Classes: `post-ok-stale:<module>#<decl>:<param>` (entry value bound before the re-bind, used in the ok tuples), `post-throw-stale:...:<param>` (same on the `throwJs` tuples), `post-swapped:...:<a>+<b>` (two same-typed parameters exchange their components on every path), `post-short:<module>#<decl>` (the oracle's `encPost` list loses its last value). Edits are `{file, line, original, mutated}` on the scratch tree only.
  - **Targets** (`postTargets`): corpus first (Apps/*.lean plus `Apps/<M>/Oracle.lean`), else the synthetic program (today: 11 mutants, `--list` prints them with `(synthetic)`). An empty class (`emptyPostClasses`/`emptyPostMessages`) prints `drt-mutation: post-X: 0 targets ...` and exits 1, before any build, also under `--list`.
  - **Run**: corpus mutants go through the existing `runMutant` (multi-file edits, `judgePost`); synthetic mutants through `runSynthetic`: `jobs` Lake workspaces built by the shared builder against a scratch clone of the repository, the unmutated program must pass the gate (exit 2 otherwise), then per mutant the edited generated file(s) are written, `lake build tsl-oracle` rebuilt and `runDrt` run in process. `judgePost`: KILLED only by a confirmed divergence of the expected kind on the mutated declaration itself (`post/ok`; `post/throw`; either for swapped), `post-short` only by a harness record of it; a caller-only divergence, a flaky one or the wrong kind is a survivor with what was seen; a post mutant that does not compile is `error` (not `stillborn`). The report records per mutant `kind`, `target`, `program`, `params`, `expected`, `edits`, `killedBy{key,kind,casesToDetect,detail}` (`kind` = the divergence kind or `harness`) and a top-level `postState{program,targets}`.
  - **Digest**: `corpusFiles(root)` now also returns the program's three source files and its generated module+oracle Lean (marked `program: true`); `digest` hashes them; `leanCorpus` removes them for the enumerations. `digest`, `corpusFiles`, `leanCorpus`, `corpusOracleFiles` are exported (and typed in `drt-mutation.d.mts`).
  - **Shared builder** `packages/cli/test/support/drt-post-state-program.ts` (extracted from `drt-post-state.test.ts`: `buildOracleIn/Of`, `inFunction`, `corpus`, `options`, `runProgram`, `rerunMinimal`, `programLean`, `PROGRAM_SOURCES`); the T-RUN-06 test imports it, its assertions and both seeded-bug tests are unchanged. The fixture needed no extension (`drain` has two mutated parameters, `bumpGuarded` writes then throws).
  - **Deliverable 4 (O3)**: `oracle-post-state.test.ts` gains a describe with its own tiny synthetic module (a backward `bumpExternal` with an `extCall`, a backward caller `viaExternal`, a control `bump`), compiled by real Lean: the entries' `reachesExternal` is true/true/false, the generated `observeBackward` passes `true`/`true`/`false`, and the run answers `{"none":"external"}` for the first two and an `okPost` for the control. It is an inline module and not a function of `support/backward-module.ts` because `backward-mode.test.ts` compiles that module against the committed corpus `External.lean`, which declares no new external. Test-only; no source change.
- Acceptance (final code tree `b4cb6a5e` plus test-only commits; worktree `../tsl-T-RUN-11`, real exit codes):
  - `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts packages/drt/test/mutation.test.ts packages/translate/test/oracle-post-state.test.ts` exit 0 (5 files, 52 tests at the time; the post-state file has 26 tests after the last additions)
  - `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exit 0 (27 s, load about 10): 11 mutants, killed 11, survived 0, errors 0, score 100 %. Per mutant (class, first divergence, cases to detect): `post-short:bump` harness, 4; `post-ok-stale:bump:c` post/ok, 4; `post-ok-stale:bumpGuarded:c` post/ok, 3; `post-throw-stale:bumpGuarded:c` post/throw, 1; `post-short:bumpGuarded` harness, 1; `post-ok-stale:drain:src` post/ok, 1; `post-ok-stale:drain:dst` post/ok, 1; `post-swapped:drain:src+dst` post/ok, 1; `post-short:drain` harness, 1; `post-ok-stale:setLevel:o` post/ok, 2; `post-short:setLevel` harness, 1. The `post-short` detail is "post-state of the wrong size: N declared-mutated parameter(s), the oracle answered M value(s)".
  - `--list` on the old script (primary checkout) vs the new one: identical apart from the 11 `post-*` lines (290 -> 301); the ids of the old classes equal the committed `mutation.json`'s (290, none missing, none extra).
  - `git diff --exit-code main -- .reports/tsl/drt/mutation.json` exit 0 (not regenerated; T-RUN-07 owns it and must run after this task: the new mutants and the `corpus` digest change the report).
  - generators `--check`, each exit 0: gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens. No Lean file and no translator/tsir source touched, so no `lake build` and no regeneration; the DRT reports (pr, nightly) cannot move and were not rerun.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-lean-seam.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (only the stale-tracker warnings, by design on a branch, and the V9 active-overlap warning with T-BLT-15).
  - ONE full `pnpm check` on the final code tree (the diff touches `scripts/**` and `vitest.config.ts`): exit 0 ("run-check: all steps passed"), 13m41s, 1-minute load 8.6 at start; 264 files (263 passed, 1 failed = the evaluate-decision differential), 8915 tests (8912 passed, 3 failed); exactly 3 `KNOWN-FAILURE` lines (plus the control test's name, which contains the word). Not a load-only timeout run; no PROTOCOL 11.10 rerun was needed.
  - Census `cmp` of qadi.json: not required (no front end, census or ../qadi touched); nothing was written under ../qadi.
- Probes (mutation of the new code, 33 mutants, none committed; harness `.tmp/mut.mjs`): 28 against the pure test file, 2 against `oracle.ts` and 5 hang-class run as standalone node under `timeout 20`. M1 enumerator skips the throw path: KILLED (enumeration test); M2 every parameter treated as mutated / the backward test dropped: KILLED (2); M3 empty class passes silently (and no message): KILLED (2, the `0 targets` tests); M4 swap exchanges a component with itself: KILLED ("differs at exactly the site"); M5 `corpusFiles` omits the program / the generated Lean / the sources: KILLED (3, digest tests); M5d `PROGRAM_SOURCES` drops `module.ts`: KILLED (pinned list); swap without the same-type check: KILLED; judge ignores the key / ignores `confirmed` / harness key ignored / post-short killed by any harness record / post-short reported killed without one: KILLED (5; the first and fourth first SURVIVED and were fixed by two new tests); `replaceRanges` ascending: KILLED (first SURVIVED because the names had equal length; a different-length swap test added); trailing text after the tuple accepted: KILLED (first SURVIVED, test added); stale-name collision check removed, strings not skipped, `pure` not an ok site, expected kinds swapped, stale-site check removed, `casesToDetect` off by one, corpus preference inverted, flat tuple not expanded, per-edit copy loses edits, insertion above the re-bind dropped, `short` drops nothing, one `throwJs` per line: all KILLED; M7 `reachesExternal` hard-coded `false` for a backward entry in `oracle.ts` (and the entry record's field): KILLED by the two new rows. Hang-class (defBlocks, staleName, parseHeader, postRanges, shortEdits loops not advancing): all 5 timed out at 20 s standalone (unmutated: exit 0 in under 1 s). Final: 33 run, 33 killed, 0 survivors. **Real-run probes** (M6 and the point of the class), each `--only post- --jobs 2`: `post-short` counted as agreement in the script: 4 survivors, exit 1; and three mutants of the real harness `compare.ts` (compares only the first mutated parameter; no post-state on the throw path; a wrongly sized post is agreement) were each CAUGHT by the class (`post-ok-stale:drain:dst`; `post-throw-stale:bumpGuarded:c`; the four `post-short`), exit 1. The files were restored after each (clean `git status`).
- Regenerated artifacts: none. `mutation.json` deliberately stale until T-RUN-07.
- Flakes: none. `tests/test-tree-purity.test.ts` passed in the full run.
- Deviations:
  1. `touches` amended (PROTOCOL 6.3, front matter on this branch): `packages/cli/test/drt-post-state.test.ts` (it imports the shared builder), `scripts/drt-mutation.d.mts` (types of the new exports), `vitest.config.ts` (the new test imports the script and the builder, which reach `spawn`, so rule (d) of `tests/vitest-projects.test.ts` puts `tests/drt-mutation-post-state.test.ts` in SPAWNING_TESTS). ACCEPT/REJECT: reviewer. `packages/cli/test/support/drt-post-state-program.ts` and `tests/drt-mutation-post-state.test.ts` were already listed.
  2. V8 on `vitest.config.ts`: (a) five open `.tasks` tasks (T-TRK-14, T-TRK-16, T-TRK-29, T-BLT-21, T-PIPE-07) touch it; plan commit c17ec7e8 on main (taken under the lock from the primary checkout, both trackers regenerated, `--check-trackers` exit 0) added `T-RUN-11` to `depends_on` of T-PIPE-07, the head of that chain (the others depend on it). (b) T-BLT-15 (claimed after this task, c8368e69) also touches it and is in flight, so this task's `depends_on` gains `T-BLT-15` (commit on this branch): the edge only orders the merges, it blocks no work. Reviewer: confirm, or choose the opposite order for T-BLT-15 (only possible by a plan commit on main). `check-plan` exit 0 with the V9 active-overlap warning.
  3. Ids carry a parameter suffix (`post-ok-stale:backward.ts#bump:c`, `post-swapped:...:src+dst`) where the Interface shows `<class>:<decl>`: one mutant per mutated parameter, so that a harness that stops comparing ONE argument is caught (real-run probe P1). `post-short` has no suffix. Ids carry the module (`<module>#<decl>`, like the other classes).
  4. A post mutant that does not compile is status `error` (counts against the exit code), not `stillborn`: an enumeration defect must not remove a mutant silently.
  5. The `reachesExternal` fixture is inline TSIR in `oracle-post-state.test.ts`, not an addition to `support/backward-module.ts`/`fixtures/backward/**` (see Deliverable 4 above); no TypeScript source for it, since an external has no Node semantics to compare.
  6. The synthetic program is built against a scratch clone of the repository (`makeScratch`) so that the repository's `.lake` is never written, as for the other mutants.
- Open / gaps (a separate filer files these on main; none filed by this task):
  - The corpus path of the class (post mutants of a backward function that is IN the corpus: oracle files read from `Apps/<M>/Oracle.lean`, `runMutant` with multi-file edits) is exercised only by the pure enumeration/judge tests: the corpus has no backward function, so no real run covers it. T-P3-10 (or the first task that admits a mutated parameter) must run `node scripts/drt-mutation.mjs --only post-` once when the corpus gets one.
  - Per-class fallback is not implemented on purpose: once the corpus has a backward function, a class with no corpus target (for example no function that throws after a write) fails loudly with `0 targets` rather than falling back to the synthetic program. Decide then whether the synthetic fallback should be per class.
  - T-RUN-07 must run after this task (and its `depends_on` already lists T-RUN-11); the regenerated `mutation.json` will carry `postState` and the 11 `post-*` mutants (about 12 more scratch Lake builds, seconds each, on top of the 6 hours).
  - T-RUN-06's Open (d) (no run-time check that the oracle entry's `post` indices equal the corpus `mutatesParams`) stands; this task did not change it (test-only at the fixture).
- Next: reviewer: re-run the acceptance list (vitest 5 files, the real `--only post- --jobs 2`, `--list` diff against `main`, generators `--check`, `check-plan`), confirm deviations 1 to 3, run the full gate once after rebase, merge.

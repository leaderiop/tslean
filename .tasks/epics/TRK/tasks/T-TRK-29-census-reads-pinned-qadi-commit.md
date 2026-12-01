---
id: T-TRK-29
title: "Every census run reads a pinned qadi commit exported from git into a scratch directory, so step 14-determinism and every `census cmp` acceptance line are deterministic and ../qadi drift stops being a failure"
phase: TRK
lane: process
status: in-progress
owner: wf30-impl-T-TRK-29
claimed_at: 2026-12-01T17:23:51Z
size: M
priority: normal
depends_on: [T-TRK-16, T-CHK-46, T-FLOW-33, T-PIPE-07, T-TRK-14, T-BLT-21, T-CLAIM-10, T-CHK-14, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-P6-02, T-P0-64, T-OUT-23, T-P2-52, T-P0-69, T-P6-28, T-P6-27, T-P6-29]
human_gate: null
touches:
  - "scripts/lib/qadi-snapshot.mjs"
  - "scripts/qadi-pin.mjs"
  - "scripts/qadi-pin.json"
  - "scripts/tsl-census.mjs"
  - "scripts/qadi-census.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "tests/qadi-snapshot.test.ts"
  - "vitest.config.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/pilot/qadi-census.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T29]
fulfils: []
relates: [T-TRK-16, T-SRC-04, T-BLT-09, T-TRK-EXIT]
---

# T-TRK-29 — The census measures a pinned qadi commit, never the live ../qadi working tree

> **Filed 2026-10-07 under PROTOCOL §6 step 5 / §10** from two reviewer reports (`[claude-gapfiller]`): (a) the T-BLT-09 reviewer's first full `pnpm check` failed check-step 14-determinism on the qadi census byte comparison (it passed alone); (b) the T-SRC-04 reviewer found that `../qadi` is a live working tree carrying another session's uncommitted edits (`git -C ../qadi status` lists modified `packages/core/src/*.ts`), that two census runs on `main` minutes apart differ from each other ("the census can no longer be reproduced from a live ../qadi"), and that the committed `.reports/tsl/census/qadi.json` is stale against the live tree (drift only, no code change), so every task with a `census cmp` acceptance line has had to compare its branch against a clean `main` run taken back to back.
>
> **Checked first (PROTOCOL §6.5, `grep -ril census .tasks .plan/tasks`):** no open task covers it. **T-TRK-16** (todo) owns "the census does not write inside `../qadi`" (the per-file tsconfig cache moves out) and carries one added bullet (2026-10-06) proposing that the census records the qadi `HEAD` and "warns" on a mismatch, with the refresh left to the first task that changes census output. That bullet is a warning, not a fix: it still reads the live, dirty working tree, so determinism stays broken. T-TRK-16's scope (read-only, cache location, a fixture-tree test) is a different mechanism and stays as filed; its staleness bullet is amended in the filing commit to defer to this task. T-SRC-04, T-BLT-05, T-CHK-06 and T-FLOW-11 only regenerate `qadi.json` by running the script. T-PIPE-07 and T-TRK-16 edit `scripts/tsl-census.mjs`, T-PIPE-07 edits `scripts/check-determinism.mjs`, and T-TRK-14, T-TRK-16 and T-PIPE-07 edit `vitest.config.ts`.
>
> **V8 order.** `depends_on: [T-TRK-16, T-PIPE-07, T-TRK-14, T-BLT-21, T-CLAIM-10, T-CHK-14]`: T-TRK-16 first (it rewrites the cache-directory lines of `tsl-census.mjs` that this task builds on; after it the census writes nothing under qadi), T-PIPE-07 (same two scripts), T-TRK-14 and T-BLT-21 (`vitest.config.ts` `SPAWNING_TESTS`), T-CLAIM-10 and T-CHK-14 (each regenerates `.reports/tsl/census/qadi.json`; `check-plan` named all three overlaps when this task was drafted). Every one of them lands first, so this task regenerates the census once, on top of their changes. T-TRK-EXIT gains this task in `depends_on` in the filing commit. `.reports/tsl/census/qadi.json` and `.reports/pilot/qadi-census.json` are regenerated here; T-BLT-05, T-CHK-06, T-FLOW-11 and T-SRC-04 (done) need no edge. If `check-plan` names another overlap on the day of the claim, add the edge.

## Goal
`node scripts/tsl-census.mjs`, `node scripts/qadi-census.mjs`, the timing run `measureQadiTimings` (used by `bench-front.mjs --qadi`) and check-step 14-determinism measure **one pinned qadi commit**, exported read-only from qadi's git object database into a scratch directory under this repository's `.tmp/`. Their output is a function of (the pin, this repository's code) alone: independent of the state of `../qadi`'s working tree, of its `HEAD`, and of who edited it, when. A dirty or moved `../qadi` is reported as a note, never as a failure; the only skip is "the pinned commit is not in `../qadi`". The committed `qadi.json` and `qadi-census.json` carry the pin they were measured at, and the way they are refreshed is written down.

## Why
1. **Nondeterminism that no task can fix from the inside.** The census reads `../qadi/packages/core/src` as it is on disk. A sibling session that edits qadi between the two passes of `scripts/check-determinism.mjs` (`checkQadi`, :303-313, two `runQadiPass` calls) turns a green gate red (T-BLT-09 reviewer), and two runs of `tsl-census.mjs` minutes apart differ (T-SRC-04 reviewer). The gate then proves nothing about this repository: it fails or passes on the neighbour's state.
2. **A stale baseline.** `qadi.json` records `qadi.sha` c75220e8 while `../qadi` is at c7a1f28a plus uncommitted edits. Every `cmp` acceptance line (T-SRC-04, T-BLT-05, T-CHK-06, T-FLOW-11 and what follows) compares against a file measured on a tree nobody can recreate; the workaround (compare the branch run with a clean-`main` run taken back to back) doubles the work and fails whenever qadi is edited between the two runs.
3. **The repository rule stands.** `../qadi` is read-only for this programme (finding T3, D-01); the user's constraint is that no run ever modifies it. `git -C ../qadi archive <sha>`, `rev-parse`, `cat-file -e` and `status` (with `GIT_OPTIONAL_LOCKS=0`) read the object database and, for `status`, the working tree; none writes. A commit-addressed export is also the only reading that makes a pin meaningful: a recorded `HEAD` hash says nothing about a dirty tree, an exported commit says everything.

## Findings addressed
- T29 (new, appended to `.tasks/FINDINGS.md` in the filing commit): the census and check-step 14-determinism read the live, dirty `../qadi` working tree, so the gate flakes on a neighbour's edits, the committed `qadi.json` cannot be reproduced, and `census cmp` acceptance lines compare against an unrecreatable baseline.

## Decision
- **D-01** (the programme leaves `../qadi` untouched; scripts write only to the repo `.tmp/` or the OS temp directory), unchanged. This task adds no decision record: it picks the mechanism the filer was asked to pick, stated below so an implementer cannot misread it.
- **The pin.** A committed file `scripts/qadi-pin.json`: `{ "sha": "<40-hex commit>", "tree": "<40-hex tree of that commit>" }` and nothing else (a human `note` field is allowed; no timestamp). `tree` is checked against `git rev-parse <sha>^{tree}` so a rewritten history cannot silently change the content under the same `sha`. Initial value: **the qadi commit the committed `qadi.json` was produced at (`c75220e86f3a82ac7690e4817bfbd90908350827`, tree `7010676c1c66e1bb40b96d021f2853963bd09586`, present in `../qadi` today) if the export of it reproduces the committed census modulo the new provenance fields; otherwise `../qadi` `HEAD` at the day of the claim** (`c7a1f28aa74c0132f18e3764ed1c649281769e8f`, tree `2b13360adf593ab759b7b4b645dc902779979c74` at filing). Reproducing the old file from the old commit is the strongest available proof that the export is faithful and that the staleness was drift only; record which case held in the handoff.
- **The snapshot** (`scripts/lib/qadi-snapshot.mjs`, process-free except `git` and `tar`, ESM, no TypeScript so `scripts/*.mjs` can import it). Interface:
  ```ts
  type QadiSnapshot =
    | { kind: "pinned"; root: string; srcDir: string; sha: string; tree: string; notes: string[]; dispose(): void }
    | { kind: "explicit"; root: string; srcDir: string; sha: string | null; notes: []; dispose(): void }   // QADI_SRC / --qadi-src: used as given, today's behaviour, for fixtures and tests
    | { kind: "skipped"; reason: string }                       // reason is the one-line message printed; the caller exits 0
  function openQadi(options: { repoRoot: string; env?: NodeJS.ProcessEnv; qadiSrcOverride?: string }): QadiSnapshot
  ```
  Rules, in order: (1) `QADI_SRC` (or `--qadi-src`) set: `explicit`, unchanged behaviour, no pin, no git gate (the fixture tests rely on it). (2) Else the checkout is `QADI_ROOT` or `../qadi` (a new env var, default `<repoRoot>/../qadi`); the pin file is `QADI_PIN` or `scripts/qadi-pin.json`. If the checkout directory or `.git` is absent: `skipped`, reason `qadi census: skipped (no checkout)` (the string the gate prints today). (3) If `git -C <qadi> cat-file -e <sha>^{commit}` fails, or `rev-parse <sha>^{tree}` is not the pinned `tree`: `skipped`, reason `qadi census: skipped (pinned qadi commit <sha7> is not in <path>; moved or rewritten checkout)`. (4) Else export: `mkdtemp` a directory under `<repoRoot>/.tmp/` named `qadi-snapshot-<pid>-<random>`, write an `owner` file (pid, start time) in it, run `git -C <qadi> archive --format=tar <sha> packages/core tsconfig.base.json package.json` piped to `tar -x -C <dir>` (read-only on qadi; a non-zero status of either process is a thrown error, not a skip), then symlink `node_modules` and `packages/core/node_modules` of the checkout (whichever exist) into the export so the TypeScript program resolves `effect` exactly as it does in the live tree (the dependencies are not under the pin: record the resolved `effect` package version in `notes`, and see Pitfalls). `root` is the export directory; `srcDir` is `<root>/packages/core/src`. (5) Drift notes, never failures: `GIT_OPTIONAL_LOCKS=0 git -C <qadi> status --porcelain --untracked-files=no` non-empty gives the note `qadi note: <n> uncommitted paths in <path>; the census measures pinned commit <sha7>, not the working tree`, and `rev-parse HEAD` different from the pin gives `qadi note: <path> HEAD is <h7>, the census measures pinned commit <sha7> (bump with node scripts/qadi-pin.mjs, see T-TRK-29)`. Notes go to stdout of the calling script and never into the census JSON. (6) `dispose()` removes the export directory; the callers call it in `finally`; the module also sweeps `.tmp/qadi-snapshot-*` directories whose owner pid is dead and that are older than one hour (killed runs), and removes its own directory on `SIGINT`/`SIGTERM`.
  The module never calls `git` with a verb that writes (`archive`, `rev-parse`, `cat-file`, `status` only) and never passes a path inside `<qadi>` to anything but `git -C` and `fs.existsSync`/`fs.realpathSync`.
- **Provenance in the outputs.** `qadi.json`: `qadi: { src: "packages/core/src", sha, tree, snapshot: "git-archive" }` (explicit mode keeps `{ src, sha }`). `qadi-census.json`: `source` becomes `qadi@<sha7>:packages/core/src` in pinned mode (today it is the relative path `../qadi/packages/core/src`; a scratch directory path must never reach the file, since it would differ per run). Nothing else in either file changes, so the measured counts stay comparable.
- **Script entry points.** `scripts/tsl-census.mjs` (main run, `--translate`, `--worker` invocations, `measureQadiTimings`) and `scripts/qadi-census.mjs` call `openQadi` once, use `snapshot.root`/`srcDir` where they used `qadiRoot`/`qadiSrc`, print the notes, and `dispose()` in `finally`. A `skipped` result prints its reason and exits 0 (`measureQadiTimings` returns the same empty result it returns today when qadi is absent). T-TRK-16 has already moved the per-file tsconfig cache out of qadi; here it lives inside the export (under `.tmp/`), so it is removed with it.
- **`scripts/check-determinism.mjs`** `checkQadi`: with no `QADI_SRC`, call `openQadi` only to learn whether the pin is present; if `skipped`, print the reason and return (step 14 exits 0: a skip is not a failure); otherwise `dispose()` it and run the two `runQadiPass` calls exactly as now, each of which exports the same pinned commit itself. Two passes of the real script therefore read two byte-identical exports of one commit, whatever happens to `../qadi` between them. `scripts/check-steps/14-determinism.mjs` needs no change (it spawns `check-determinism.mjs` with inherited stdio and returns its status); the reason line and the notes appear in the step's output.
- **`scripts/qadi-pin.mjs`** (the refresh tool): `node scripts/qadi-pin.mjs [<rev>]` (default `HEAD`) resolves `<rev>` in `../qadi` with `git rev-parse <rev>^{commit}` and `^{tree}`, writes `scripts/qadi-pin.json`, and prints the new pin and the number of uncommitted paths in `../qadi` (informational; the pin is a commit, so a dirty tree is irrelevant to what is measured). It writes nothing under qadi.
- **How `qadi.json` and `qadi-census.json` get refreshed (the rule this task introduces).** The census files change in exactly three situations, each a normal task diff and never a hand edit: (1) a task changes census output (translator, front or registry behaviour): it runs `node scripts/tsl-census.mjs` (and `qadi-census.mjs --out .reports/pilot`) against the **unchanged pin** and commits the regenerated files in its own diff, and its acceptance line `cmp` against the pre-change file is now sound (same pin, same input); (2) a **pin bump**: a plan-filed task named `T-<EPIC>-NN: bump the qadi pin to <sha7>` (filed by whoever needs newer qadi content; at the latest by **T-TRK-EXIT**, whose `.tasks/reports/FINAL.md` records the pin and the extraction rate at it) runs `node scripts/qadi-pin.mjs <rev>`, regenerates both census files, and states the old and new rates in its handoff; the pin file and the two regenerated files are one diff; (3) this task, once, to introduce the provenance fields. A pin bump never rides along with a translator change (two causes in one diff make the delta unreadable; the reviewer bounces it). A census `cmp` acceptance line is written `node scripts/tsl-census.mjs && git diff --exit-code .reports/tsl/census/qadi.json` after the task regenerates, or `cmp` against a copy taken from `git show main:...`, never against a second run of live `../qadi`.
- No change to what the census measures, to `qadi-e2e.json` (the `--translate` run keeps its own artifact and regeneration; it reads the same snapshot, its content is not regenerated here unless the `--translate` output already differs, see Instructions 8), or to `../qadi`.

## Read first
- `scripts/check-determinism.mjs` :280-313 (`runQadiPass`, `checkQadi`) and the harness around it; `scripts/check-steps/14-determinism.mjs`; `scripts/check-steps/README.md` (a step's exit contract).
- `scripts/tsl-census.mjs` :79-135 (`measureQadiTimings`), :159-180 (locating qadi, `gitSha`), :185-225 (`--translate`), :231-310 (the main run and the worker spawn), :365-413 (the output object).
- `scripts/qadi-census.mjs` (all, 115 lines), `scripts/bench-front.mjs` :92-100, `scripts/pilot-evidence-pack.mjs` (how it runs the census), `vitest.config.ts` (`SPAWNING_TESTS`).
- T-TRK-16 (its Deliverables: the scratch cache, `QADI_SRC` fixtures; this task reuses its fixture style and the read-only mtime assertion).
- The T-BLT-09 and T-SRC-04 handoff logs (the two failure reports).

## Deliverables
- `scripts/qadi-pin.json`, `scripts/qadi-pin.mjs`, `scripts/lib/qadi-snapshot.mjs` as specified above.
- `scripts/tsl-census.mjs`, `scripts/qadi-census.mjs`, `scripts/check-determinism.mjs` use `openQadi` as specified; header comments of `tsl-census.mjs` and `qadi-census.mjs` replace "Deterministic per qadi checkout" with the pin rule and the refresh rule above (this is where the rule is documented; PROTOCOL is not edited by this task because T-TRK-10, T-TRK-20 and T-TRK-28 own its snippets).
- `tests/qadi-snapshot.test.ts` (new, added to `SPAWNING_TESTS` in `vitest.config.ts`): see Tests.
- Regenerated `.reports/tsl/census/qadi.json` and `.reports/pilot/qadi-census.json` (provenance fields; counts identical to the pinned commit's measurement).

## Instructions
1. After T-TRK-16 and T-PIPE-07 are on `main`, rebase and re-read the three scripts (line numbers will have moved).
2. Write `scripts/lib/qadi-snapshot.mjs` and `scripts/qadi-pin.mjs`. Unit-level behaviour first: the export of a fixture commit equals `git show` of every file; the export does not contain an uncommitted edit.
3. Choose the pin per the Decision: export `c75220e8` (tree `7010676c`), run the census on it with the current script plus the provenance edit, and `diff` against the committed `qadi.json` ignoring the new `tree`/`snapshot` keys. Identical rows mean the old file was a faithful c75220e8 measurement and the pin stays there; if not, pin `../qadi` `HEAD` of the day and say so (and why it differs) in the handoff.
4. Switch `tsl-census.mjs` (all four entry points), `qadi-census.mjs`, `check-determinism.mjs` to `openQadi`. Keep `QADI_SRC` working exactly as now (explicit mode).
5. Regenerate `qadi.json` and `qadi-census.json` (twice each; the two runs `cmp` identical, and a third run after touching a tracked qadi file's working copy is not possible by rule, so the test below does it on a fixture).
6. `tests/qadi-snapshot.test.ts` and the `vitest.config.ts` entry.
7. Run the mutation proofs listed under Tests.
8. `node scripts/tsl-census.mjs --translate` (the e2e artifact `qadi-e2e.json`): run it once if the toolchain is available; if its output differs from the committed file only in `qadi.sha`/provenance, regenerate it in this diff; if it differs in counts, do NOT commit the change here: record the delta and file the bump/regeneration as its own task (it needs Lake and is not part of check-step 14).
9. Final: `pnpm check` on the branch, twice back to back (step 14 passes both times). Never dirty or edit `../qadi` to demonstrate drift: the fixture stand-in in the test is the proof of that property.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/qadi-snapshot.test.ts` (in `SPAWNING_TESTS`; it builds its own stand-in checkout under `os.tmpdir()`, a `git init` repository with a tiny `packages/core/src/a.ts`, a `tsconfig.base.json`, `package.json` and a `node_modules` stub, and a pin file naming its first commit). It pins: (a) **commit, not tree**: after committing a second change, and after editing a tracked file without committing, `openQadi` still exports the first commit's bytes; (b) **determinism under drift**: `node scripts/qadi-census.mjs --out <dir>` run with `QADI_ROOT`/`QADI_PIN` pointing at the stand-in, run once, then the stand-in's working tree is edited and its `HEAD` moved (a second commit), run again: the two `qadi-census.json` are byte-identical; (c) **read-only on qadi**: the stand-in's file names, contents and mtimes (files and directories, `.git` included; the test sets `GIT_OPTIONAL_LOCKS=0` and compares everything under the stand-in) are unchanged by the runs, also with the stand-in's directories `chmod a-w`; (d) **skip, not failure**: a pin naming a commit absent from the stand-in, a wrong `tree`, and a missing checkout each exit 0 with the `skipped` message and write no output file; (e) **notes**: a dirty tree and a moved `HEAD` produce the two note lines and exit 0; (f) **explicit mode**: `QADI_SRC` bypasses pin and git; (g) **cleanup**: no `.tmp/qadi-snapshot-*` directory remains after a normal run, after a thrown error, and a dead-owner directory older than an hour is swept; (h) **no scratch path in the output**: the census JSON contains no `.tmp` path.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `tests/tsl-census-e2e.test.ts`, `tests/tsl-census-readonly.test.ts` (T-TRK-16), `tests/check-step-10-spawn.test.ts`, and every existing test of the touched scripts pass untouched.
- **Mutation proofs (each killed by a named case):** (i) replace `git archive <sha>` by a copy of the working tree: cases (a) and (b) fail; (ii) drop the `tree` comparison: case (d) wrong-tree fails; (iii) turn a skip into a thrown error: case (d) fails; (iv) write the export under the stand-in: case (c) fails; (v) leave `dispose()` out of one `finally`: case (g) fails; (vi) put the temp path in `source`: case (h) fails.

## Acceptance criteria
- [ ] `pnpm vitest run tests/qadi-snapshot.test.ts` exit 0, and each of the six mutations (i)-(vi) fails the case named above (cite the failing case names in the handoff)
- [ ] `node scripts/qadi-pin.mjs` prints the pin and writes only `scripts/qadi-pin.json`; `git -C ../qadi status --porcelain` output is byte-identical before and after (both captured to scratchpad files, `cmp` exit 0)
- [ ] `node scripts/tsl-census.mjs` twice: both runs leave `.reports/tsl/census/qadi.json` `cmp`-identical to each other and to the committed file; `find ../qadi -newer <marker file made just before the runs> -not -path '*/node_modules/*'` prints nothing (working tree and `.git` untouched, `.git/index` included, because every git call sets `GIT_OPTIONAL_LOCKS=0`)
- [ ] `node scripts/qadi-census.mjs --out <scratch>` twice: `qadi-census.json` byte-identical; `.reports/pilot/qadi-census.json` regenerated by `--out .reports/pilot` and `git diff --stat` shows only the `source` line and no count changed
- [ ] step 14 survives drift: `node scripts/check-determinism.mjs` run twice back to back exits 0 both times with a `qadi census: deterministic` line; with `QADI_PIN` pointing at a pin file that names an absent commit it exits 0 and prints `qadi census: skipped (pinned qadi commit`
- [ ] `rg -n "\.\./qadi" scripts/tsl-census.mjs scripts/qadi-census.mjs scripts/check-determinism.mjs` shows only the default-root constant inside `openQadi`'s callers (`QADI_ROOT` default) and comments; no script reads `packages/core/src` of the live checkout (`rg -n "packages/core/src" scripts/*.mjs` lists only the export-relative path)
- [ ] `rg -n "qadi-snapshot-" .tmp` prints nothing after the runs, and `git status --short` shows no stray `.tmp` entry beyond what was there before
- [ ] `pnpm check` exits 0, run twice in a row (cite both exit codes and the step 14 line of each)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Pitfalls
- **`node_modules` is not under the pin.** The export symlinks the live checkout's `node_modules` so TypeScript resolves `effect`; if someone reinstalls qadi's dependencies the resolved types can change and the census with them (the T3 note: `../qadi` resolves `effect@4.0.0`, this repository rc.117). The notes line records the resolved `effect` version; a census `cmp` mismatch whose pin is unchanged is first checked against that line. A fully hermetic export (also pinning `pnpm-lock.yaml` and installing) is a heavier design and out of scope: say so in the handoff if the implementer finds the resolved version drifts in practice.
- **`git archive` honours `export-ignore` and `export-subst`** attributes of the qadi tree. If `packages/core` carries any, the export differs from the commit's blobs; check `git -C ../qadi check-attr -a -- packages/core/src/*.ts` once and, if needed, read blobs with `git cat-file` instead. Deterministic either way (a function of the commit), but the fidelity claim in Decision must stay true.
- **`git status` can write the index** unless `GIT_OPTIONAL_LOCKS=0` is set (the refresh of stat information). Set it in every `git -C <qadi>` call, and prefer `--untracked-files=no`.
- **Do not make the pin check a failure.** The whole point is that `../qadi` moving is not this repository's failure; only a broken export (git or tar exit non-zero on a present pin) throws.
- **Worker processes and `relOf`.** `tsl-census.mjs` passes `qadiRoot` to its `--worker` children and derives relative paths from it; both must be the export root, or the `source` rows change.
- **Do not drop explicit mode.** `tests/tsl-census-e2e.test.ts`, T-TRK-16's test and the T-PIPE-07 harness feed fixtures through `QADI_SRC`.
- The differential tests under `tests/differential/` import `../qadi` source directly (finding T3, `tests/known-failures.json`); they are a separate coupling and out of scope here.

## Out of scope
- Modifying `../qadi` in any way (the user's standing constraint), including installing, building or checking it out.
- Moving the `tests/differential/*` coupling to a pinned export (T3; its own task if wanted).
- Changing what the census measures, or regenerating `qadi-e2e.json` when its counts differ (Instructions 8).
- Editing PROTOCOL or `.tasks/README.md` (owned by T-TRK-10, T-TRK-20, T-TRK-28); the refresh rule lives in the script headers and this task.
- T-TRK-16's cache relocation and read-only fixture test (that task lands first).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

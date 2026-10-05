---
id: T-TRK-07
title: "BDD steps mutate a COPY of a repo fixture under a temp dir, never the fixture in place; extend the test-tree purity pin to features/** and fixtures/"
phase: TRK
lane: process
status: done
owner: claude-impl7
claimed_at: 2026-10-04T23:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "features/step-definitions/PaymentSteps.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "tests/test-tree-purity.test.ts"
  - "features/step-definitions/PaymentFixture.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T8]
fulfils: []
relates: [T-TRK-04, T-TRK-06, T-TRK-02, T-CLAIM-02]
---

# T-TRK-07 — BDD steps mutate a copy, and the purity pin covers `features/**` and `fixtures/`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-06 reviewer, who reproduced a real cross-project race (not a timeout). Same class as T-TRK-04 (done): a test writes inside a tree another test reads. T-TRK-04's static tripwire and dynamic snapshot missed it because the writer is a step definition under `features/step-definitions/`, outside `packages/*/test` and `tests`, and the victim tree is `fixtures/`, outside the walked set.
>
> **Why not T-CLAIM-02.** It was checked first: T-CLAIM-02's `touches` list `features/step-definitions/VerifySteps.ts` (comment-only change there) but not `PaymentSteps.ts`, and its goal (verify reads claims, `tsl-report/1`) has nothing to do with test-tree purity. Extending it would widen an M critical-path task with an unrelated fix. `tests/test-tree-purity.test.ts` is touched by no open task (T-TRK-04 is merged). No other open task touches `PaymentSteps.ts`, `ExtractSteps.ts` or `features/idempotent_payment.steps.test.ts` (`rg -ln "PaymentSteps|ExtractSteps|idempotent_payment|test-tree-purity" .tasks/epics/*/tasks`, checked at filing), so no `depends_on` is needed for V8. The implementer re-runs that `rg`. `VerifySteps.ts` is T-CLAIM-02's and stays out of this task; if the survey finds a writer there, file the follow-up ordered after T-CLAIM-02.

## Goal
No step definition (or anything a `features/**` test spawns) writes, even transiently, a file that is in the repository. Steps that need a mutated fixture mutate a copy under a `mkdtemp(tmpdir())` directory and point the CLI at the copy. A pin extends T-TRK-04's so the class is closed for `features/**` too.

## Why
- `features/step-definitions/PaymentSteps.ts:62-75`, `withMutatedFixture` (used by scenarios S04 and S05): reads `fixtures/apps/payment-service.ts`, `writeFileSync`s a mutated version **over the repository file**, runs `checkPayment()` (the CLI `check` on that path), and restores in `finally`.
- `packages/translate/test/sourcemap.test.ts` reads the same file as its TypeScript source. Reproduced by the T-TRK-06 reviewer: `features/idempotent_payment.steps.test.ts` run beside 8 `sourcemap` runs failed 1 of 8 with `apps/payment-service.ts: ... withStoredReceipt: span says 76:34 but offset 2596 is 76:13` (the reader saw the mutated text).
- Inside `pnpm check` it cannot occur today, because `gherkin` runs after `unit` (`sequence.groupOrder` 2). It bites when a gherkin run overlaps a unit-project run in the same worktree (agents running subsets), and it blocks any future parallelization of the groups. A crash between mutate and restore also leaves the fixture corrupted in the working tree (`git status` dirty).
- Why T-TRK-04 missed it: `WALKED = packages, scripts, tests`; the tripwire's `REPO_PREFIXES` are `packages/`, `scripts/`, `tests/` and its roots are `tests` and `packages/*/test`; `PAYMENT_FIXTURE = "fixtures/apps/payment-service.ts"` matches none.
- Second in-repo writer found when filing: `ExtractSteps.ts:28` `makeTempProject` uses `mkdtempSync(path.join(REPO_ROOT, ".tmp-bdd-extract-"))`, a scratch dir at the repo root (removed in `finally`, `:89`). It is not under a walked tree today, but it is the same shape (transient files inside the worktree, left behind on a crash). Whether it must move to the temp dir depends on a constraint the implementer must establish (see Pitfalls: the project root may need to be inside the repo for `repoRelative`).
- Other steps (`TransferSteps`, `AuthorizationSteps`, `PaymentSteps.checkPayment`) spawn `src/cli.ts check <fixture> --proof <proof>`. Read at filing: `src/cli.ts` writes only to `--out`-style outputs (`:55-56`) and a `mkdtemp` probe dir (`:176-186`); the implementer confirms none of these three calls pass an in-repo output path.

## Findings addressed
- **T8** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-01**: no new decision. Same rule as T-TRK-04: tests write only under the temp root.

## Read first
- `features/step-definitions/PaymentSteps.ts` (`PAYMENT_FIXTURE`, `checkPayment`, `withMutatedFixture`, S04/S05 steps), `ExtractSteps.ts` (`makeTempProject`, `runExtract`), `TransferSteps.ts`, `AuthorizationSteps.ts`, `VerifySteps.ts` (already temp-rooted: `mkdtempSync(tmpdir())`).
- `src/cli.ts` (`check`: what it writes, how `<fixture>` and `--proof` are resolved; whether the fixture path must be inside the repo for imports such as `../../fixtures/...`).
- `tests/test-tree-purity.test.ts` and T-TRK-04 (task file and handoff).
- `packages/translate/test/sourcemap.test.ts` (how it picks `fixtures/apps/payment-service.ts`).
- `scripts/mutation-demo.mjs` (the S04/S05 comment says the discipline is "the same"; check whether it also mutates in place and, if so, whether anything runs it beside readers).

## Deliverables
1. **Survey (first, recorded in the handoff).** Every write-class call (`writeFileSync`, `writeFile`, `copyFileSync`, `cpSync`, `renameSync`, `rmSync`, `unlinkSync`, `mkdirSync`, `appendFileSync`, `createWriteStream`) under `features/**`, plus every child process those files spawn that takes an in-repo output path (the CLI with `--out`, `lake`, `node -e` witness scripts at `PaymentSteps.ts:214`). Classify each as temp-rooted, in-repo transient (PaymentSteps, ExtractSteps) or in-repo persistent. Repeat for `scripts/*.mjs` that tests spawn.
2. **`PaymentSteps.ts`:** `withMutatedFixture` copies the fixture (and whatever the CLI needs beside it to resolve, established by experiment) into `mkdtemp(tmpdir())`, writes the mutation there, runs `checkPayment` against the copy's path, and removes the temp dir in `finally`. `PAYMENT_FIXTURE` the repository file is only ever read. The "known-good text not found verbatim" assertion stays.
3. **`ExtractSteps.ts`:** move `makeTempProject` under the temp root if the CLI allows it, or else keep the repo-root scratch dir and pin it (a `.tmp-bdd-extract-` prefix check in the snapshot below, with the reason recorded). Either way, the dir is removed on failure too.
4. **Pin, extending `tests/test-tree-purity.test.ts`:**
   - **Static tripwire:** add `features` (and `fixtures`) to the repo-relative prefixes, and `features/**/*.ts` (including `features/step-definitions`) to `testSideFiles`' roots, so a write-class call on a literal or constant starting `fixtures/`, `features/`, `packages/`, `scripts/` or `tests/` is flagged. `ALLOWED` stays empty (the `.tmp-bdd-extract-` case, if kept, is a documented single entry with its reason).
   - **Dynamic snapshot:** a `snapshot()` over `fixtures/**` and `features/**` (path, size, sha256) taken before, **inside** and after the affected scenarios. The mutated run must be observable "inside": drive S04/S05's mutate → check path through an exported seam of `PaymentSteps.ts` (for example `withMutatedFixture(mutate, run)` where `run` takes the snapshot), not by spawning a child vitest. Equal before, inside and after, including when `run` throws.
   - Non-vacuity: assert the snapshot lists `fixtures/apps/payment-service.ts`.
5. **No behaviour change** for S04/S05: the mutated fixture is still rejected by the real gate and the original still passes, with the same assertions.

## Interface
```ts
// features/step-definitions/PaymentSteps.ts
// export function withMutatedFixture<A>(mutate: (original: string) => string, run: (mutatedPath: string) => A): A
// Invariant: fixtures/apps/payment-service.ts is byte-identical before, inside and after the call (and when run throws);
// `mutatedPath` is outside the repository.
```

## Instructions
1. Survey (Deliverable 1) and record it. Reproduce the race on the unfixed code for the record: a loop of 8 to 20 `pnpm exec vitest run packages/translate/test/sourcemap.test.ts` beside `pnpm exec vitest run features/idempotent_payment.steps.test.ts` (one heavy pair at a time; PROTOCOL 14). Record the failure count.
2. Write the pin first (dynamic snapshot over `fixtures/**` through the `withMutatedFixture` seam, and the static prefixes); it must FAIL on the current code. Then fix `PaymentSteps.ts` (and `ExtractSteps.ts` per Deliverable 3).
3. Run `pnpm exec vitest run tests/test-tree-purity.test.ts features/idempotent_payment.steps.test.ts features/ts_lean_extract.steps.test.ts`, then repeat the concurrent loop of step 1 on the fixed code (same count, expect 0 failures), then `pnpm exec vitest run --project gherkin`.
4. Run the full `pnpm check` once on the final tree (the diff touches `tests/**` and step definitions the gherkin project runs).

## Tests replaced (deleted / moved)
- **New at the interface:** the `features/**` + `fixtures/` extension of `tests/test-tree-purity.test.ts` (static prefixes and roots, dynamic snapshot through `withMutatedFixture`).
- **Deleted:** none.
- **Kept unchanged (regression guards):** every scenario of `features/idempotent_payment.feature` (S04 and S05 still reject the mutated workflow with the same assertions), the existing T-TRK-04 tests, and `packages/translate/test/sourcemap.test.ts`.

## Acceptance criteria
- [x] Survey of `features/**` writers and spawned in-repo writers recorded in the handoff, with each classified; `rg -n "writeFileSync|copyFileSync|cpSync|renameSync|rmSync" features` shows no write whose target is a repo-relative path (or the single documented exception).
- [x] Reproduction on unfixed code recorded (concurrent loop, failures out of N) and the same loop on fixed code gives 0 failures out of the same N.
- [x] `pnpm exec vitest run tests/test-tree-purity.test.ts` -> passes; it fails on the unfixed `PaymentSteps.ts` (control recorded).
- [x] Mutation proof: (M1) restore the in-place write in `withMutatedFixture` -> KILLED by the dynamic snapshot; (M2) put a `writeFileSync("fixtures/...")` in a step file -> KILLED by the static tripwire; (M3) drop `features` from the tripwire roots or `fixtures` from the snapshot -> KILLED (the detector self-test and the non-vacuity assertion). Each command and failing assertion recorded.
- [x] `pnpm exec vitest run --project gherkin` -> exits 0; `git status --short fixtures features` is empty afterwards.
- [x] `pnpm check` exits 0 (one full run on the final rebased tree)
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **The CLI may resolve imports and the project root relative to the repo.** A copy in `tmpdir()` may fail to resolve `../../fixtures/...` imports or `repoRelative` (T-TRK-04's handoff found `withProject` throws for a file outside `repoRoot`). Establish by experiment what `check` needs; copy the closure it needs into the temp dir rather than keeping the mutation in the repo. If the CLI genuinely requires an in-repo path, the fix is a per-run unique scratch dir under a gitignored root that no test reads (not the fixture itself), and the tripwire documents it; state which one in the handoff.
- **Restore on crash.** Copy-based mutation removes the need to restore, so do not leave a `finally` that writes the repo fixture back.
- **Stale mutated copy.** Use a fresh `mkdtemp` per call (scenarios may run in one worker with `isolate: false`).
- **The tripwire is an over-approximation.** Keep `ALLOWED` empty; a regex miss is closed by the dynamic snapshot, which is the load-bearing half.
- **Do not edit `VerifySteps.ts`** (T-CLAIM-02's, V8).

## Out of scope
- The group order or parallelism of vitest projects (T-TRK-02 / T-TRK-06).
- Timeouts (T-TRK-06).
- `VerifySteps.ts` and `scripts/tsl-census-e2e.mjs` (T-CLAIM-02).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T01:40Z · claude-impl7 · in-progress → review
- Did:
  - Survey of write-class calls under `features/**`: `PaymentSteps.ts` `withMutatedFixture` (was in-repo transient: rewrote `fixtures/apps/payment-service.ts`, restored in `finally`); `ExtractSteps.ts` `makeTempProject` (was in-repo transient: `mkdtempSync(REPO_ROOT/.tmp-bdd-extract-)`); `VerifySteps.ts` (temp-rooted: `mkdtempSync(tmpdir())`, all writes and the `--workspace/--report` outputs under it). `TransferSteps.ts`, `AuthorizationSteps.ts`, `PaymentSteps.checkPayment`: spawn `src/cli.ts check <fixture> --proof <proof>` with no output path; confirmed. No in-repo persistent writer. Spawned-process side effects: `src/cli.ts check` makes `fs.mkdtempSync("el-check-")` relative to cwd (repo root), removed in its `finally` (in-repo transient, outside fixtures/ and features/, owned by `src/cli.ts`, cwd-bound: with another cwd `installedEffectVersion` reads `node_modules/effect/package.json` relative to cwd and fails; not fixed here, see Open 1). `scripts/*.mjs`: `scripts/mutation-demo.mjs` also rewrites `fixtures/apps/permission-key.ts` in place, but no test, step or `pnpm check` step spawns it (only `scripts/pilot-evidence-pack.mjs`, manual; see Open 2).
  - `features/step-definitions/PaymentFixture.ts` (new, spawn-free): `PAYMENT_FIXTURE`, `ORIGINAL_PROCESS_PAYMENT`, `withMutatedFixture(mutate, run(mutatedPath))`. It copies the fixture into a fresh `mkdtempSync(tmpdir())` dir, writes the mutation there, runs against the copy, removes the dir in `finally` (also when `run` throws). The "known-good text not found verbatim" assertion is kept. Experiment: `check` needs only the single file (it parses one file with a per-file temp tsconfig and reads `node_modules/effect` from cwd), so a lone copy works and the gate/invariants/axioms are identical to the original's; S04's witness script imports the copy and needs `effect`, so the scratch dir carries a `node_modules` symlink to the repository's. `PaymentSteps.ts` imports it and re-exports `withMutatedFixture`; `checkPayment(fixture = PAYMENT_FIXTURE)`; S04/S05 pass the copy's path (same assertions, same CLI diagnostics).
  - `ExtractSteps.ts`: `makeTempProject` now `mkdtempSync(tmpdir())` plus a `node_modules` symlink (link target held in a constant `REPO_NODE_MODULES`). Experiment: S37..S40 pass unchanged from the temp root (diagnostic file names are project-relative; the renamed-`Effect` S40 resolves `effect` through the symlink). Removed in `finally` as before.
  - `tests/test-tree-purity.test.ts`: static tripwire gets prefixes `fixtures/` and `features/`, root `features/` (all `.ts`, so `step-definitions/`), `mkdtemp(Sync)` and `symlinkSync` as write-class calls, `path.join(...)`/`path.resolve(...)` first arguments, and `REPO_ROOT`/`REPO` as repo-root identifiers; `ALLOWED` is still empty. Detector self-tests for the new shapes and a test that the walk lists the step files. Dynamic: `snapshot(tops)` over `fixtures/**` and `features/**` before, inside and after `withMutatedFixture` (returns and throws), non-vacuity (lists `fixtures/apps/payment-service.ts`, `features/step-definitions/PaymentSteps.ts`, a `fixtures/golden/` file), mutated path under `os.tmpdir()` and outside every tracked tree, scratch removed, fresh dir per call.
- Acceptance:
  - Race on UNFIXED code (`/scratchpad/race.sh`: per round 1 `vitest run features/idempotent_payment.steps.test.ts` beside 4 parallel streams x 6 `vitest run packages/translate/test/sourcemap.test.ts`, plus a 2 ms poller reading `fixtures/apps/payment-service.ts`): first attempts without the poller, 1 round x 8 sequential runs and 3 and 8 rounds of 4x4 and 4x6 parallel runs, saw 0 failures in 248 runs (the reader's window is milliseconds). With the poller, 4 rounds: sourcemap failures 3 / 96, all `apps/payment-service.ts: ... withStoredReceipt: span says 76:34 but offset 2596 is 76:13`; the poller read mutated or missing text on 799, 542, 754 and 889 of about 5400 reads per round.
  - Same loop on FIXED code, 4 rounds: sourcemap failures 0 / 96, poller mutated reads 0 / 0 / 0 / 0 of about 5300; idempotent run exit 0 every round; `git status --short fixtures features` empty after.
  - Pin control (new test file against the unfixed step files, before the fix): 4 failed (`withMutatedFixture` not exported, so every dynamic test failed; static tripwire flagged `PaymentSteps.ts:70`, `:73` and `ExtractSteps.ts:28`).
  - `pnpm exec vitest run tests/test-tree-purity.test.ts features/idempotent_payment.steps.test.ts features/ts_lean_extract.steps.test.ts tests/vitest-projects.test.ts` -> exit 0, 4 files, 28 passed.
  - `pnpm exec vitest run --project gherkin` -> exit 0, 5 files, 31 passed (86 s); `git status --short fixtures features` empty afterwards; no `el-check-*` or `.tmp-bdd-extract-*` left at the repo root; no `tsl-bdd-*` left in TMPDIR.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0.
  - `node .tasks/tracker.mjs` -> exit 1 on the branch ONLY because `.tasks/TRACKER.md` is regenerated on main (TRK row claimed to in-progress); same as T-TRK-06's handoff. No other error (the V8 error from my first draft is gone, see Deviation 1). Run after merge on main.
  - `pnpm check` (full, final tree, load average about 150 at the end) -> exit 0, "run-check: all steps passed"; vitest 217 of 218 files pass, 6954 passed, 3 failed = the 3 KNOWN-FAILURE evaluate-decision differential lines (a 4th matching line is the control test's title).
  - `rg -n "writeFileSync|copyFileSync|cpSync|renameSync|rmSync" features` shows only temp-rooted targets (`PaymentFixture.ts` scratch, `VerifySteps.ts` temp root).
- Tree: `81491453a58326551fe147c166d07acfd7bc0ca1`; base `554e230fb9dea383541a8c590e4f421d62f5a845`.
- Baseline-only: yes (3 known evaluate-decision.differential failures only).
- Probes (each reverted, `git status` clean after): M1 in-place write restored in `withMutatedFixture` -> KILLED: 4 failures, dynamic "identical inside and after a call whose callback throws" (`expected [ ...(460) ] to deeply equal [ ...(460) ]`), "identical before, inside and after" (path not outside the repo), "fresh scratch directory", and the static tripwire. M2 `writeFileSync("fixtures/apps/payment-service.ts", "")` appended to `TransferSteps.ts` -> KILLED by "holds for every test-side .ts file". M3a drop `features` from the tripwire roots -> KILLED by "the tripwire walks features/". M3b drop `fixtures` from `BDD_TREES` -> KILLED by the non-vacuity test and the detector test (2 failures). M3c drop `features` from `BDD_TREES` -> KILLED likewise (2 failures). Extra: `ExtractSteps` back to `mkdtempSync(path.join(REPO_ROOT, ...))` is flagged by the tripwire (seen during development). Survivors: none.
- Regenerated artifacts: unchanged (no generator affected).
- Flakes: none.
- Evidence: commits f5426e3d and the following one on `tsl/T-TRK-07-steps-mutate-copies`; race scripts in the session scratchpad (not committed).
- Deviations: (1) New file `features/step-definitions/PaymentFixture.ts` (added to `touches`), and the purity pin imports `withMutatedFixture` from it, not from `PaymentSteps.ts` (which re-exports it, so the interface name in the task holds). Reason: `PaymentSteps.ts` spawns the CLI, so a test importing it must be added to `SPAWNING_TESTS` (rule (d)); that edit to `vitest.config.ts` is blocked by V8 (T-PIPE-07, status todo, touches it) and a `depends_on` edge on a todo task would have made this task unclaimable. A spawn-free seam module keeps the pin in the fast unit project. Accepted. (2) The "mutated path is outside the repository" assertion is "under `os.tmpdir()` and outside every tracked tree", because agent shells set `TMPDIR=<worktree>/.tmp` (inside the worktree, untracked, unwalked). (3) `makeTempProject` moved to the temp root, so no documented `ALLOWED` entry was needed.
- Open: (1) NEEDS FILING (low): `src/cli.ts check` creates `el-check-XXXX` in the cwd (repo root) for the duration of each gate run (removed in `finally`); the tripwire cannot see it (it is the CLI's, not a test's) and moving it needs `check` to stop depending on cwd for `node_modules/effect` (legacy lane, `src/`). Not under `fixtures/`, `features/` or the walked trees, so no reader race found. (2) NEEDS FILING (low): `scripts/mutation-demo.mjs` mutates `fixtures/apps/permission-key.ts` in place (restored in `finally`) when run by `scripts/pilot-evidence-pack.mjs`; nothing in `pnpm check` or the tests runs either, but a manual run beside `fixtures/apps` readers has the same race. `scripts/**` is outside this task's `touches`. (3) The static tripwire does not see paths built from non-literal parts (by design, over-approximation); the dynamic snapshot is the load-bearing half and covers only the S04/S05 path, so another future in-repo writer in a step is caught only by the static rule.
- Next: reviewer: merge needs `node .tasks/tracker.mjs --write` on main; rerun `race.sh`-style loop (a 2 ms poller on `fixtures/apps/payment-service.ts` beside `vitest run features/idempotent_payment.steps.test.ts` is the fastest signal).

### 2026-10-05T01:55Z · claude-reviewer · review → in-progress (CHANGES REQUESTED)
- Verdict: changes requested, one finding (F1). Everything else verified; no full `pnpm check` run (§9.2.5 only on approve).
- Verified:
  - Behaviour identical: `check` on the in-repo file vs on the tmpdir copy (same basename, in-repo copy placed at `fixtures/apps/zzcmp<n>/payment-service.ts`) gives byte-identical JSON modulo the `el-check-XXXX` temp name, for the S04 mutation (exit 2, gate block, same diagnostics), the S05 rename (exit 0, pass, PROVEN) and the identity. Namespace follows the basename, so the copy keeps `payment-service`.
  - `vitest run tests/test-tree-purity.test.ts features/idempotent_payment.steps.test.ts features/ts_lean_extract.steps.test.ts tests/vitest-projects.test.ts` -> exit 0, 4 files, 28 passed; `git status --short fixtures features` empty. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` -> exit 0.
  - Race, small version (2 ms poller on `fixtures/apps/payment-service.ts` beside `vitest run features/idempotent_payment.steps.test.ts`, 2 rounds each): in-place (unfixed) shape 643/2844 and 1348/4393 mutated reads; branch 0/5084 and 0/4055.
  - Mutants killed: withMutatedFixture without `rmSync` (2 dynamic failures); local `PAYMENT_FIXTURE` const + in-place write in PaymentSteps.ts (static tripwire); symlink dropped (killed by `idempotent_payment` S04 only under a TMPDIR outside the worktree, `env -u TMPDIR`: `Cannot find package 'effect'`; with the agents' `TMPDIR=<worktree>/.tmp` node resolves `effect` by walking up, so it survives there; acceptable, CI/default TMPDIR kills it).
- F1 (blocking): a regression of S04/S05 at the use site survives. Mutant: in `PaymentSteps.ts` define a local in-place `withMutatedFixture` (`writeFileSync(PAYMENT_FIXTURE, mutate(original))`, restore in `finally`) and drop it from the PaymentFixture import, keeping `PAYMENT_FIXTURE` imported. `tests/test-tree-purity.test.ts` -> exit 0, 10 passed (SURVIVES). Cause: `repositoryRelativeWrites` only resolves constants declared in the SAME file; moving `PAYMENT_FIXTURE` to `PaymentFixture.ts` made the exact pre-fix shape (`writeFileSync(PAYMENT_FIXTURE, ...)` in PaymentSteps.ts) invisible, and the dynamic half drives only `PaymentFixture.withMutatedFixture`, never PaymentSteps.ts (which can't be imported, rule (d)). So the pin no longer protects the production code path that S04/S05 use. Fix (any one): (a) resolve repo-relative constants across the `features/` files (collect constants from every walked file first, or include imported names such as `PAYMENT_FIXTURE`); and/or (b) a static test that `PaymentSteps.ts` imports `withMutatedFixture` from `./PaymentFixture.ts`, calls it for S04 and S05, and contains no write-class call at all; plus detector self-test for the cross-file constant. Then re-run mutant above: must be killed.
- Other static-rule misses (acceptable, record only): aliased imports (`writeFileSync as w`), `writeSync/openSync/truncateSync`, `spawnSync("cp"/"sed -i")`, paths built from non-literal parts; closed only by the dynamic half for the S04/S05 seam, so F1 matters.
- Open items answered: `src/cli.ts check` `el-check-XXXX` in cwd: no test, script or step lists the repo root (rg for root readdir: none), and only `src/cli.ts` mentions it besides its own diagnostics regex; concurrent runs get distinct random names, so no interference found (low). `scripts/mutation-demo.mjs` rewrites `fixtures/apps/permission-key.ts` in place; that file IS read by `tests/differential/permission-key.differential.test.ts`, `spec/scripts/check-source-maps.mjs` and `scripts/run-check.mjs` (permission-key step), so a manual `pilot-evidence-pack.mjs` run beside those can race (same class; keep as filed, low, manual only).
- Next: implementer fixes F1 and re-hands; reviewer repeats steps 1-4 on the delta, then rebases and runs the full gate once.

### 2026-10-05T02:20Z · claude-impl7 · in-progress → review (F1 fix)
- Did:
  - `tests/test-tree-purity.test.ts` only. (1) Static tripwire: `repositoryRelativeConstants(source)` split out; `repositoryRelativeWrites(source, importedConstants)` also resolves repo-relative constants collected across all `features/**/*.ts` (`featuresConstants()`), so `writeFileSync(PAYMENT_FIXTURE, ...)` in PaymentSteps.ts is flagged again though the constant lives in PaymentFixture.ts. Detector self-test for the cross-file shape (no hit without the shared set, hit with it, template-literal form). (2) New describe "PaymentSteps.ts reaches the payment fixture only through the PaymentFixture seam (static)": imports `withMutatedFixture` from `./PaymentFixture.ts` and defines none; calls it between the S04 and S05 markers and after the S05 marker; no write-class call of its own. (3) Header comment of the detector records the accepted gaps (aliased imports, writeSync/openSync/truncateSync, a child process running cp / sed -i, non-literal paths) and that the `node_modules` symlink is only load-bearing when TMPDIR is outside the worktree. Scenario behaviour untouched (no step or fixture file changed).
- Acceptance:
  - `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; `node .tasks/tracker.mjs` 1 (only "TRACKER.md is stale", fixed by `--write` on main).
  - `vitest run tests/test-tree-purity.test.ts tests/vitest-projects.test.ts features/idempotent_payment.steps.test.ts features/ts_lean_extract.steps.test.ts` -> exit 0, 4 files, 32 passed; `git status --short fixtures features` empty. (First run failed rule (d) of vitest-projects because my new comment contained the word of a child-process API; reworded.)
  - Rebased onto current main. Full `pnpm check` not run (reviewer's single run).
- Probes (each reverted; `vitest run tests/test-tree-purity.test.ts`, exit 1 = killed): F1 mutant (local in-place `withMutatedFixture`, seam import dropped, `PAYMENT_FIXTURE` import kept) KILLED, 3 failures (cross-file static tripwire, "imports ... defines none of its own", "no write-class call of its own"). Local `PAYMENT_FIXTURE` const + in-place write KILLED (2). `withMutatedFixture` without `rmSync` KILLED (2 dynamic). M2 `writeFileSync("fixtures/...")` in TransferSteps.ts KILLED (1). M3a drop `features` from roots KILLED (1). M3b drop `fixtures` from BDD_TREES KILLED (3). M3c drop `features` from BDD_TREES KILLED (2). Symlink dropped: killed under `env -u TMPDIR vitest run features/idempotent_payment.steps.test.ts` (`Cannot find package 'effect'`, 1 failed); survives with TMPDIR inside the worktree (documented). Survivors: none beyond that documented one.
- Tree: see HEAD of branch. Flakes: none.
- Next: reviewer: rerun the targeted set, rebase, one full `pnpm check`, then merge (`node .tasks/tracker.mjs --write` on main).

### 2026-10-05T02:10Z · claude-reviewer · review → done (APPROVED, round 2)
- F1 closed: cross-file constant resolver + 3 static PaymentSteps.ts tests. Base: main e09260f7 is an ancestor of the branch (no rebase needed).
- Commands: targeted vitest set (purity, idempotent_payment, ts_lean_extract, vitest-projects) -> exit 0, 4 files, 32 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` -> exit 0; full `pnpm check` -> exit 0, "all steps passed", 3 failed = the 3 KNOWN-FAILURE evaluate-decision lines, 6998 passed; load average 61 at end (1-min), 124/113 over 5/15 min. baseline-only: yes. `git status --short fixtures features` empty.
- Mutations (round 2): F1 mutant (local in-place withMutatedFixture, seam import dropped) KILLED (3 tests); no-rmSync KILLED (2); M2 write in TransferSteps KILLED; M3a (features root) KILLED; M3b/M3c (BDD_TREES) KILLED (3/2); symlink dropped KILLED under `env -u TMPDIR`; resolver probes: template literal with imported const KILLED, barrel re-export KILLED (name-based), renamed re-export (`FIX_ALIAS = PAYMENT_FIXTURE`) SURVIVES, `path.join(PAYMENT_FIXTURE)` into a derived const SURVIVES, `path.join("fixtures", ...)` of a bare directory const SURVIVES (all in a non-PaymentSteps file; accepted documented "non-literal parts" gap; PaymentSteps.ts itself is closed by the no-write-call test). Legit temp writes (mkdtemp + join(tmpdir()), template on a temp dir) not flagged. Minor: constants are matched by name across features/, so a temp variable named like a repo constant would be over-flagged (fails safe).

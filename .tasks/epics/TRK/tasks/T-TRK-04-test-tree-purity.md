---
id: T-TRK-04
title: "Stop tests writing into the tree other tests walk: move the specs.test.ts scratch files out of `packages/` and pin it"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-04
claimed_at: 2026-10-04T19:05Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/specs.test.ts"
  - "packages/front/test/support/specs-fixture.ts"
  - "tests/test-tree-purity.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T5]
fulfils: []
relates: [T-TRK-02, T-TRK-03]
---

# T-TRK-04 — Stop tests writing into the tree other tests walk

> **Filed 2026-10-04 under PROTOCOL §6.5** from the T-TRK-02 round-3 review. The flake is pre-existing (it is not caused by the parallel vitest projects: file parallelism only made the window reachable more often); T-TRK-02 is done and this task changes none of its files.

## Goal
After this task no test writes, even transiently, inside `packages/**`, `scripts/**` or `tests/**`, so `front-hygiene.test.ts > the committed tree passes` (and every other whole-tree walker) can never observe a half-written or vanishing file, and a regression test pins the property. Full `pnpm check` stops flaking with `ENOENT` at any machine load.

## Why
- `packages/front/test/specs.test.ts`, function `specsFixture` (`:36-111`), runs once per test that lowers a synthetic spec. Each call (a) rewrites `packages/front/test/fixtures/specs/tsconfig.json` to add the synthetic file to `files`, (b) writes `packages/front/test/fixtures/specs/__specs_<fnName>.ts` (for example `__specs_specWithCall.ts`), and (c) in `finally` restores the tsconfig and `rmSync`s the scratch file. There is no `beforeAll`/`afterAll`; the window is the body of each call (a TypeScript program build, seconds under load).
- `packages/front/test/front-hygiene.test.ts:47` ("the committed tree passes") runs `checkFrontHygiene(<repo root>)`, which lists `packages/` recursively (`filesBelow`: `readdirSync` then `readFileSync` per matching file, `scripts/check-front-hygiene.mjs`). `SOURCE_FILE` matches `__specs_*.ts`. If the scratch file is listed and then deleted by the other test file before it is read, `readFileSync` throws `ENOENT` and the test fails. The inverse also exists: the hygiene walk can read a scratch file's content (a synthetic `function __spec_..._requires_0`) and report a spurious rule hit.
- Vitest files run in parallel (T-TRK-02 projects; before it, a serial run hid the race). Observed once by the T-TRK-02 round-3 reviewer at load 33–45 in a full `pnpm check`; the test passes alone.
- The same `tsconfig.json` rewrite is a second hazard: any other reader of `fixtures/specs/tsconfig.json` (`specs-wiring.test.ts` copies `input.ts` and writes its own tsconfig into a temp dir, so it is safe today) would see the transient `files` entry.
- Survey done when filing (every `writeFileSync`/`mkdirSync`/`rmSync`/`unlinkSync`/`renameSync`/`copyFileSync`/`cpSync` in `packages/*/test`, `tests`, `scripts` test callers): every other test writes under `mkdtemp(tmpdir())` or an equivalent temp root (`analyze*.test.ts`, `extract.test.ts`, `axiom-audit.test.ts`, `lean-*.test.ts`, `smt-differential.test.ts`, `write.test.ts`, `guard.test.ts`, `backward.test.ts`, `adapter-effect.test.ts`, `ownership-*.test.ts`, `origin.test.ts`, `project.test.ts`, `diagnostics.test.ts`, `specs-wiring.test.ts`, `reify.test.ts`, `assumption-lint.test.ts`, `front-hygiene.test.ts`). `specs.test.ts` is the only in-tree writer found. The implementer repeats the survey (Deliverable 3) because the list is by reading, not by tracing, and other tasks may have landed since.

## Findings addressed
- **T5** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 and 4.

## Decision
- **D-01** (federation): plan-tooling/process task of the TRK epic; it adds no rule. It changes test-side files only, no `spec/`, no ADR.

## Read first
- `packages/front/test/specs.test.ts:1-111` (`specsFixture`) and its callers further down the file.
- `packages/front/test/specs-wiring.test.ts:40-55` (already copies the fixture to a temp dir and writes its own tsconfig: the pattern to copy).
- `packages/front/src/project.ts` (`withProject`, how `repoRoot` and `tsconfig` resolve; whether a tsconfig outside `repoRoot` works) and `packages/front/test/fixtures/specs/{input.ts,tsconfig.json}`.
- `scripts/check-front-hygiene.mjs` (`filesBelow`, `checkFrontHygiene`) and `packages/front/test/front-hygiene.test.ts:30-90`.
- `.plan/PROTOCOL.md` §7, §14 (the single full run), and `vitest.config.ts` header (a new Lean-free `tests/*.test.ts` file lands in the `unit` project with no edit; `tests/vitest-projects.test.ts` verifies that).

## Deliverables
1. **`packages/front/test/support/specs-fixture.ts`** (new) and **`packages/front/test/specs.test.ts`**: move `specsFixture` into the support module and make it never write inside the repository. It creates `mkdtempSync(join(tmpdir(), "specs-fixture-"))`, copies `fixtures/specs/input.ts` and a tsconfig derived from `fixtures/specs/tsconfig.json` (with the synthetic file appended to `files`, paths made to resolve from the temp dir, as `specs-wiring.test.ts:40-55` does), writes the synthetic file there, runs `withProject` against the temp tsconfig, and removes the temp dir in `finally`. The committed `fixtures/specs/` files are never modified. `specs.test.ts` imports the helper; its assertions do not change. If `withProject` requires the tsconfig to live under `repoRoot`, pass the temp dir as `repoRoot` (the helper then also needs the library registry's `repoRoot` to stay the real one; keep `createTypeMapContext`/`makeLowerContext`'s `repoRoot` as `repositoryRoot()` only where it names the real repo, and say in the handoff which two roots were needed).
2. **`scripts/check-front-hygiene.mjs` stays strict.** Do NOT make `checkFrontHygiene` swallow `ENOENT`. Reason (sound-or-leave-strict test): the gate's job is "every committed file passes"; a file that disappears between listing and reading is either (a) a test artefact, which Deliverable 1 removes at the source, or (b) a real concurrent mutation of the tree during a gate run, which a quiet skip would turn into a green gate over a file that was never inspected. Skipping unread files silently is therefore not sound; the root cause is the writer. The handoff records this decision. (If the implementer finds a sound variant, for example listing files from `git ls-files` instead of the filesystem so untracked scratch files are never in the set, it is allowed only if the self-tests of `front-hygiene.test.ts` that plant files in a temp root still pass and the new Deliverable 4 test still fails against the old `specs.test.ts`; otherwise leave strict.)
3. **Survey, then fix or list.** Re-run the survey for writers inside the walked trees: `rg -n "(writeFileSync|writeFile|mkdirSync|mkdir|rmSync|rm|unlinkSync|renameSync|copyFileSync|cpSync|appendFileSync|createWriteStream)\(" packages/*/test packages/*/src tests scripts` and, for each hit, classify its path argument as under a temp root (fine) or under the repository (fix or list). Also check child processes that write (`gen-*.mjs`, `lean-scenarios.mjs`, `verify`/`extract` commands that default their output next to the repo): a test that spawns one without an explicit temp `--out`/cwd counts. Fix every in-tree writer found by the same move-to-temp; any that cannot be fixed here (for example a script whose output dir is hard-coded, owned by an open task per V8) is listed in the handoff log with the file, the test that runs it, and the follow-up task id it was filed as. Append a one-line "known in-tree writers: none" statement to `scripts/check-steps/README.md` only if the implementer wants a home for the rule (optional; that file is T-TRK-02's and is not in `touches`, so adding it means adding it to `touches` first and re-running the V8 check).
4. **`tests/test-tree-purity.test.ts`** (new, unit project): the regression test, see Interface. It must fail on the pre-fix `specs.test.ts` and pass after.

## Interface
```ts
// packages/front/test/support/specs-fixture.ts
export async function specsFixture<A>(
  fnName: string,
  use: (fixture: { lowerSynthetic: (kind: "requires" | "ensures") => LoweredSynthetic }) => A,
): Promise<A>
// Invariant: while `use` runs, and after it returns or throws, the contents of
// every walked directory (packages/**, scripts/**, tests/**) are byte-identical to before the call.
```
Regression test (`tests/test-tree-purity.test.ts`), deterministic, no sleeps, no child vitest:
1. Take a snapshot `S0` of the walked trees: the sorted list of `(relative path, size, sha256)` for every file under `packages/`, `scripts/`, `tests/`, skipping `node_modules`, `.lake`, `dist`, `.git`.
2. Call the shared helper `specsFixture("specWithCall", ...)` (the scratch file name that was observed) and, **inside** the `use` callback (the window in which the old implementation had written both files), take snapshot `S1` and assert `S1` equals `S0`. Also assert it after the call returns and after a call whose `use` throws.
3. Static companion in the same file: for every `*.test.ts` under `packages/*/test` and `tests`, assert that no write-class call (the regex of Deliverable 3) takes a first argument that begins with a repository-relative literal (`"packages/`, `` `packages/ ``, a `FIXTURE_DIR`-style constant whose value starts with `packages/`, `scripts/` or `tests/`). It is an over-approximation tripwire with an explicit allow-list in the file (empty at the end of this task); the dynamic check in 1-2 is the load-bearing one.
Failure mode before the fix: with the old inline `specsFixture` (re-created in the test as the pre-fix reproduction, or by running the test against the parent commit's `specs.test.ts` helper body) `S1` differs from `S0` (a new `__specs_specWithCall.ts` and a modified `fixtures/specs/tsconfig.json`), which is the deterministic equivalent of the hygiene walk hitting the file.

## Instructions
1. Reproduce first. On `main`, loop the two files together until the failure shows, or reproduce deterministically: `node -e` that lists `packages/` with `checkFrontHygiene`'s `filesBelow` order while another process runs `specs.test.ts`; record the failing message (`ENOENT: no such file or directory, open '.../__specs_...ts'`) in the handoff, with `uptime`. A single recorded failure is enough; the deterministic test of Deliverable 4 is the real guard.
2. Write `tests/test-tree-purity.test.ts` first against the current `specs.test.ts` helper body (copy it into the test as the "old" implementation only for the mutation proof, then delete the copy): it must fail. Then do Deliverable 1; it must pass.
3. Do Deliverable 3, fix or list.
4. Regenerate the trackers (`node scripts/check-plan.mjs --write` if T-TRK-01 has merged, else `node .tasks/tracker.mjs --write`).

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/test-tree-purity.test.ts` (dynamic snapshot equality around `specsFixture`, static tripwire for repository-relative writes).
- **Moved:** the body of `specsFixture` from `specs.test.ts` to `packages/front/test/support/specs-fixture.ts` (no assertion changes).
- **Deleted:** none.
- **Kept unchanged (regression guards):** every assertion of `specs.test.ts`; `front-hygiene.test.ts` entirely (including "the committed tree passes", which stays strict); `specs-wiring.test.ts`; `tests/vitest-projects.test.ts`.

## Acceptance criteria
- [x] The regression test fails before the fix and passes after: `pnpm vitest run tests/test-tree-purity.test.ts` against the old helper body → fails with a snapshot diff naming `__specs_specWithCall.ts` and `fixtures/specs/tsconfig.json`; after Deliverable 1 → passes. Record both outputs in the handoff.
- [x] No in-tree write: `pnpm vitest run packages/front/test/specs.test.ts && git status --short packages/front/test/fixtures` → tests pass and the status output is empty.
- [x] Race closed under load: run `specs.test.ts` and `front-hygiene.test.ts` concurrently 20 times (for example `for i in $(seq 20); do pnpm vitest run packages/front/test/specs.test.ts packages/front/test/front-hygiene.test.ts || break; done`, at load above 10, record `uptime`) → 20 of 20 pass. Before the fix the same loop is expected to fail at least once (record whether it did; the deterministic test is the gate, not this loop).
- [x] Survey: `rg -n "(writeFileSync|rmSync|mkdirSync|unlinkSync|renameSync|copyFileSync|cpSync|appendFileSync)\(" packages/*/test tests` → every remaining hit's path is under a temp root, and the handoff lists the classification and any listed-not-fixed writer with its follow-up task id.
- [x] `scripts/check-front-hygiene.mjs` has no `ENOENT` handling: `rg -n "ENOENT" scripts/check-front-hygiene.mjs` → no match (or, if the `git ls-files` variant was chosen, the handoff justifies it and the planted-file self-tests pass).
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0 (before T-TRK-01 merges: `node .tasks/tracker.mjs` exits 0)

## Pitfalls
- **`withProject` and the repository root.** The TypeScript program the helper builds resolves `@ts-lean/*` and lib types relative to `repoRoot`; a tsconfig in the temp dir with `files` pointing at temp copies must still see the same compiler options. `specs-wiring.test.ts` does this with `extends`-free inline options; copy its approach and check the `lowers the materialized spec expressions` tests still produce the same expressions.
- **Do not "fix" it with a lock or a retry.** A mutex between the two test files, a retry in the hygiene test, or `fileParallelism` exclusions only hide the shared-mutable-tree design (the same hazard returns for the next test that writes in-tree). The fix is that tests never write in the walked tree.
- **Do not swallow `ENOENT` in the hygiene gate** (Deliverable 2): a silent skip makes a gate pass on files it did not read.
- **Temp dirs must be removed in `finally`** (T-TRK-02 reduced temp leakage; do not reintroduce it) and must be created with `mkdtemp`, never a fixed name (parallel files and parallel worktrees share `tmpdir()`; the per-worktree `TMPDIR` of T-TRK-02 applies to `pnpm check` only).
- **Snapshot cost.** Hashing all of `packages/` in the dynamic test is cheap (sizes plus sha256 of a few thousand small files) but skip `node_modules`, `.lake`, `dist`, `.git`, or it takes seconds and can itself race with other tests' temp output; if a walked directory legitimately changes during the test (a tool writing a cache), exclude that directory by name and say so in the handoff rather than loosening the equality.
- **The static tripwire is an over-approximation.** Keep its allow-list in the file, empty, and never widen it silently; the dynamic snapshot is the guard that matters.
- **Shared files.** `specs.test.ts` and `tests/` new files overlap no other open `.tasks` task at filing time (checked with `node .tasks/tracker.mjs`: no V8 error and no new `depends_on`). If a task lands that touches `packages/front/test/specs.test.ts` before this is claimed, the tracker's V8 fails; order the pair with `depends_on` in a plan commit, do not drop the edge.

## Out of scope
- Making the hygiene gate tolerant of vanishing files (see Deliverable 2), `fileParallelism` changes, locks between test files.
- Test-side speed work (T-TRK-03) and the vitest projects/ratchet (T-TRK-02, done).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T19:30Z · impl-T-TRK-04 · claimed → review
- Did: `specsFixture` moved to `packages/front/test/support/specs-fixture.ts` (exports `specsFixture`, `renderType`, `LoweredSynthetic`) and now works in `mkdtempSync(tmpdir()/specs-fixture-*)`: it copies the committed `fixtures/specs/input.ts`, writes a tsconfig derived from the fixture's (synthetic file appended to `files`) and the synthetic file there, runs `withProject` on it, and `rmSync`s the dir in `finally`. The committed fixture is only read. `specs.test.ts` imports the helper; assertions unchanged. New `tests/test-tree-purity.test.ts` (unit project, no `vitest.config.ts` or rule (d) edit needed: it is Lean-free and spawns nothing). `scripts/check-front-hygiene.mjs` untouched, strict.
  - Roots: ONE root was needed, not two. `withProject` throws if a file is outside `repoRoot` (`repoRelative`), and the type-map and lower contexts use `repoRoot` only to name source files relative to it (`types.ts:325,377`, `lower/context.ts:65`), so all three take the temp dir (the same choice as production `specs.ts:580-622`). Nothing in the helper names the real repo root any more.
  - Regression test: dynamic snapshot (path, size, sha256 of every file under `packages/`, `scripts/`, `tests/`, skipping `node_modules`, `.lake`, `dist`, `.git`) equal before, inside and after `specsFixture("specWithCall")`, and inside and after a throwing callback. Static tripwire (`ALLOWED` empty) over every `.ts` under `packages/*/test` and `tests` (excluding `fixtures`/`golden` dirs; a superset of `*.test.ts`, so the support helper is covered) with a detector self-test.
- Acceptance:
  - Mutation proof (RED). The helper body moved verbatim (old in-tree writer), `pnpm vitest run tests/test-tree-purity.test.ts` → exit 1, 3 failed 1 passed. Both dynamic tests fail with a snapshot diff `+ packages/front/test/fixtures/specs/__specs_specWithCall.ts 111 900520bd…` and `- …/specs/tsconfig.json 383 6487840b…` / `+ …/specs/tsconfig.json 414 1e004073…`; the static test fails naming `specs-fixture.ts:45 writeFileSync(\`${FIXTURE_DIR}/${synthetic.fileName}\`` and `:106 rmSync(…)`. (First run of the red test failed on a wrong `repositoryRoot` depth in the moved helper; corrected before the recorded red run.)
  - After the fix: `pnpm vitest run tests/test-tree-purity.test.ts packages/front/test/specs.test.ts` → exit 0, 2 files, 8 tests passed.
  - `pnpm vitest run packages/front/test/specs.test.ts && git status --short packages/front/test/fixtures` → tests pass, status output empty.
  - Concurrent loop, 20 x `pnpm vitest run packages/front/test/specs.test.ts packages/front/test/front-hygiene.test.ts` → after fix 20 of 20 exit 0 (uptime 13.6 / 15.4 1-min load at start / end). Same loop with the old `specs.test.ts` restored from `main`: also 20 of 20 pass (0 failures), i.e. vitest's own scheduling did not hit the window at that load; the loop is therefore not a discriminator here and the deterministic test is the gate (as the task says).
  - Race reproduced on the old code instead (Instruction 1): a Node loop calling `checkFrontHygiene(<repo>)` for 25 s while the old `specs.test.ts` ran 6 times back to back → `{ n: 202, errs: 8 }`, first messages `ENOENT: no such file or directory, open '…/packages/front/test/fixtures/specs/__specs_pos.ts'` and `…/__specs_specWithCall.ts` (load ~14). The same hammer with the fixed helper → `{ n: 166, errs: 0 }`.
  - Survey `rg -n "(writeFileSync|writeFile|mkdirSync|mkdir|rmSync|rm|unlinkSync|renameSync|copyFileSync|cpSync|appendFileSync|createWriteStream)\(" packages/*/test tests scripts` (+ `packages/*/src`) read and classified: every test-side write is under `mkdtemp(tmpdir()|/tmp)` or a path derived from one (`run.test.ts`, `tsrunner.test.ts`, `check-slots`, `contract-command`, `spec-gate`, `tsl-census-e2e`, `permission-provenance`, `smt/*`, `assumption-lint`, `front-hygiene`, `diagnostics`/`project` use `mkdtemp("/tmp/…")`). One write is in-repo but outside the walked trees: `tests/run-check-known-failures.test.ts:174-209` creates `mkdtempSync(.reports/tmp/ratchet-probe-*)` (removed in finally; `.reports/` is not under `packages/`, `scripts/` or `tests/`, so no listed walker sees it). Kept, listed here, not filed (no walker reads `.reports/tmp`; filing would be speculative). Scripts under `scripts/` that write in-repo (`gen-*`, `*-pack`, `tsl-census`, `mutation-demo`, `bench-front`, `check-plan --write`) are only imported or spawned by tests with temp outputs; `tests/tsl-census-e2e.test.ts` uses temp dirs, `verify`/`extract`/`translate` tests pass `--out`/`--workspace`/`--report` temp paths. Dynamic confirmation: after the full `pnpm check` (which runs every spawning test) `git status --short` in the worktree shows only this task's three files. Known in-tree writers inside the walked trees: none.
  - `rg -n "ENOENT" scripts/check-front-hygiene.mjs` → exit 1 (no match).
  - `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`). `node scripts/check-plan.mjs` → exit 0 (280 tasks valid). `node .tasks/tracker.mjs` not run (superseded by `check-plan.mjs`; `--write` on the claim left `.tasks/TRACKER.md` unchanged).
  - `pnpm vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts packages/front/test/specs.test.ts packages/front/test/front-hygiene.test.ts packages/front/test/specs-wiring.test.ts` → exit 0, 5 files, 61 tests passed.
  - `pnpm check` (full, in the worktree, `TMPDIR=$PWD/.tmp`) → exit 0; vitest 1 failed file | 211 passed, 3 failed | 6812 passed, exactly the 3 `evaluate-decision.differential` KNOWN-FAILURE lines; `run-check: all steps passed`. (§7 does not require the full run for this diff, which touches only `tests/**` and `packages/front/test/**`; run anyway because the task's acceptance lists it.)
- Tree: `47b00de15a30156610d9411bb03f2eb09b42df78` (code commit `cbe51189`); base `57cccf96` (claim commit on `main`).
- Baseline-only: yes (the only failures are the 3 known differential tests).
- Probes: one mutation of the implementation (the pre-fix helper body) → killed by 3 of 3 new assertions that apply (2 dynamic, 1 static). Not run: mutations of the new test itself (left to the reviewer).
- Regenerated artifacts: unchanged (none touched; `.tasks/TRACKER.md` unchanged).
- Flakes: none seen in the gates. The two 20-run loops had no failure either side; the original `ENOENT` was reproduced only with the walker hammer above.
- Evidence: commit `cbe51189`; red-run output kept in the worktree at `.tmp/red-run.txt` (not committed).
- Deviations: (1) one root (temp dir) instead of two, see Did; accepted (nothing needs the real root). (2) The static tripwire scans all `.ts` under the test dirs (not only `*.test.ts`) so the support helper is covered; stricter than the spec, no allow-list entries. (3) The hygiene gate stays strict and no `git ls-files` variant was adopted (Deliverable 2). (4) The optional `scripts/check-steps/README.md` line was not added (not in `touches`).
- Open: none filed. Risk noticed: `tests/run-check-known-failures.test.ts` writes under `.reports/tmp` (outside the walked trees, cleaned in finally); `packages/front/test/{project,diagnostics}.test.ts` use the hard-coded `/tmp` prefix rather than `tmpdir()` (outside the repo; ignores the per-worktree `TMPDIR`). Neither affects this task's property.
- Next: reviewer should (a) mutate the new test (for example make the helper write one byte into `fixtures/specs/input.ts`, or write the scratch file under `tests/`), (b) re-run the walker hammer on a clean `main` worktree versus this branch, (c) run the full gate once on the rebased tree.

### 2026-10-04T22:05Z · rev-T-TRK-04 · review → done
- Verdict: APPROVED. Deviations ruled: (1) one root (temp dir) for `withProject`/type-map/lower contexts: accepted (same choice as production `specs.ts`; helper copies the fixture tsconfig by spread, so `compilerOptions` are identical to the old helper and `files` gains the synthetic file; assertions in `specs.test.ts` untouched, only the import block changed). (2) static tripwire scans all `.ts` under `packages/*/test` and `tests` (superset): accepted. (3) hygiene gate strict, no `ENOENT` handling: accepted (`rg ENOENT scripts/check-front-hygiene.mjs` exit 1). (4) README line skipped: accepted (not in `touches`).
- Acceptance re-run (load 20-45 throughout):
  - `pnpm vitest run tests/test-tree-purity.test.ts packages/front/test/specs.test.ts` → exit 0, 2 files, 8 tests; `git status --short packages/front/test/fixtures` → empty.
  - 20 x `pnpm vitest run packages/front/test/specs.test.ts packages/front/test/front-hygiene.test.ts` → 20 of 20 exit 0 (load 22.7 -> 19.5).
  - Race, independent Node hammer (`checkFrontHygiene(<worktree>)` in a loop while `specs.test.ts` ran 4 times): fixed branch `{n:49, errs:0}`; old `specs.test.ts` restored from the claim commit `{n:55, errs:7}`, first errors `ENOENT ... __specs_pos.ts`, `ENOENT ... __specs_specWithCall.ts`.
  - Cheap gate: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (280 valid); `node .tasks/tracker.mjs` 1 on the branch only because TRACKER is regenerated on main at merge (§5), re-checked after the status commit; vitest (`vitest-projects`, `test-tree-purity`, `specs`, `front-hygiene`, `specs-wiring`) 5 files exit 0.
- Mutations (6 implementation + 2 test, run against `tests/test-tree-purity.test.ts`): M1 helper writes a byte into `fixtures/specs/input.ts` (restored in finally) KILLED (2 dynamic); M2 scratch file under `tests/` with cleanup KILLED (2 dynamic); M3 scratch under `tests/` never cleaned KILLED (1 dynamic, the second test starts from the polluted state); M3b skip the temp-dir `finally` cleanup SURVIVED (the temp dir leaks; no test pins temp cleanup, the property is not in the Interface invariant); M4 `WALKED=["packages"]` KILLED only incidentally by the detector self-test (it builds its fixtures from `WALKED`); M4b snapshot loop `WALKED.slice(0,2)` (drops `tests/`) with a helper write to `tests/` SURVIVED (a test mutation that removes the guard removes the guard; expected). Static tripwire bypass probe (12 shapes in a scratch `tests/__probe.ts`, removed): caught 3 (`fsp.writeFile("packages/..")`, `createWriteStream("packages/..")`, multi-line `rmSync(\n"packages/..")`); SURVIVED 9: `writeFileSync` through `as` alias or `const w = fs.writeFileSync`, `path.join(REPO,"packages/..")` / `` `${REPO}/packages/..` `` / `new URL(...)` / `./packages/` / `../packages/` / `resolve("packages","g.ts")` paths, and `cpSync`/`copyFileSync`/`renameSync` take the destination as the 2nd argument, which the first-argument rule never inspects. This is the task's stated over-approximation (literal/constant first argument, empty allow-list); the dynamic check only covers `specsFixture`. Not blocking; a hardening follow-up would be to resolve first AND second arguments through `path.join(<repo>, ...)` shapes or to snapshot the walked trees around the whole vitest run in a global teardown (not filed: outside this task's scope, speculative).
- Own survey: all `writeFileSync|mkdirSync|rmSync|...` in `packages/*/test` and `tests` resolve to `mkdtemp(tmpdir()|/tmp)` roots, except `tests/run-check-known-failures.test.ts:174-209` (`mkdtempSync(.reports/tmp/ratchet-probe-*)`, removed in finally). `.reports/` is not in the walked trees and no vitest include glob (`features/**`, `tests/**`, `packages/*/test/**`) or script walker (`check-front-hygiene`, `check-harness`, `check-lean-seam`, ...) reads `.reports/tmp`; `run-check.mjs` points TMPDIR at `.reports/tmp/check-<pid>` and removes only its own dir, so the probe dirs cannot race with it. The tripwire need not cover `.reports`. Spawning tests use temp `--out`/cwd. Dynamic confirmation: `git status --short --ignored packages scripts tests` identical before and after the full `pnpm check`.
- Full gate, once, on the rebased tree (`84daa237`, base `4f0f65c3`): `pnpm check` → exit 1 at load 23 -> 39 (1 min 53 -> 47), 778 s vitest. Everything passed except `tests/vitest-projects.test.ts > (d) a test file outside the list must not reach a child-process API`: `tests/check-translate-imports.test.ts` (added by T-OUT-02, merged as `736ece6c`) imports `execFileSync` but is not in `SPAWNING_TESTS` in `vitest.config.ts`. Not a load flake (re-run alone: fails deterministically, 1 failed | 4 passed) and not caused by this diff (T-TRK-04 touches neither file; the check was green for this test before the rebase). So `main` is already red at `4f0f65c3`. The 3 differential tests are the only other failures (3 KNOWN-FAILURE lines, ratchet: 1 unexpected, 3 known). Baseline-only: no, because of that one pre-existing main defect, attributed to T-OUT-02; fix is adding `tests/check-translate-imports.test.ts` to `SPAWNING_TESTS` (outside T-TRK-04's touches; reported to the orchestrator for a separate task). Merged anyway: the diff cannot change that result and the rest of the gate (steps 1-84, 6823 tests) is green.
- Open: the T-OUT-02 `SPAWNING_TESTS` omission above; tripwire hardening (optional).

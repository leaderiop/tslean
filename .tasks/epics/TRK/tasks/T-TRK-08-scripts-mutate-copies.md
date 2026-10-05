---
id: T-TRK-08
title: "scripts/mutation-demo.mjs mutates a temp copy, not fixtures/apps/permission-key.ts; the purity pin covers scripts/** mutation demos; el-check scratch dir investigated; static-tripwire survivors hardened"
phase: TRK
lane: process
status: review
owner: impl-T-TRK-08
claimed_at: 2026-10-05T01:19Z
size: S
priority: normal
depends_on: [T-TRK-07]
human_gate: null
touches:
  - "scripts/mutation-demo.mjs"
  - "scripts/pilot-evidence-pack.mjs"
  - "tests/test-tree-purity.test.ts"
  - "src/cli.ts"
  - "scripts/lib/permission-key-copy.mjs"
  - "scripts/check-steps/85-mutation-demo-copy.mjs"
  - ".reports/pilot/MUTATION-DEMO.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T9]
fulfils: []
relates: [T-TRK-04, T-TRK-07, T-TRK-02]
---

# T-TRK-08 — Scripts mutate a copy; the purity pin covers `scripts/**` mutation demos

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-07 reviewer's "Open" items (`[claude-filer8]`). T-TRK-07 (`done`) closed `features/**` and `fixtures/`; its reviewer and implementer left two low gaps and the tripwire's accepted survivors. T-TRK-07's task file is not edited. Ordered after it (V8: `tests/test-tree-purity.test.ts`; T-TRK-07 is `done`, so the edge is a record of the order and costs nothing).
>
> **Checked first, per §6.5:** no open task covers these. `rg -ln "mutation-demo|pilot-evidence|el-check-|test-tree-purity|src/cli.ts" .tasks/epics/*/tasks .plan/phases/*/tasks` open tasks: none (T-TRK-04, T-TRK-07 are `done`; the P0/M0 hits are `done`). No `depends_on` beyond T-TRK-07 is needed.

## Goal
No script in the repository (and nothing a script spawns) rewrites, even transiently, a file that is in the repository and read by a test, a gate or another script. `scripts/mutation-demo.mjs` mutates a copy under a `mkdtemp(tmpdir())` directory (or holds a guard that makes a concurrent reader impossible, with the reason recorded). `tests/test-tree-purity.test.ts` pins the class for `scripts/**` demos. The `el-check-XXXX` scratch directory that `src/cli.ts check` creates in the cwd is either moved under the temp root or recorded as an accepted, documented exception with the owner's decision. The tripwire's three accepted survivors are closed or recorded as accepted with a test that names them.

## Why
- **`scripts/mutation-demo.mjs`** (`:5`, `:30`, `:42`, `:72`, `:123-125`) reads `fixtures/apps/permission-key.ts`, `fs.writeFileSync`s a mutated version over the repository file, re-runs the differential test and the gate, and restores in `finally`. Three readers of the same file exist: `tests/differential/permission-key.differential.test.ts` (it is the script's own victim, run by the script itself), `spec/scripts/check-source-maps.mjs`, and `scripts/run-check.mjs` (the permission-key step). Nothing runs the script in `pnpm check` or in tests: it is run only by hand via `scripts/pilot-evidence-pack.mjs:135`, so there is no race inside the gate; a manual run beside any reader (an agent running a subset in the same worktree, a second shell) races exactly like T8 (`fixtures/apps/payment-service.ts`, T-TRK-07), and a crash between mutate and restore leaves the fixture corrupted in the working tree. Same class as T8.
- **Why the pin misses it:** T-TRK-04/07's static tripwire walks test-side files (`tests/**`, `packages/*/test/**`, `features/**`) and only the `testSideFiles` roots; `scripts/*.mjs` are not walked (they are `.mjs`, and not test files), and its dynamic snapshot covers `fixtures/**` and `features/**` through the `withMutatedFixture` seam only.
- **`src/cli.ts check`** (`:173`) does `fs.mkdtempSync("el-check-")`: relative to the cwd, i.e. the repo root, for the duration of each gate run (removed in `finally`, `:181-189`). The T-TRK-07 reviewer found no reader (no test, script or step lists the repo root; concurrent runs get distinct random names), so there is no race today. The CLI also reads `node_modules/effect` relative to the cwd (the reason the T-TRK-07 scratch dir carries a `node_modules` symlink), so moving the scratch dir to `os.tmpdir()` is only the first of two changes. `src/` is the legacy lane (P7-cutover); whether a change there is worth making, or the exception is recorded, is the investigation item.
- **Tripwire survivors accepted in T-TRK-07's review** (all in a non-`PaymentSteps.ts` file; `PaymentSteps.ts` itself is closed by the no-write-call test): (S1) a renamed re-export alias, `const FIX_ALIAS = PAYMENT_FIXTURE`, then a write to `FIX_ALIAS`; (S2) `path.join(PAYMENT_FIXTURE)` (or `path.join(REPO, "fixtures")`) assigned to a NEW const and written; (S3) `path.join(D, "apps")` where `const D = "fixtures"` (a bare directory const, no trailing slash, so it matches no `REPO_PREFIXES` entry).

## Findings addressed
- **T9** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 4 (the optional hardening, Deliverable 4, is part of the finding's closure only if done; otherwise each survivor is recorded as accepted with a named test, and the finding closes on 1 to 3).

## Decision
- **D-01** (the same rule as T-TRK-04/07): tests, steps and demos write only under the temp root.

## Read first
- `scripts/mutation-demo.mjs` (whole), `scripts/pilot-evidence-pack.mjs` (`:135-137`: how it consumes `mutation-demo.json` and its `OUT` dir), `scripts/run-check.mjs` (the permission-key step: what path it checks).
- `tests/test-tree-purity.test.ts` and T-TRK-04 / T-TRK-07 (task files and handoffs): `WALKED`, `BDD_TREES`, `REPO_PREFIXES`, `repositoryRelativeWrites`, `repositoryRelativeConstants`, `featuresConstants`, `ALLOWED`, `snapshot()`.
- `features/step-definitions/PaymentFixture.ts` (`withMutatedFixture`): the pattern to follow (copy into `mkdtemp(tmpdir())`, the node_modules symlink, `rmSync` in `finally`).
- `src/cli.ts` (`check`: `:165-190`, where `node_modules/effect` is read, what path the CLI needs beside the fixture).
- `tests/differential/permission-key.differential.test.ts` (how it picks the fixture path: constant or argument).

## Deliverables
1. **Survey (first, in the handoff).** Every write-class call (`writeFileSync`, `writeFile`, `copyFileSync`, `cpSync`, `renameSync`, `rmSync`, `unlinkSync`, `mkdirSync`, `mkdtempSync`, `appendFileSync`, `symlinkSync`, `createWriteStream`) in `scripts/**` and `spec/scripts/**`, classified: temp-rooted, in-repo transient (`mutation-demo.mjs`), in-repo persistent output by design (generators: `gen-*.mjs --write`, reports under `.reports/`; list them, they are not tests), or other. Anything in-repo transient that touches a file READ by another gate is a deliverable; the rest is recorded.
2. **`scripts/mutation-demo.mjs`:** mutates a copy. The differential test must run against the copy: establish by experiment whether `tests/differential/permission-key.differential.test.ts` takes the fixture path from an argument/env var (then pass the copy) or hard-codes it (then the test gains a path override, in this task's `touches`, or the demo spawns the gate on the copy and records why the differential re-run is replaced by an equivalent run). If the script genuinely needs the in-repo path, the fallback is a lock/guard: refuse to run when `git status --porcelain fixtures/apps/permission-key.ts` is dirty and take an exclusive lock file under the temp root that the readers do not honour, which is NOT a fix for concurrent readers, so state in the handoff that the copy approach was impossible and why. No `finally` that writes the repository fixture back remains. `result.restored` in `mutation-demo.json` is replaced by a check that the repository file is byte-identical before and after (sha256), which `pilot-evidence-pack.mjs` keeps reading under the same key or an updated one (update the pack in the same commit).
3. **Pin.** Extend `tests/test-tree-purity.test.ts`:
   - **Static:** a tripwire over `scripts/**/*.mjs` (and `spec/scripts/**/*.mjs`): a write-class call whose first argument is a literal or constant (resolved across the file and, as for `features/`, across a shared constants set where the constant is imported) starting `fixtures/`, `features/`, `packages/`, `scripts/`, `tests/` or `spec/` is flagged, except an explicit `ALLOWED` list of generator scripts (path + reason: "writes a generated artifact by design, D-11"), each entry pinned to the script's own `--check` mode existing. `ALLOWED` for non-generators stays empty. A detector self-test for the `.mjs` shapes (the `mutation-demo.mjs` pre-fix shape must be flagged).
   - **Dynamic:** a test that runs the (refactored) demo's mutation seam, if exported, or runs the script itself with `OUT` under the temp root, and asserts `snapshot(["fixtures"])` (path, size, sha256) is identical before, DURING (a poller callback inside the mutate step) and after. The run is a spawned process, so the test lives in the spawning project and is registered in `SPAWNING_TESTS` (rule (d)): `vitest.config.ts` belongs to T-TRK-02/05/06 (done) and T-PIPE-07 (todo); if a registration edit is needed and T-PIPE-07 is still open, order by a plan commit first (V8), or keep the dynamic half spawn-free by exporting the pure seam. Control: the pin fails on the unfixed script (recorded).
4. **`src/cli.ts` `el-check-XXXX` investigation (documented; a change only if cheap and safe).** Establish by experiment: (a) does `check` need the cwd for anything but `node_modules/effect` (the `proof/` path default, preludes); (b) would `fs.mkdtempSync(path.join(os.tmpdir(), "el-check-"))` change the Lean diagnostics (`Check.lean:` paths are matched by `/^(?:el-check-[^/]+\/)?Check\.lean:…/` at `:238`, so a temp-root prefix must still strip); (c) is the legacy lane scheduled for deletion (P7-cutover), which would make the change moot. Outcome, one of: (i) moved under the temp root with the diagnostics regex updated and `features/` + `scripts/run-check.mjs` unchanged in behaviour (byte-identical `check` JSON modulo the temp name, as the T-TRK-07 reviewer compared); (ii) kept, recorded as an accepted exception with the owner decision ("legacy `src/` out of scope until P7") in the handoff and a named test that fails if a SECOND in-repo scratch prefix appears at the repo root (a root-listing assertion over `el-check-*` / `.tmp-*` leftovers after a `check` run). Either way the handoff states the decision and why.
5. **Optional hardening of the tripwire survivors (S1 to S3).** Close each in `repositoryRelativeWrites` or record it as accepted with a named test: S1 by following `const X = <known repo constant>` aliases one level; S2 by treating `path.join/resolve(<known repo constant or prefix literal>, …)` assigned to a const as itself a repo constant; S3 by treating a bare directory const (`"fixtures"`, `"features"`, `"packages"`, `"scripts"`, `"tests"`) used as the first segment of `path.join/resolve` as repo-relative. Each closed survivor gets a detector self-test and a mutation that reintroduces it (KILLED). Where closing a shape would create a false positive on the existing tree, record the shape as accepted and cover it in the dynamic half instead (the dynamic snapshot is the load-bearing half).

## Interface
```js
// scripts/mutation-demo.mjs
// Invariant: fixtures/apps/permission-key.ts is byte-identical before, during and after a run
// (and after a crash): the mutation is applied to a copy under mkdtemp(tmpdir()).
```

## Instructions
1. Survey (Deliverable 1). Reproduce the hazard on the unfixed script for the record: a 2 ms poller on `fixtures/apps/permission-key.ts` beside one `node scripts/mutation-demo.mjs` (set `OUT` to a temp dir; one heavy process at a time, PROTOCOL 14); record mutated reads / total reads. Never run it beside a `pnpm check` of another agent in the same worktree.
2. Write the pin first (static detector self-test for the `.mjs` shape; dynamic snapshot); it must FAIL on the unfixed script. Then fix the script (Deliverable 2), then the investigation (Deliverable 4), then the optional hardening (Deliverable 5).
3. `pnpm exec vitest run tests/test-tree-purity.test.ts tests/vitest-projects.test.ts`, then the same poller on the fixed script (expect 0 mutated reads), `node scripts/pilot-evidence-pack.mjs` once if its inputs are available (otherwise record why not), and `pnpm check` once on the final tree.

## Tests replaced (deleted / moved)
- **New at the interface:** the `scripts/**` static tripwire and dynamic snapshot in `tests/test-tree-purity.test.ts`; hardening self-tests (Deliverable 5).
- **Deleted:** none.
- **Kept unchanged (regression guards):** every T-TRK-04/07 test of `tests/test-tree-purity.test.ts`, `tests/differential/permission-key.differential.test.ts` (unless it gains a path override), `tests/vitest-projects.test.ts`.

## Acceptance criteria
- [ ] Survey of `scripts/**` and `spec/scripts/**` writers recorded and classified; `rg -n "writeFileSync|copyFileSync|cpSync|renameSync|rmSync" scripts/mutation-demo.mjs` shows only temp-rooted targets (and the `OUT` report path under the temp root when invoked by the test).
- [ ] Race reproduced on the unfixed script (poller: mutated reads / total) and 0 on the fixed script; `git status --short fixtures scripts spec` is empty after a run.
- [ ] `pnpm exec vitest run tests/test-tree-purity.test.ts tests/vitest-projects.test.ts` passes; it fails on the unfixed `mutation-demo.mjs` (control recorded).
- [ ] Mutation proof, recorded KILLED/SURVIVED: (M1) restore the in-place `writeFileSync(FIXTURE, mutated)` -> KILLED (static and dynamic); (M2) drop `scripts` from the new tripwire roots -> KILLED; (M3) add a generator to `ALLOWED` without the `--check` mode it names -> KILLED; (M4) remove the temp-copy `rmSync` -> KILLED by the leftover assertion.
- [ ] `src/cli.ts el-check` decision recorded (moved with byte-identical `check` output, or the documented exception with its guard test).
- [ ] Hardening S1 to S3: each closed (self-test + KILLED mutation) or recorded as accepted with a named test.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **The demo's value is the real gate on a real mutation.** A copy must keep the same basename and namespace (T-TRK-07 found the gate derives the namespace from the basename) and carry what `check` needs (`node_modules` via the symlink pattern of `PaymentFixture.ts`), or the demo proves nothing.
- **Do not touch other agents' running state.** The demo runs the differential test and the gate; run it once, with `OUT` under the temp root, and never `pkill` (PROTOCOL 14).
- **Generators are not tests.** `gen-*.mjs --write` rewrite repo files on purpose (D-11); the tripwire's `ALLOWED` names them with the reason and the staleness gate (`--check`) is what keeps them honest.
- **`.mjs` has no types.** The static detector is regex-based and an over-approximation: keep `ALLOWED` tiny and let the dynamic snapshot carry the load.

## Out of scope
- The group order, parallelism and timeouts of the vitest projects (T-TRK-02/06).
- `features/**` (T-TRK-07, done) and `VerifySteps.ts` (T-CLAIM-02).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T01:50Z · impl-T-TRK-08 · claimed → review
- Did:
  - **Survey (Deliverable 1)** of every write-class call in `scripts/**` and `spec/scripts/**`. (a) Temp-rooted: `check-determinism`, `gen-lean-tokens` probe dir, `lean-scenarios` scenario dir, `drt-mutation`, `check-steps/80-drt-pr`, `spec/scripts/check-doc-examples`, `lib/check-slots` (slot dir), `run-check` (`.reports/tmp/check-<pid>`, git-ignored), now `mutation-demo`. (b) In-repo persistent output by design, not read by a gate: reports under `.reports/**` (`maintenance-dashboard`, `qadi-census`, `qadi-e043-subcensus`, `dpg1/g2/g3/pilot-evidence-pack`, `bench-front`, `tsl-census`, `tsl-census-e2e`, `spec/scripts/*dashboard*`). (c) Generators that rewrite a tracked file on purpose (D-11), each with its `--check`: `gen-lean-tokens` (`packages/translate/src/lean-tokens.ts`), `lean-scenarios` (`--write`), `gen-loop-examples`, `gen-lean-grids`, `gen-corpus-lean`, `gen-tsir-goldens`, `check-plan --write` (TRACKER; `check-plan` has no `--check` flag: stale = plain run exits 1). Only the first two have a repository literal the regex tripwire resolves; they are the `SCRIPT_ALLOWED` entries (path + reason + the `--check` mode, pinned by a test). The others build paths from non-literal parts (accepted gap of an `.mjs` regex detector; the staleness gates cover them). (d) In-repo transient that touches a file READ by another gate: ONLY `mutation-demo.mjs` (fixed). (e) Other: `g2-pack.mjs` makes `g2-diag-XXXX` in the cwd (root), removed in the same script, read by nothing; accepted exception, named in `CWD_SCRATCH_ACCEPTED` with a guard test (moving it would change the committed `.reports/g2/pack-summary.json`, which quotes the proof path).
  - **Race reproduced** on the unfixed script (`OUT` fixed, poller 2 ms): 813 mutated reads of 1529 (~53 %). Fixed script: 0 of 2019 (and 0 of 2652, 0 of 1249 in the hand-run poller script).
  - **`scripts/mutation-demo.mjs`** now mutates a COPY. New spawn-free seam `scripts/lib/permission-key-copy.mjs` (`withMutatedPermissionKey`): `mkdtemp(tmpdir())/repo/{fixtures/apps/permission-key.ts (mutated, same basename), tests/differential/<test> (byte copy), node_modules -> symlink}` plus `<scratch>/qadi -> ../qadi` (read only), so the UNMODIFIED differential test runs against the mutated module with cwd = the scratch repo (it hard-codes its fixture import, so a path override was impossible; the mirror layout makes the test untouched). The Lean gate gets the copy's path, repository cwd (output identical). `result.restored` keeps its key (pilot-evidence-pack unchanged) but now means sha256(repo fixture) before == after, and `fixtureSha256 {before, after}` is added. No `finally` writes the repository fixture. `rawStdout`/diagnostics replace the scratch path with the repository path so the JSON stays path-stable. Report dir overridable with `MUTATION_DEMO_OUT` (not `OUT`: the pack could inherit a generic `OUT`).
  - **Output comparison before/after** (modulo paths/timings/el-check names): identical except the new `fixtureSha256` field; stdout line identical (`restored=true | baseline green | ... | §93.9 DEMONSTRATED`). `node scripts/pilot-evidence-pack.mjs` exit 0, "6/6 criteria MET", `strengthOverTesting.ok true` (its regenerated `.reports/pilot` outputs were discarded, not committed).
  - **Pin (`tests/test-tree-purity.test.ts`)**: static tripwire over `scripts/**/*.mjs` + `spec/scripts/**` (new `spec/` prefix, constants shared across scripts only where imported, `SCRIPT_ALLOWED`), detector self-tests including the pre-fix demo shape; structure test that the demo imports and awaits the seam and every write-class call of the demo targets `OUT`; dynamic snapshot of `packages scripts tests fixtures features spec` before/inside/after the seam (normal and throwing callback), scratch removed, fresh dir per call. The detector now judges the DESTINATION of symlink/copy/rename (the first argument of `symlinkSync`/`copyFileSync` is only read; this removed a false positive on `ExtractSteps.ts`).
  - **Dynamic whole-demo check** `scripts/check-mutation-demo-copy.mjs` (hand-run, exit 0): polls the repository fixture every 2 ms while the whole demo runs, also asserts no leftover scratch dir under the temp root and none at the repository root. NOT a `pnpm check` step: a step needs a DoD merge-gate row = a `spec/` change = a CCR reserved in a claim commit; and a spawning vitest test needs a `vitest.config.ts` `SPAWNING_TESTS` edit that is unordered against open T-PIPE-07 and T-RUN-07 (V8). Both options are documented in the task as alternatives; the spawn-free seam is the in-gate half. Follow-up proposed below.
  - **Deliverable 4 `src/cli.ts` `el-check-XXXX`: outcome (i), moved.** Experiments: (a) `check` needs the cwd only for relative arguments and `node_modules/effect`; the scratch dir holds only `Check.lean`, and `lean` needs no cwd (preludes are concatenated into the file); (b) lean now runs INSIDE the scratch dir on the bare name `Check.lean`, so diagnostics read `Check.lean:L:C` and the remap regex (its `el-check-…/` prefix group is optional) is unchanged; (c) `src/` is legacy until P7-cutover (T-P7-03 todo), the change is 3 lines and `src/cli.ts` is in `touches`. Compared old vs new `check` on 6 cases (proven fixture, mutated copy -> block with Lean errors, broken proof file, payment, ledger with prelude, label-lattice with prelude): exit codes and stdout/stderr byte-identical after removing the `el-check-XXXX/` prefix (which only appeared in the Lean diagnostics, and only as the random scratch name). Guard tests: `src/cli.ts` uses `os.tmpdir()` + `cwd: tmpDir`; no script or `src/cli.ts` makes a scratch dir outside the temp root except `g2-pack`; the hand-run script asserts nothing new at the repository root.
  - **Hardening (Deliverable 5): S1, S2, S3 all closed** in `repositoryRelativeConstants` (fixed-point over aliases incl. `import { X as Y }`, root/prefix/constant `join/resolve` assigned to a const, bare directory consts), each with a self-test and a KILLED mutation. Controls that stay quiet: `join(REPO, ".reports", …)`; a name also bound to a temp dir in the same file (the detector is not scope-aware; accepted gap, named test S2).
  - Also: `.reports/pilot/MUTATION-DEMO.md` text (no longer "rewritten in place ... restored"); `touches` extended with `scripts/lib/permission-key-copy.mjs`, `scripts/check-mutation-demo-copy.mjs`, `.reports/pilot/MUTATION-DEMO.md`.
- Acceptance:
  - `pnpm exec vitest run tests/test-tree-purity.test.ts tests/vitest-projects.test.ts` -> exit 0, 2 files, 38 passed. Control: with the main-branch `mutation-demo.mjs` in place it FAILS (2 tests: `holds for every script` lists `scripts/mutation-demo.mjs:72/124 writeFileSync(FIXTURE`, and the demo-structure test).
  - `rg -n "writeFileSync|copyFileSync|cpSync|renameSync|rmSync" scripts/mutation-demo.mjs` -> only the report writes (`path.join(OUT, ...)`, `OUT` = `MUTATION_DEMO_OUT` or `.reports/pilot`); the copy writes live in the seam under `mkdtemp(tmpdir())`.
  - `node scripts/check-mutation-demo-copy.mjs` -> exit 0 (1249 reads during the run, 0 mutated); same script on the unfixed demo -> exit 1 (1364 of 2153 reads mutated). `git status --short fixtures scripts spec` clean after runs.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (280 tasks valid).
  - `node .tasks/tracker.mjs` -> exit 0 before the status flip; on this branch it exits 1 ONLY because the TRACKER is stale for `status: review` (TRACKER is regenerated on main at merge; the branch never edits it).
  - `pnpm check` (full, final tree code commit 2c8c162a; load average 14 at start) -> exit 0, `run-check: all steps passed`, exactly 3 KNOWN-FAILURE lines (the `evaluate-decision.differential` tests), 223/224 files, 7111/7114 tests. No `packages/drt/test/tsrunner.property.test.ts` failure occurred. A first full run failed ONLY at `11-dod-table` (a `scripts/check-steps/85-…` step I had added had no DoD row); that step was removed (see above) and the full run repeated green.
- Tree: code commit `2c8c162ad35a4c8d2354757c71dd0927a01eb603`, tree `21ec326ee99c920ece04738988523ddb50829e47`; base `a58d6326` (claim). The handoff commit that follows changes only this task file.
- Baseline-only: yes (the 3 known `evaluate-decision.differential` failures).
- Probes (mutations, `tests/test-tree-purity.test.ts` run per mutation): M1 demo writes the fixture in place again -> KILLED (static x2: `holds for every script`, demo-structure; dynamic: `check-mutation-demo-copy.mjs` exit 1, 1826/1839 reads mutated); M2 drop `scripts` from the walked roots -> KILLED (walk test + shared-constants test); M3 `SCRIPT_ALLOWED` names a script without `--check` -> KILLED; M4 seam keeps its scratch dir (no `rmSync`) -> KILLED (leftover assertions, both dynamic tests); S1 aliases not followed -> KILLED; S2 joins not followed -> KILLED; S3 bare dirs not repository-relative -> KILLED; `src/cli.ts` scratch back in the cwd -> KILLED (2 tests); destination rule reverted -> KILLED; seam also writes the repository fixture -> KILLED (snapshot before/inside/after); `spec` prefix dropped -> KILLED; `g2-pack` exception removed -> KILLED. 12 run, 12 killed, 0 survivors.
- Regenerated artifacts: unchanged (none of the D-11 artifacts is touched; `pilot-evidence-pack` outputs were regenerated for the check and discarded).
- Flakes: none.
- Evidence: commits `2c8c162a` (and the `5c1cd9b4` predecessor, same tree except the later rename); before/after demo outputs compared in the scratchpad, summarised above.
- Deviations: (1) the report-dir variable is `MUTATION_DEMO_OUT`, not `OUT` (a generic name could be inherited from a shell; accepted). (2) The dynamic whole-demo poller is a hand-run script, not a check step or spawning test (reasons above); the in-gate dynamic half is the seam snapshot. (3) `touches` gained three paths (listed above). (4) `result.restored` keeps its key with the sha256 meaning (the task allowed same key or updated one), so `pilot-evidence-pack.mjs` is unchanged.
- Open: follow-up (not created; needs a main/tracker edit and a CCR for the DoD row): wire `scripts/check-mutation-demo-copy.mjs` into `pnpm check` as a check step (DoD row + CCR) or as a `SPAWNING_TESTS` test once T-PIPE-07/T-RUN-07 no longer hold `vitest.config.ts`. Accepted gaps: aliased write functions, non-literal generator paths, name-based (not scope-aware) constants, `g2-pack` root scratch dir, the committed `.reports/pilot/mutation-demo.json` still has no `fixtureSha256` (regenerated by the next pack run).
- Next: reviewer should re-run the vitest pair, `node scripts/check-mutation-demo-copy.mjs`, the old/new `check` comparison for `src/cli.ts`, and decide whether to open the wiring follow-up.

---
id: T-TRK-08
title: "scripts/mutation-demo.mjs mutates a temp copy, not fixtures/apps/permission-key.ts; the purity pin covers scripts/** mutation demos; el-check scratch dir investigated; static-tripwire survivors hardened"
phase: TRK
lane: process
status: in-progress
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

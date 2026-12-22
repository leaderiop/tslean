---
id: T-PIPE-12
title: "The last three scripts that run the resolved lake binary (run-check, tsl-census-e2e, dpg1-pack) go through the LeanToolchain port, and every L1 scan covers scripts"
phase: PIPE
lane: evidence
status: done
owner: wf123-impl-T-PIPE-12
claimed_at: 2026-12-22T08:06Z
size: S
priority: normal
depends_on: [T-PIPE-11]
human_gate: null
touches:
  - "scripts/check-lean-seam.mjs"
  - "scripts/run-check.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/dpg1-pack.mjs"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
kpis: []
adrs: [ADR-EL-002, ADR-EL-003]
evidence: []
ccr: null
decision: [D-07, D-12]
findings: [C07.16]
fulfils: []
relates: [T-PIPE-06, T-PIPE-11, T-PIPE-EXIT]
---

# T-PIPE-12 — No script holds the lake binary; every L1 scan sees the scripts

> **Filed under PROTOCOL §6.5** from the T-PIPE-EXIT implementer. The T-PIPE-06 reviewer's handoff says T-PIPE-11 was amended with three more scripts. That amendment is in no commit (`git log --all -S'dpg1-pack' -- '.tasks/epics/PIPE/tasks/T-PIPE-11-*'` prints nothing), so T-PIPE-11 closed without them.

## Goal
No file under `scripts/`, `spec/scripts/` or `tests/` runs `lake` or `lean` except through `packages/cli/src/lean/index.ts`, and check step 82 fails if one does so in any spelling it already knows under `packages/`.

## Why
- **C07.16.** Three scripts take the resolved binary out of the module and run it: `scripts/run-check.mjs:642` (`run(resolveLake().path, ["build", "EffectLean"])`), `scripts/tsl-census-e2e.mjs:55,389` (`lakeBin`, then `run(lakeBin, ["build", "--no-build", lean], workspace)`), `scripts/dpg1-pack.mjs:77` (a command string for `execSync`). D-12 L1 allows one spawner.
- Step 82 passes on them. T-PIPE-11 widened only the variable-spawn scan (`SPAWN_LAKE_VAR`); these three spawn through a local wrapper or a string. The scans that would see them (`LAKE_PATH_LEAK`, `LITERAL_FIRST`, `OTHER_SPAWNERS`, `SPAWN_IMPORT_ALIAS`) still sit under `file.startsWith("packages/")`.

## Findings addressed
- **C07.16** (new, `.tasks/FINDINGS.md`): fully.

## Decision
- **D-12 L1**: one spawner. Nothing is re-decided.

## Read first
- `scripts/check-lean-seam.mjs` (`findViolations`), `packages/cli/src/lean/toolchain.ts` (`build`, `buildAsync`, `version`), `scripts/lib/lean-run.mjs` (T-PIPE-11's printer).
- The three call sites, and `tests/run-check.test.ts`, `tests/tsl-census-e2e.test.ts`.

## Deliverables
- The three scripts call `processToolchain(resolveLake())`; none reads `.path`.
- `scripts/check-lean-seam.mjs`: the four `packages/`-only scans apply to every file outside the module. `EXEMPT_UNTIL` stays `src/` alone.
- `packages/cli/test/lean-toolchain.test.ts`: a red case under `scripts/` for each widened scan.
- `tests/pipe-12-*.test.ts`: a fake lake pins, for `run-check` and `tsl-census-e2e`, that a failing build is reported as failing.

## Instructions
1. `run-check.mjs`: use `buildAsync` (the wrapper is asynchronous) and print the run with `reportLeanRun`; keep the step name `lake-build:EffectLean` and lake's exit code.
2. `tsl-census-e2e.mjs`: `build(workspace, ["--no-build", lean]).exit === 0`. The port passes the target list to lake verbatim, so no new capability is needed. The port throws when lake cannot run, where the wrapper returned status 1: keep `built: false` or fail loudly, and record the choice.
3. `dpg1-pack.mjs`: `version(process.cwd())`, still `UNAVAILABLE` when it throws.
4. Widen the scans. Applied to `main` as they are, they report the three scripts and one false positive: `scripts/check-steps/52-lake-tslean-examples.mjs:13,14`, where `path.join("lean", …)` matches `LITERAL_FIRST`. Refine the pattern; do not exempt the file.

## Tests replaced (deleted / moved)
- **New:** the red cases and `tests/pipe-12-*.test.ts`. **Deleted:** nothing. **Kept unchanged:** `tests/run-check.test.ts`, `tests/tsl-census-e2e.test.ts`, `tests/pipe-11-*.test.ts`.

## Acceptance criteria
- [x] `rg -n 'resolveLake\([^)]*\)\s*\.\s*path|lakeBin' scripts spec/scripts tests -g '!scripts/check-lean-seam.mjs'` → no match.
- [x] `node scripts/check-lean-seam.mjs` → exit 0; with each of the three old spellings restored in turn → exit 1, `L1`.
- [x] `pnpm vitest run packages/cli/test/lean-toolchain.test.ts tests/pipe-12-*.test.ts tests/run-check.test.ts tests/tsl-census-e2e.test.ts` → passes.
- [x] `node scripts/check-plan.mjs` exits 0.
- [x] `pnpm check` exits 0 (reviewer §9 step 5; solo, §7 exception (a)).

## Pitfalls
- `run-check.mjs` is the gate itself: a build failure it swallows turns every later Lean step's evidence stale. Prove the failing case red.
- Do not widen the module (D-12).
- A new test file that spawns processes needs a `SPAWNING_TESTS` entry.
- `T-P2-161` (blocked) also lists `scripts/run-check.mjs`: re-check the overlap at claim time.

## Out of scope
- New toolchain capabilities; `src/` (legacy, P7); spellings no text scan can follow (a command in an unrelated variable name).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T09:25Z · wf123-impl-T-PIPE-12 · in-progress → review
- Did: `run-check.mjs` builds EffectLean with `buildAsync` + `reportLeanRun`, `tsl-census-e2e.mjs` asks `build(workspace, ["--no-build", lean])`, `dpg1-pack.mjs` asks `version(process.cwd())`; none reads `.path`. The four `packages/`-only L1 scans now apply to every file outside the module; `EXEMPT_UNTIL` is still `src/` alone. `LITERAL_FIRST` skips a path builder (`path.join`, `path.resolve`, bare `join`/`resolve`), so check step 52 passes without an exemption.
- Choices recorded:
  - **Census, lake cannot run: fail loudly** (Instructions 2). `measureE2e` throws when lake is missing (before the CLI runs) or is killed; the old wrapper turned both into `built: false`, a measurement nobody made. The module no longer resolves lake at import.
  - **run-check, interrupt.** `buildAsync` puts lake in its own process group, so Ctrl-C no longer reaches it. `finish` aborts the call, which kills lake; a test pins it with SIGTERM.
  - **run-check, visible changes.** Lake's output is printed only when the build fails (it was streamed). A lake that cannot be started fails the step with exit 1; it was exit 4.
- Acceptance:
  - `rg -n 'resolveLake\([^)]*\)\s*\.\s*path|lakeBin' scripts spec/scripts tests -g '!scripts/check-lean-seam.mjs'` → no match (exit 1)
  - `node scripts/check-lean-seam.mjs` → exit 0. With `main`'s copy of each script restored in turn → exit 1, `L1`: `run-check.mjs:642`, `tsl-census-e2e.mjs:55`, `dpg1-pack.mjs:77`
  - `pnpm vitest run packages/cli/test/lean-toolchain.test.ts tests/pipe-12-lean-scripts.test.ts tests/run-check.test.ts tests/tsl-census-e2e.test.ts` (plus both `pipe-11` files and `tests/vitest-projects.test.ts`) → 7 files, 109 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `pnpm check` exits 0: the reviewer's line, deferred to §9 step 5. The implementer's one run under §7 exception (a), on the code commit → exit 0, 17668 tests, 0 unexpected failures, the 3 known `evaluate-decision.differential` failures. `baseline-only: yes`. It contains the whole `packages/cli` suite and every check step.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-PIPE-12` → 0. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 82-lean-seam` → 0; `--step 52-lake-tslean-examples` → 0.
- Red first: `tests/pipe-12-lean-scripts.test.ts` against `main`'s three scripts → 7 of 9 fail (the two dpg1-pack tests pass on both: its behaviour is unchanged).
- Mutations (30 of 30 killed), by killing test:
  - `run-check.mjs` → pipe-12 "a failing build fails the gate…": result swallowed; `reportLeanRun` dropped; target dropped. "a passing build is one…": wrong workspace. "a lake killed by a signal, or missing…": the throw read as status 0. "an interrupted run (SIGTERM)…": the abort cleanup removed; the signal not passed.
  - `tsl-census-e2e.mjs` → pipe-12 "asks lake about every generated module…": `=== 0` → `>= 0`, → `!== 0`; `--no-build` dropped; wrong workspace. "a lake that cannot run is an error…": the throw caught as not built. "a missing lake is an error before the CLI runs": lake resolved late.
  - `dpg1-pack.mjs` → pipe-12 "records UNAVAILABLE…": the fallback removed. "records `lake env lean --version`…": wrong workspace.
  - `check-lean-seam.mjs` → lean-toolchain "L1: each of those spellings fails in a script…": the `packages/` restriction restored; the exemption check removed; each of the 4 scans disabled. "L1: a path built from the lean/ directory…": the path-builder test removed, inverted, unanchored at either end, without `join`, without `resolve`, without the bare form; the callee captured without its dots. "the repository passes": the module itself scanned.
- Touches: the glob was narrowed to `tests/pipe-12-lean-scripts.test.ts` in the claim commit. `vitest.config.ts` gains one `SPAWNING_TESTS` entry (§8). No §8.1 hub, no `spec/` change, no regenerated artifact.
- Open: none. Review solo (§7 exception (a)).

### 2026-12-22T10:53Z · wf123-rev-T-PIPE-12 · review → done
- Verdict: **approved** (solo, §7 exception (a): the diff touches `scripts/**`).
- Diff: matches Deliverables, nothing from Out of scope; no tracker edit; `--touches-diff` → 0. Pitfalls met: the failing build is pinned red, the module is not widened, the new file is in `SPAWNING_TESTS`.
- Deviations accepted: the census throws when lake cannot run (Instructions 2 allows it); run-check prints lake's output only on failure (as check steps 50 to 80 do since T-PIPE-11); a lake that cannot start fails the step with exit 1, still red; the interrupt aborts the call (`finish` aborts before `process.exit`, and the port sends SIGKILL to the group synchronously).
- Acceptance, re-run by me:
  - `rg` line → no match (exit 1). `node scripts/check-lean-seam.mjs` → 0; `main`'s old copy of each script restored in turn → 1, `L1` at `run-check.mjs:642`, `tsl-census-e2e.mjs:55`, `dpg1-pack.mjs:77`
  - vitest: the 4 acceptance files + both `pipe-11` files + `tests/vitest-projects.test.ts` → 7 files, 109 passed
  - `node scripts/check-plan.mjs` → 0
  - `pnpm check` → **exit 0** on the branch rebased onto bfc8e0218 (head 02e36444f; started 2026-12-22T09:48Z at load 22.13): 17671 tests, 0 unexpected failures, the 3 known `evaluate-decision.differential` failures; 99 steps ok, `lake-build:EffectLean` and `82-lean-seam` among them. `baseline-only: yes`. It ran under the `local` profile, step 68 and the Stryker fixture tests included: it started 12 minutes before D-21 item 6 (29b2dbbc0) landed.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0.
- Mutations (independent, hand-applied): 14 run, 13 killed, 1 equivalent.
  - run-check: failure heading dropped; `mustPass` → `timed`; `buildAsync` → `build`; lake's code normalised to 1; build moved after the heavy steps: all killed by pipe-12.
  - census: arguments swapped; `=== 0` → `<= 3`; shared modules assumed built: killed by pipe-12. dpg1-pack: fallback text changed: killed by pipe-12.
  - seam: `LITERAL_FIRST` without `lean`; the `REACHES_SPAWN` guard removed; scans widened to `scripts/` only; `run` counted as a path builder: killed by lean-toolchain. Survivor: the literal branch of the alias scan removed. Equivalent, and not this diff's line: `LAKE_NAME` matches every string that branch matches.
  - Test mutant: the fake lake's failing build exits 0 → red. Probe: the interrupt test with SIGINT (exit 130) → passes, lake is dead.
- `main` moved during the full run (44d6d3c51, 29b2dbbc0, e51585750, ed0e9be12: `.plan`/`.tasks` files only). Rebased, `range-diff` unchanged; re-run: check-plan, touches-diff, seam, hygiene, typecheck → 0; `tests/check-plan.test.ts` + pipe-12 → 231 passed.
- R4: no regenerated artifact listed. Open: none.

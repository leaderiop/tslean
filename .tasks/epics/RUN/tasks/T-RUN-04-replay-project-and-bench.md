---
id: T-RUN-04
title: "Lean replay for --project and --bench through the pipeline's oracle build"
phase: RUN
lane: drt
status: done
owner: impl-T-RUN-04
claimed_at: 2026-10-06T00:30Z
size: M
priority: critical-path
depends_on: [T-RUN-03, T-PIPE-05]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/lean/**"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/replay-target.test.ts"
  - "vitest.config.ts"
  - "spec/components/010-smt-analyzer.md"
  - "spec/README.md"
  - "docs/cli.md"
kpis: [TSL-S8, TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-213
decision: [D-06, D-07, D-10]
findings: [C06.3]
fulfils: []
relates: []
---

# T-RUN-04 — Lean replay for --project and --bench through the pipeline's oracle build

## Goal

`ts-lean analyze --project <tsconfig>` and `ts-lean analyze --bench` replay every counterexample on the Lean oracle too. The oracle is built from exactly the analyzed program, or from the bench's scratch module set, **once per run** and lazily on the first replay.

The build goes through the pipeline and the Lean toolchain seam:
- `translate()` produces the module and oracle files;
- `prepareWorkspace` writes a generated workspace with a `tsl-oracle` executable stanza;
- `buildOracle(tc, workspace)` builds it.

T-RUN-03's placeholder skip ("project/bench oracle build: T-RUN-04") is gone.

Bench timings record the one-time build separately, as `oracleBuildMs` in `<out>.timings.json`. The TSL-E5 median stays the replay time, and the report stays byte-identical across runs.

## Why

- **C06.3, the second half.** T-RUN-03 replays on the Lean oracle in corpus mode, where `tsl-oracle` is the repository's own executable. There is no oracle for:
  - an arbitrary `--project` program. Its translation lives in a generated workspace, and T-P2-43's `verify --project` builds its libraries but no oracle;
  - the bench's seeded functions. `benchSet()` in `analyze.ts:138` writes scratch TS modules; their TSIR is hand-built and never translated.

  Without this task ADR-EL-015 holds only for the corpus, and every `--project`/`--bench` REFUTED row says `lean: skipped`.

## Findings addressed

- **C06.3**, closed fully together with T-RUN-03: every analyze mode replays on both sides, or records an explicit skip reason.

## Decision

- **D-06 Decision 6.** In `--project` and `--bench` modes, D-07's pipeline builds the oracle for the analyzed program or the bench module set: once per run, lazily, through the Lean toolchain seam.
- **D-06 Consequences 4.** Bench timings exclude the one-time build and record it as `oracleBuildMs`, so TSL-E5's median stays the replay time.
- **D-07.**
  - `prepareWorkspace(dir, spec)` owns generated workspaces, with the T-P2-43 guards and the T-P2-58 manifest rule.
  - `buildOracle(tc, root)` builds `tsl-oracle` at a Lake root.
  - The toolchain module lives at `packages/cli/src/lean/` (D-10 §4). `WorkspaceSpec` gains an optional oracle executable, so the oracle stanza is written by the one owner of generated lakefiles, never appended from outside.

## Read first

- `.tasks/decisions/D-06-ts-runner-and-replay.md`: Decision 6, Consequences 4, Open risks ("Oracle build cost").
- `.tasks/decisions/D-07-cli-pipeline-and-toolchain.md`: the Interface sketch (`prepareWorkspace`, `WorkspaceSpec`, `projectTarget`, `buildOracle`), and Consequences 5 (T-P2-58).
- `packages/cli/src/lean/**` and `packages/cli/src/pipeline/**`, as T-PIPE-01…05 left them.
- `packages/translate/src/translation.ts#translate` (T-OUT-01/02): the oracle files and the dispatch table (`translation.oracle`).
- `packages/cli/src/commands/analyze.ts`, as T-RUN-03 left it: `benchSet()` (`:100–172` on `main` @ 87316129), the bench loop (`:548–605`), and the timings object.
- `packages/cli/src/replay-target.ts` (T-RUN-03): the lazy `oracle` thunk.
- `packages/cli/test/analyze-lean-replay.test.ts` (T-RUN-03).
- `lakefile.toml`: the repository's `tsl-oracle` `[[lean_exe]]` stanza, the model for the generated one.

## Deliverables

- **`packages/cli/src/lean/**`**, the module that owns `prepareWorkspace`:
  - `WorkspaceSpec` gains `oracle: { readonly exe: "tsl-oracle"; readonly root: string } | null`.
  - When it is set, the generated `lakefile.toml` carries a `[[lean_exe]]` stanza with that root, and the generated-lakefile header and guards are unchanged.
  - The unit test covering `prepareWorkspace` gains the oracle case.
- **`packages/cli/src/pipeline/oracle-build.ts`** (new). `buildProgramOracle(tc, program, dir)` takes a program (`TsirModule[]` plus source root):
  1. calls `translate(modules, { root })`;
  2. writes the module files and the oracle files under `dir/<Root>`;
  3. calls `prepareWorkspace(dir, { …, oracle: { exe: "tsl-oracle", root: "<Root>.Oracle" } })`;
  4. calls `buildOracle(tc, dir)`.

  It returns `OracleCommand | { unavailable: string }`. It never throws for a failing build: a failure is `unavailable` with the build's first error.
- **`packages/cli/src/commands/analyze.ts`:**
  - `--project` passes a lazy thunk to `openReplayTarget` that calls `buildProgramOracle` with the extracted program. The workspace is a temp dir, removed in `finally` unless `--keep-workspace` is set; `--keep-workspace` is added and documented.
  - `--bench` translates the seeded TSIR modules (`benchSet()`), builds **one** oracle for all of them in the scratch directory, lazily, and passes it to the target.
  - The one-time build is timed separately: `timings.oracleBuildMs` for `--project` and corpus mode, and `timings.bench.oracleBuildMs` for the bench. Per-entry `ms` excludes it.
  - `--lean-replay off` skips the build entirely.
  - `--oracle <exe>` still overrides every mode.
- **`packages/cli/src/replay-target.ts`:** the T-RUN-03 placeholder skip for project and bench modes is removed. The `functions` lookup covers the translated program's oracle table, so refusals are reported with the translator's reason text.
- **`packages/cli/test/oracle-build.test.ts`** (new):
  - `buildProgramOracle` over a two-module fixture program (with the recorded toolchain adapter from T-PIPE-03, so no Lean is needed) makes the expected `build` port call and writes the lakefile with the oracle stanza;
  - over the real toolchain (one test, gated like the other real-Lean tests), the built oracle answers `{"fn": …, "args": […]}` correctly;
  - a failing build becomes `unavailable` with the first error.
- **`packages/cli/test/analyze-lean-replay.test.ts`** gains:
  - (e) `--project <fixture>` with a false `ensures` gives `lean: agree` from the program's own built oracle;
  - (f) `--bench` gives every REFUTED bench entry a `lean` side that is not the placeholder skip, and `oracleBuildMs` is present in the timings file and not added into any entry's `ms`.
- **`docs/cli.md`:** the oracle build per mode, `--keep-workspace`, and `oracleBuildMs`.

## Interface

```ts
// packages/cli/src/lean/** (the prepareWorkspace owner)
export interface WorkspaceSpec {
  readonly repository: string; readonly packageName: string; readonly root: string
  readonly proofs: { readonly lib: string; readonly dir: string } | null
  readonly oracle: { readonly exe: "tsl-oracle"; readonly root: string } | null   // new
}
// packages/cli/src/pipeline/oracle-build.ts
export function buildProgramOracle(tc: LeanToolchain, program: { readonly modules: readonly TsirModule[]; readonly sourceRoot: string }, dir: string):
  OracleCommand | { readonly unavailable: string }            // never throws for a failing build
```

## Instructions

1. Claim this task when T-RUN-03 and T-PIPE-05 are `done`.
2. **Baseline:**
   - `pnpm ts-lean analyze --bench --out /tmp/b0.json`, with its timings file;
   - `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out /tmp/p0.json`.
3. Add `WorkspaceSpec.oracle` and its test in the toolchain module.
4. Add `pipeline/oracle-build.ts` and `oracle-build.test.ts` (recorded adapter first, then the one real-Lean test).
5. Wire `analyze.ts` for `--project` and `--bench`, with separate build timing and `--keep-workspace`. Remove the placeholder skip in `replay-target.ts`.
6. Extend `analyze-lean-replay.test.ts` with (e) and (f).
7. **Verify:**
   - two `--bench` runs give byte-identical reports;
   - the TSL-E5 median in the timings is replay time only (compare with the baseline; record both);
   - the ADR-EL-015 audit over `--project` and `--bench` finds a `lean` field on every REFUTED/unconfirmed row, and no placeholder skip remains: `rg -n "T-RUN-04" packages/cli/src` → no match.
8. Update `docs/cli.md`, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:**
  - `packages/cli/test/oracle-build.test.ts`;
  - rows (e) and (f) in `packages/cli/test/analyze-lean-replay.test.ts`;
  - the `WorkspaceSpec.oracle` case in the toolchain module's test.
- **Deleted as waste:** the T-RUN-03 test row that asserted the placeholder skip for `--project`/`--bench`.
- **Kept unchanged (regression guards):**
  - rows (a)–(d) of `analyze-lean-replay.test.ts`;
  - `analyze-bigint.test.ts`, which keeps `lean: skipped` naming `u`/`bigint`: a bigint argument has no tsl-value form in any mode;
  - analyze report determinism.

## Acceptance criteria

- [x] `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/analyze-bigint.test.ts` → green
- [x] `rg -n 'T-RUN-04' packages/cli/src` → no match (placeholder skip removed)
- [x] `pnpm ts-lean analyze --bench --out /tmp/b1.json` twice → byte-identical reports; `jq '.bench.oracleBuildMs' /tmp/b1.timings.json` is a number, and every `bench.entries[].ms` excludes it (the handoff shows the median before and after)
- [x] `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out /tmp/p1.json` → every REFUTED/unconfirmed row has `lean.k` in `{agree, diverge, outside, harness, skipped}`, and a `skipped` carries a reason other than the placeholder
- [x] A failing oracle build (a fixture with a Lean error forced through the recorded adapter) → rows say `lean: skipped: "oracle unavailable: …"`, and `analyze` still exits 0 with a report
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls

- **Build cost.** A cold build of a program's oracle compiles `TsLean` plus the program. Build lazily, at most once per run, and only when a counterexample reaches replay. Reuse the workspace's `.lake` across runs only through `--keep-workspace`, never implicitly: T-P2-58 was a stale-workspace bug.
- **The generated lakefile has one owner.** Never append the stanza from outside `prepareWorkspace`. Its T-P2-43 guards refuse foreign workspaces.
- **Bench scratch paths are random.** `redactBenchLabel` keeps the report deterministic, so apply the same redaction to any oracle error text that names the scratch directory.
- **TSL-E5.** The median must stay the replay time. `oracleBuildMs` is reported beside it, never added in.

## Out of scope

- Caching oracle builds across runs, keyed by content hash. D-07 rejected a cached step graph; the `--keep-workspace` escape hatch is the only reuse.
- Claim judgement of findings: T-CLAIM-03 and T-CLAIM-05.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-06T03:45Z · impl-T-RUN-04 · in-progress → review
- Did: `lean/workspace.ts`: `WorkspaceSpec.oracle: {exe, root} | null` writes a `[[lean_exe]]` stanza (name `tsl-oracle`, root `<Root>.Oracle`) after the libraries; header, requirement and guards unchanged (`pipeline/target.ts` passes `oracle: null`). `pipeline/oracle-build.ts` (new): `buildProgramOracle(tc, {modules, repository}, dir)` = `translate()` (root `PROJECT_LEAN_ROOT`, refusals and throws become `unavailable`), `prepareWorkspace` (foreign workspace refused, nothing written), `writeLeanTree`, `buildOracle(tc, dir)`; returns `OracleCommand | {unavailable: "oracle unavailable: <first two lines>"}`; `processProgramOracle` = the same through the real toolchain, a missing or mismatched toolchain is the reason, never a throw. `replay-target.ts`: `ReplayTargetOptions.scope(request)` and `oracle(scope)`: one probe and one oracle thunk call per scope (`program`, `bench`); a translator-refused function is passed to the probe as `skipLean "no oracle entry: <reason>"` so an unencodable argument is named first (analyze-bigint, unchanged). `analyze.ts`: the placeholder (`PROJECT_BENCH_ORACLE`) is gone; the `functions` lookup is the translated program's oracle table in every mode (the bench: the table of the merged bench module); `--project` builds `processProgramOracle` over all modules in an `mkdtemp` workspace, lazily; `--bench` translates the four seeded functions as ONE module (`bench.ts`, ids unchanged) and builds one oracle in its own `tslean-bench-*` workspace; per-function and per-entry `ms` subtract the build that ran inside them; timings `oracleBuildMs` (corpus, project) and `bench.oracleBuildMs`; workspaces removed in `finally` unless `--keep-workspace` (stdout `analyze: oracle workspace kept: <dir>`); `--root <dir>` (default `.`) is where the corpus oracle is built and what the generated workspaces require; the reason text names `<workspace>` for the random directory. Spec: EL-COMP-010 1.7 section 7 and `spec/README.md` 1.210 (CCR-EL-213: the placeholder skip retired); `docs/cli.md`. Tests: `oracle-build.test.ts` (new, 8: recorded adapter x5 incl. translator refusal and foreign workspace, `processProgramOracle`, real oracle answering `{"fn","args"}` across two modules), `analyze-lean-replay.test.ts` (+8: failing build via a fake `lake` = rows `oracle unavailable` for project and bench with exit 0 and a deterministic report; `oracleBuildMs` apart and out of every `ms`; off/lazy build nothing; `--keep-workspace`; corpus build runs in `--root`; real (e) project `lean: agree`, real (f) bench all `agree`, byte-identical), `pipeline.test.ts` (+2 oracle stanza and guards), `replay-target.test.ts` (+1 scope, +1 assertion argument-before-refusal), `analyze.test.ts` (placeholder row replaced by the harness finding a fake `--oracle` gives bench functions).
- Acceptance:
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/analyze-bigint.test.ts` exit 0 (also with replay-target, analyze, pipeline: 71 + 32 passed); full vitest inside `pnpm check`: 8221 tests, 0 unexpected failures, 3 KNOWN-FAILURE (the evaluate-decision differential)
  - `rg -n 'T-RUN-04' packages/cli/src` exit 1 (no match)
  - `pnpm ts-lean analyze --bench --out .tmp/acc/b1.json` twice: exit 0 and 0, `cmp` identical; `jq .bench.oracleBuildMs` = 3536 (a number, cold-built warm); entry `ms` before (placeholder, TS side only) median 85.6 ms [244.8, 85.6, 81.1, 70.0]; after (TS + Lean replay, build excluded) median 180.4 ms [282.8, 180.4, 90.0, 77.4], build 3536 ms reported beside it; all four entries `lean: agree`
  - `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out .tmp/acc/p1.json` exit 0: both REFUTED rows `lean: {k: agree}`, `oracleBuildMs` 3538 (the first cold build in the worktree took 187 s: its `.lake` clone rebuilt TsLean)
  - failing build: `analyze-lean-replay.test.ts` "a failing oracle build ..." (fake `lake` whose build fails; and the recorded-adapter case in `oracle-build.test.ts`) exit 0: project and bench rows `skipped: "oracle unavailable: lake build tsl-oracle failed (exit 1): - error: <workspace>/TsLeanProject/Oracle.lean: boom"`, report written, verdicts equal the `--lean-replay off` run
  - `pnpm check` exit 0 "run-check: all steps passed" on tree `afd85bae2f43ec6bf0a5627aad48bcaded19fac0` (HEAD 653a01fe), load < 50 at start, no other run-check running; every `scripts/gen-*.mjs --check` exit 0 (corpus-lean, lean-grids, lean-tokens, loop-examples, tsir-goldens); `typecheck:packages`, `check-front-hygiene`, `check-lean-seam` exit 0; spec registries/links/ccr exit 0; `node scripts/check-plan.mjs` exit 0 (trackers stale by design on the branch)
  - `node .tasks/tracker.mjs` exit 1 only for the stale `.tasks/TRACKER.md` (a branch never edits a tracker): left unticked; the reviewer's merge regenerates it
- Tree: afd85bae2f43ec6bf0a5627aad48bcaded19fac0 (code; HEAD 653a01fe), base d79fa58e (claim 7b4c9f7e, CCR reservation d79fa58e)
- Baseline-only: yes (no failing test beyond the 3 KNOWN-FAILURE)
- Probes (mutations, each must fail a named test): stanza omitted, build failure ignored, tree not written, translator refusal ignored, prepare problem ignored, one error line instead of two, function `ms` includes the build, entry `ms` includes the build, one scope for program and bench, no workspace redaction, `--keep-workspace` ignored, workspace never removed, `--lean-replay off` still builds, `--root` ignored, bench build not timed, both builds timed into `oracleBuildMs`, bench module with one function, project oracle built from an empty program, probe shared across scopes, refusal before argument: 20 of 20 KILLED. No survivor.
- Regenerated artifacts: unchanged (no translator, TSIR or schema change; every gen `--check` exit 0; the DRT reports were not regenerated and cannot move: no drt or translate source changed)
- Flakes: none. The first full check on this branch failed one test, `analyze-bigint.test.ts` (a real defect of mine, not a flake: the translator's refusal of `f(x, u: bigint)` replaced the `argument u` reason); fixed in `replay-target.ts` and the second full check was green.
- Evidence: this entry; ../qadi: the full check's census step reads/writes `../qadi/node_modules/.cache/tsl-census*` as before (known, T-TRK-16); I ran no census by hand and none was required (no translator change).
- Deviations: (1) `buildProgramOracle`'s program is `{modules, repository}`, not `{modules, sourceRoot}`: `prepareWorkspace` needs the repository (package name, `lean-toolchain`, `[[require]]`), and a source root has no use there. (2) `touches` amended (section 6.3), all but the first with no open task unordered by `depends_on`: `pipeline/target.ts` and `test/pipeline.test.ts` (the required `oracle` field and the prepareWorkspace oracle case), `test/analyze.test.ts` (the placeholder row), `test/replay-target.test.ts`, `vitest.config.ts` (`oracle-build.test.ts` in SPAWNING_TESTS), `spec/components/010-smt-analyzer.md` and `spec/README.md` (CCR-EL-213: the spec named the placeholder skip). (3) CCR-EL-213 was reserved by a plan commit on main (d79fa58e) after the claim, because 212 was taken by T-CLAIM-04 and the claim commit had `ccr: null`. (4) New flags `--root` and `--keep-workspace` (the task named only the latter): corpus mode called `corpusOracle(<the project directory = fixtures/>)`, which has no lakefile (`lake build tsl-oracle` there: "no configuration file"), so no corpus row could ever have reached `tsl-oracle` (latent T-RUN-03 defect, unexercised because the corpus has no REFUTED row); it now builds in `--root`. (5) With `--oracle` the bench is asked of that oracle too ("overrides every mode"): a fake that does not know the seeded functions gives bench entries a harness finding. (6) A translator-refused function with an unencodable argument reports `argument <name> ...` before `no oracle entry: ...` (the probe, for DRT, orders the refusal first; the adapter swaps it for analyze so analyze-bigint stays unchanged).
- Open: none filed. Risks: `--project` builds the whole program, so a Lean error in any generated module makes the oracle `unavailable` for every row (as specified); a cold build is 3 minutes on a loaded machine (there is deliberately no cache, D-07). The corpus `analyze` reports 96 unknown functions at baseline and after (unrelated to this task, same on the baseline run).
- Next: T-CLAIM-03 reads `lean` rows that can now be `agree`/`diverge` for projects and the bench; a reviewer merging after T-CLAIM-04 must re-bump `spec/README.md` (1.210 is mine) and keep both Change History entries.

### 2026-10-06T05:00Z · reviewer (independent) · review → done (approved, merged)
- Verdict: APPROVED. Reviewed 6249de3a (code 653a01fe), rebased onto main 44c9414a (T-CLAIM-04, T-CHK-11, T-TRK-23 merged first). Rebase conflict only in `spec/README.md`: kept both Change History entries and renumbered this task's to revision 1.211 (T-CLAIM-04's CCR-EL-212 holds 1.210); CCR-EL-213 unchanged. (The implementer's handoff above says 1.210: it is 1.211 on main.)
- Reviewer commit: docs/cli.md and spec EL-COMP-010 1.7 now say the TSL-E5 median covers the Lean side as well as the TypeScript side of each replay (bench median about 86 ms TS only before, about 180-220 ms after); neither said so.
- Verified independently: `WorkspaceSpec.oracle` stanza (header, guards unchanged, `target.ts` passes `oracle: null`); `buildProgramOracle` never throws for a failing build; `--bench` twice exit 0/0, `cmp` identical, `bench.oracleBuildMs` 3736-3738, entry medians 198.1 and 220.8 ms (load-dependent), all four `lean: agree`; `--project` fixture both REFUTED rows `lean: agree`, workspace removed; harness attacks (`--oracle` that exits at once / hangs / garbles / answers `fail` / answers twice) on both `--project` and `--bench`: exit 0, Lean side `outside`/`outside`/`harness`/`outside`/`harness`, never `agree`; `--oracle` overrides the bench too. Deviation 4 confirmed with a real probe: `lake build tsl-oracle` in `fixtures/` ("no configuration file with a supported extension"), so corpus mode could never reach `tsl-oracle` on main; `--root` is a legitimate fix. Corpus `analyze`: 96 unknown / 0 REFUTED is expected (94 "no query planned: no ensures and the result is not a number", 2 unsupported forms), no replay can happen. Deviation 6: argument-before-refusal in analyze versus refusal-first in the DRT probe differs but both are skips with a reason, never agreement; EL-COMP-009 states the DRT order, 010 states neither (gap, below).
- Commands (unpiped exit codes): `rg -n T-RUN-04 packages/cli/src` 1; gen-corpus-lean/tsir-goldens/loop-examples/lean-grids/lean-tokens `--check` 0 x5 (before and after rebase); typecheck:packages 0; check-front-hygiene 0; check-lean-seam 0; spec check-subset-rules/registries/links/doc-examples/ccr 0; check-plan 0; vitest cli 578 passed (exit 0); smt+drt 486 passed, 1 failed (drt tsrunner "a leaky call that then exits the process", load 38) passed alone (130/130, load 22 to 38); front+translate+tsir 6657 passed (exit 0); `pnpm check` exit 0 on the pre-rebase-over-T-CHK-11 tree (load 38.7 at start) and again exit 0 on the final tree e20aa57d (load 46.8 at start, 3 KNOWN-FAILURE lines, 8247 passed); DRT `--profile pr` twice exit 0 and 0, reports `cmp` identical; DRT `--profile nightly` exit 0 (1000070 cases), run last.
- Mutations (independent, 9 real): stanza name changed, prepare problem ignored, a failed build returned as a command, `processProgramOracle` rethrows, translator refusals ignored, workspace redaction of the given spelling only (macOS `/private/var`), one scope for program and bench, workspace never removed, plus an equivalent no-op: 9 of 9 KILLED, the no-op survived as expected. With the implementer's 20: no survivor.
- ../qadi: nothing run by hand; the full check's census step writes `../qadi/node_modules/.cache/tsl-census*` as before (T-TRK-16). Census cmp against a clean main worktree not run (no translator, tsir or front change in this diff).
- Gaps (not filed): (1) the oracle `lake build` has no timeout (`processToolchain(resolveLake())` is created without `timeoutMs`), so a hung build hangs `analyze` (same for corpus `corpusOracle`); (2) a SIGINT/abort of `analyze` leaves its `tslean-analyze-*`/`tslean-bench-*` temp workspace (cleanup is `finally` only); (3) spec 010 §7 does not state that analyze names an unencodable argument before a translator refusal; (4) `analyze` without `--root` and outside the repository root fails the corpus oracle build (same as `drt`/`verify`).

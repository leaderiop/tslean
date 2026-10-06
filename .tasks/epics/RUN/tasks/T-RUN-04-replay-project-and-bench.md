---
id: T-RUN-04
title: "Lean replay for --project and --bench through the pipeline's oracle build"
phase: RUN
lane: drt
status: in-progress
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

- [ ] `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/analyze-bigint.test.ts` → green
- [ ] `rg -n 'T-RUN-04' packages/cli/src` → no match (placeholder skip removed)
- [ ] `pnpm ts-lean analyze --bench --out /tmp/b1.json` twice → byte-identical reports; `jq '.bench.oracleBuildMs' /tmp/b1.timings.json` is a number, and every `bench.entries[].ms` excludes it (the handoff shows the median before and after)
- [ ] `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-lean-replay/tsconfig.json --out /tmp/p1.json` → every REFUTED/unconfirmed row has `lean.k` in `{agree, diverge, outside, harness, skipped}`, and a `skipped` carries a reason other than the placeholder
- [ ] A failing oracle build (a fixture with a Lean error forced through the recorded adapter) → rows say `lean: skipped: "oracle unavailable: …"`, and `analyze` still exits 0 with a report
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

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

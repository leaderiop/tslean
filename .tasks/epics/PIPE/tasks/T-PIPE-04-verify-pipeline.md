---
id: T-PIPE-04
title: "One verify pipeline: type-valid extraction is the only extraction, and the corpus and project targets share every step"
phase: PIPE
lane: evidence
status: done
owner: impl-T-PIPE-04
claimed_at: 2026-10-04T19:29Z
size: L
priority: critical-path
depends_on: [T-PIPE-03, T-OUT-02, T-VAL-04, T-P2-55]
human_gate: null
touches:
  - "packages/cli/src/pipeline/**"
  - "packages/cli/src/lean/**"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/lean-scenarios.mjs"
  - "vitest.config.ts"
kpis: []
adrs: [ADR-EL-006, ADR-EL-013]
evidence: []
ccr: null
decision: [D-07, D-10, D-12]
findings: [C07.1, C07.5, C07.6, C07.8]
fulfils: [T-P2-58]
relates: [T-BUG-02]
---

# T-PIPE-04 — One verify pipeline: type-valid extraction is the only extraction, and the corpus and project targets share every step

## Goal
`packages/cli/src/pipeline/` is the one pipeline every command calls:
- **`layout.ts`:** `ProjectLayout`, `CORPUS` and `projectLayout`.
- **`extract.ts`:** `extractTypeValid`, the only caller of `extractProgram` in the CLI, enforced by a structural test.
- **`steps.ts`:** `StepOutcome` and `runSteps`, which owns the skip rule.
- **`target.ts`:** the `VerifyTarget` seam, with two production adapters, `corpusTarget` and `projectTarget`.
- **`verify.ts`:** `runVerifyPipeline(target, { toolchain })`, which returns `VerifyEvidence` and decides no claim level.

`prepareWorkspace` (in the toolchain module) owns the generated workspace, including T-P2-58's stale `lake-manifest.json` rule.

`commands/verify.ts` shrinks to argument parsing, the report assembler and validator, and text output. The corpus digest stays byte-identical. The end-to-end CLI tests that the recorded scenarios now cover are deleted.

## Why
- **C07.1.** Each command wires its own steps. `analyze` skipped type-valid extraction (B2, fixed point-wise by T-BUG-02), and nothing structural prevents the next command from doing the same.
- **C07.5.** Corpus conventions are restated in four places: `verify.ts:45-54`, `analyze.ts:529,547`, `drt.ts:61,205,221` and `corpus.ts:323`. The scripts `gen-tsir-goldens.mjs:21,28` and `gen-corpus-lean.mjs:35,55` repeat them again.
- **C07.6.** `verifyCorpus` and `verifyProject` (`verify.ts:1041-1228`) duplicate steps 1–2 and the refusal mapping.
- **C07.8 / T-P2-58.** A reused workspace keeps the `lake-manifest.json` Lake wrote on an earlier run, which pins another checkout. The build then fails, or silently builds against another `TsLean`.

## Findings addressed
- **C07.1:** fully. One pipeline, and a structural test forbids any other `extractProgram` import in `packages/cli/src` and in `scripts/gen-tsir-goldens.mjs`.
- **C07.5:** fully. `CORPUS` is stated once and consumed by `verify`, `analyze`, `drt`, `corpus.ts`, `gen-tsir-goldens.mjs` and `gen-corpus-lean.mjs`.
- **C07.6:** fully. `corpusTarget`/`projectTarget` plus `runSteps`.
- **C07.8:** fully (`fulfils: [T-P2-58]`).

## Decision
- **D-07 Decision 3** (the pipeline), **4** (evidence, not claims) and **5** (absorbs T-P2-58). **D-07 Interface sketch**, the `@ts-lean/cli pipeline` block.
- **D-07 Migration path 5:** refactor behind the unchanged CLI; digest and `--project` report stay byte-identical; only then delete the superseded end-to-end tests.
- **D-10 §8:**
  - PIPE-04 lands after OUT-02, so the pipeline builds on `translate()`, not on the exports OUT-02 deletes.
  - `verify.ts` order: PIPE-01 → PIPE-02 → NAME-01 → OUT-02 → PIPE-04 → CLAIM-02.
  - `analyze.ts`: … VAL-04 → PIPE-04 → RUN-02 ….
  - `drt.ts`: … OUT-02 → PIPE-04 → PIPE-05 ….
- **D-10 §10:** T-P2-58 is fulfilled by T-PIPE-04.

## Read first
- `.tasks/decisions/D-07-cli-pipeline-and-toolchain.md`: Decision 3–5, Interface sketch, Migration step 5, Verification, Open risks (coordination).
- `packages/cli/src/commands/verify.ts` as T-PIPE-02, T-NAME-01 and T-OUT-02 leave it. On `main` @ 87316129 the relevant spans are:
  - `CORPUS` `:45-54`, `ProjectLayout` `:61-69`;
  - `checkLean` `:856-935`;
  - `finish` `:945-962`, `runVerify` `:971-998`;
  - `repositoryPackage` `:1001`, `WORKSPACE_LAKEFILE_HEADER`/`workspaceProblem` `:1015-1037`;
  - `verifyProject` `:1041-1153`, whose lakefile writer is at `:1122-1137`;
  - `verifyCorpus` `:1157-1228`.
- `packages/cli/src/corpus.ts`: `extractTypeValid` `:78` (to move), `tsirGoldenFiles` `:118`, `readTsirGoldens` `:237`, `compareTree` `:376`, `staleTsirFiles` `:417`, `writeLeanTree` `:503`, and whatever T-OUT-02 left (`translate()`-based corpus files).
- `packages/cli/src/commands/extract.ts:66-110`, `analyze.ts` after T-BUG-02 (`extractTypeValid` + dirname root), `drt.ts:61,136,205,221`.
- `scripts/gen-tsir-goldens.mjs:16-28`, which calls `extractProgram` directly today, and `scripts/gen-corpus-lean.mjs:35-55`.
- T-PIPE-03's scenario format and `drivers.ts`; `packages/cli/test/verify.test.ts:100-410`.
- `.plan/phases/P2-translator/tasks/T-P2-58-verify-workspace-stale-lake-manifest.md` (the reproduction and acceptance, below).
- Spec EL-COMP-013 §1.2, §1.3 (step semantics, the workspace ownership rule), ADR-EL-006, ADR-EL-013.

## Deliverables
- **`packages/cli/src/pipeline/layout.ts`:**
  - `ProjectLayout`, moved from `verify.ts:61`;
  - `CORPUS`, moved from `verify.ts:45` and extended with `scopePrefix: "apps/"`, `leanDir: "lean"`, `leanRoot: "TsLeanCorpus"` and `layout: ProjectLayout`;
  - `projectLayout(tsconfigPath, leanRoot?)`, the only tsconfig → project-root derivation (`dirname`, tsconfig relative to it).
- **`packages/cli/src/pipeline/extract.ts`:** `extractTypeValid`, moved from `corpus.ts:78`. It re-exports nothing else.
- **`packages/cli/src/pipeline/steps.ts`:** `StepName`, `StepOutcome<T>`, `step`/`skipped` constructors (moved from `verify.ts:770-774`), and `runSteps`.
- **`packages/cli/src/pipeline/target.ts`:** `VerifyTarget`, `corpusTarget`, `projectTarget`.
- **`packages/cli/src/pipeline/verify.ts`:** `runVerifyPipeline` and `VerifyEvidence`. It absorbs `checkLean`: build, then introspection, then audit, then theorems, with today's messages.
- **`packages/cli/src/lean/workspace.ts`:**
  - `prepareWorkspace(dir, spec)` and `WorkspaceProblem`;
  - `WORKSPACE_LAKEFILE_HEADER`, moved;
  - the T-P2-43 guards, moved from `workspaceProblem`;
  - the lakefile writer, moved from `verify.ts:1122-1137`;
  - the manifest rule (Interface).
- **`packages/cli/src/commands/verify.ts`:**
  - Keeps `parseVerifyArgs`/`VERIFY_HELP`, the report types, `assembleReport`/`validateReport`/`reportDigest`, `textSummary`, `writeReport`, `finish` and `runVerify` (now: args → target → `runVerifyPipeline` → report).
  - Deleted: `CORPUS`, `CORPUS_LAYOUT`, `checkLean`, `verifyCorpus`, `verifyProject`, `repositoryPackage` (replaced by `readLakefile` checks inside `projectTarget`), `workspaceProblem` and the lakefile writer.
- **`packages/cli/src/commands/extract.ts`:** uses `projectLayout` and `pipeline/extract.ts`.
- **`packages/cli/src/commands/analyze.ts`:** uses `projectLayout`, `pipeline/extract.ts` and `CORPUS` (sourceRoot, scopePrefix).
- **`packages/cli/src/commands/drt.ts`:** uses `CORPUS` for the `--tsir` default, the source root and the scope prefix.
- **`packages/cli/src/corpus.ts`:** no longer imports `extractProgram`; its `"apps/"` default comes from `CORPUS.scopePrefix`.
- **Scripts:** `scripts/gen-tsir-goldens.mjs` uses `extractTypeValid` and `CORPUS` (type-valid, like `verify`'s step 1). `scripts/gen-corpus-lean.mjs` uses `CORPUS`.
- **`packages/cli/test/fixtures/lean/drivers.ts`:** gains the driver `verify-pipeline`. It runs `runVerifyPipeline(projectTarget(…))` on a materialized scenario whose `files` are the driver's inputs (a small TypeScript project plus an optional proof library), then `assembleReport` on the evidence. Scenarios are re-recorded with `--write` where the pipeline's call sequence differs from `lean-steps`.
- **`packages/cli/test/pipeline.test.ts`:** see Tests.
- **`packages/cli/test/verify.test.ts`:** the four end-to-end cases at `:141-294` are deleted; the T-P2-58 reproduction is added.

## Interface
```ts
// packages/cli/src/pipeline/layout.ts
export interface ProjectLayout { readonly tsconfig: string; readonly sourceRoot: string; readonly scope: string; readonly leanRoot: string; readonly provenance: string | null }
export const CORPUS: {
  readonly sourceRoot: "fixtures"; readonly tsconfig: "fixtures/tsconfig.json"; readonly scopePrefix: "apps/"
  readonly source: "fixtures/tsconfig.json"; readonly scope: "fixtures/apps"; readonly goldens: "fixtures/golden/tsir"
  readonly leanDir: "lean"; readonly leanRoot: "TsLeanCorpus"; readonly provenance: "fixtures/README.md"
  readonly layout: ProjectLayout
}
/** The only tsconfig → project derivation: dir = dirname(abs tsconfig), tsconfig relative to dir. */
export function projectLayout(tsconfigPath: string, leanRoot?: string): { readonly dir: string; readonly tsconfig: string; readonly layout: ProjectLayout }

// packages/cli/src/pipeline/extract.ts — the only CLI caller of extractProgram (ADR-EL-006, INV-EL-010)
export function extractTypeValid(tsconfig: string, projectDir: string): Promise<ExtractResult>   // throws ProjectRefused (TSL-E001/E002, located)

// packages/cli/src/pipeline/steps.ts
export type StepName = "extract" | "translate" | "build" | "audit" | "theorems"
export interface StepOutcome<T> {
  readonly step: StepName; readonly status: "pass" | "fail" | "skipped"
  readonly detail: string; readonly failures: readonly ReportFailure[]; readonly value: T | null
}

// packages/cli/src/pipeline/target.ts — the verify seam: two production adapters
export interface VerifyTarget {
  readonly layout: ProjectLayout
  readonly workspace: string                                              // the Lake root introspected
  /** Whether translation consumes extraction's output (project) or committed goldens (corpus). */
  readonly translateNeedsExtract: boolean
  extract(): Promise<StepOutcome<ExtractedTsir>>
  translate(tsir: ExtractedTsir | null): StepOutcome<TranslatedLean>
  prepare(): WorkspaceProblem | null                                       // project: prepareWorkspace; corpus: null
  readonly builds: readonly { readonly cwd: string; readonly targets: readonly string[] }[]
  readonly audits: readonly { readonly cwd: string; readonly lib: string }[]
  readonly proofs: string | null
  readonly pathsToRelativize: readonly string[]
}
export function corpusTarget(root: string, options: { readonly lakeRoot: string; readonly proofs: string }): VerifyTarget
export function projectTarget(root: string, tsconfig: string, options: {
  readonly workspace: string; readonly namespace: string; readonly proofs: { readonly lib: string; readonly dir: string } | null
}): VerifyTarget | WorkspaceProblem                                      // usage problems (today's verifyProject usage() checks) are WorkspaceProblem

// packages/cli/src/pipeline/verify.ts
export interface VerifyEvidence {
  readonly steps: readonly StepOutcome<unknown>[]                         // exactly the five, in order, details relativized
  readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[]; readonly maps: readonly ModuleSourceMap[]
  readonly audits: readonly LeanAudit[]
  readonly introspection: Introspection | IntrospectionFailure | null     // null: the build did not pass
  readonly refused: boolean                                               // exit-2 refusal before anything was checked
}
/** Steps 1–5 with the skip rules, once. No claim level is decided here (D-08 / T-CLAIM-02). */
export function runVerifyPipeline(target: VerifyTarget, deps: { readonly toolchain: LeanToolchain }): Promise<VerifyEvidence>

// packages/cli/src/lean/workspace.ts
export const WORKSPACE_LAKEFILE_HEADER: string
export interface WorkspaceSpec { readonly repository: string; readonly packageName: string; readonly root: string; readonly proofs: { readonly lib: string; readonly dir: string } | null }
export interface WorkspaceProblem { readonly problem: string }            // a usage error (exit 2), nothing written
/** T-P2-43 guards (a lakefile.lean, a foreign lakefile.toml or lean-toolchain → problem). Otherwise writes lakefile.toml and
 *  lean-toolchain, and removes a lake-manifest.json whose `packages[]` pins the repository `require` at a directory other
 *  than `spec.repository` (resolved against `dir`) or that does not parse (T-P2-58): Lake regenerates it. Returns null. */
export function prepareWorkspace(dir: string, spec: WorkspaceSpec): WorkspaceProblem | null
```

**The skip rule** (spec 013 §1.2), written once in `runSteps`. The detail strings stay byte-identical to today's:
- **Translate:**
  - project target: skipped when extraction was refused (`skipped: the project was refused, so it has no TSIR`);
  - corpus target: runs regardless of extraction, because it reads the committed goldens.
- **Build, audit, theorems:**
  - skipped when translation produced no decodable TSIR or did not complete, with today's three distinct messages (`verify.ts:1118-1120`, `:1204-1207`);
  - audit and theorems are skipped when the build did not pass (`:888`, `:916`).

## Instructions
1. **Confirm the dependencies and claim.** T-OUT-02, T-VAL-04 and T-P2-55 must be `done`. Claim this task **and T-P2-58** in one commit, with the same owner (`fulfils`, D-01 §3). No CCR (no normative doc changes).
2. **Capture before refactoring:**
   - `pnpm ts-lean verify --gate --report /tmp/before.json --digest /tmp/before-digest.json`;
   - a `--project` report for the well-typed test project of `verify.test.ts:297` (a scratch copy, fixed `--workspace` and `--report`): `/tmp/before-project.json`.
3. **Create `pipeline/layout.ts` and `pipeline/extract.ts`.** Point `extract.ts`, `analyze.ts`, `drt.ts`, `corpus.ts`, `gen-tsir-goldens.mjs` and `gen-corpus-lean.mjs` at them. Build green; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` exit 0.
4. **Create `lean/workspace.ts` with `prepareWorkspace`.** Move the guards and the lakefile writer, then add the manifest rule. Test-first in `pipeline.test.ts`:
   - generated header present, manifest pinning `/elsewhere/effect-lean` → removed;
   - manifest pinning the repository → kept;
   - unparseable manifest → removed;
   - foreign lakefile → problem, nothing written;
   - `lakefile.lean` present → problem.
5. **Create `pipeline/steps.ts`, `target.ts` and `verify.ts`:**
   - `corpusTarget` absorbs `verifyCorpus`'s steps 1–2 bodies (`:1160-1199`) with byte-identical details and messages.
   - `projectTarget` absorbs `verifyProject`'s `:1047-1113` checks and steps 1–2.
   - `runVerifyPipeline` absorbs `checkLean` and the step ordering.
   - Switch `commands/verify.ts#runVerify` to build the target and call `runVerifyPipeline`, then `finish` as today.
6. **Diff against the step-2 captures:**
   - `pnpm ts-lean verify --gate --report /tmp/after.json --digest /tmp/after-digest.json && diff /tmp/before-digest.json /tmp/after-digest.json` → identical;
   - `cmp /tmp/before.json /tmp/after.json` → identical;
   - the `--project` report → identical.
7. **Add the `verify-pipeline` driver** and scenario seeds for the project cases, replacing the four end-to-end cases:
   - `project-broken-proof`;
   - `project-sorry`;
   - `project-skip-kernel`;
   - `project-external-hypothesis`, built from the corpus-scratch pattern of `verify.test.ts:229` adapted to a small project with an opaque external;
   - `project-introspection-failure`.

   Record with `node scripts/lean-scenarios.mjs --write <names>`, then run `--check`.
8. **Write `pipeline.test.ts`** (see Tests). Only then delete `verify.test.ts:141-294`.
9. **Add the real T-P2-58 reproduction to `verify.test.ts`:**
   - run `verify --project` once with `--workspace W`;
   - rewrite `W/lake-manifest.json` so its repository package `dir` is `/nonexistent/effect-lean`, which is today's failure mode;
   - run `verify --project` again → exit 0, and the build step passes.
10. **Run the gates.** `pnpm check`, then `node .tasks/tracker.mjs`. In the merge commit, set T-P2-58 to `done` with a handoff entry pointing here (D-01 §3).

## Tests replaced (deleted / moved)
- **New at the interface** (`packages/cli/test/pipeline.test.ts`; no Lean — recorded scenarios and the real TS checker):
  - **Skip semantics:** a refused project gives extract `fail` and the four other steps `skipped`, with the exact details and `refused: true`; a corpus-target goldens decode failure skips build, audit and theorems.
  - **Scenarios, each through `runVerifyPipeline` + `assembleReport`:**
    - `project-broken-proof`: build fail, a failure located at the TypeScript line of the declaration the proof is about;
    - `project-sorry`: audit fail with the proof file's line; theorems fail; the theorem UNPROVEN;
    - `project-skip-kernel`: audit replay finding; no theorem PROVEN;
    - `project-external-hypothesis`: the hypothesis is registered as `h:…`, external, and in the theorem's assumptions;
    - `project-introspection-failure`: theorems step fail with `introspection failed: …<introspection>…`.
  - **Missing toolchain:** `runVerify` with a toolchain factory that throws `LeanToolchainMissing` → exit 2, no report.
  - **Layout:** `projectLayout` for `tsconfig.json`, `tsconfig.src.json` and nested paths.
  - **`prepareWorkspace`:** the table in Instructions step 4.
  - **Structural test:** under `packages/cli/src`, only `pipeline/extract.ts` imports `extractProgram`, and `scripts/gen-tsir-goldens.mjs` imports `extractTypeValid`. The test reads the files; it is not a grep in CI config.
- **Deleted (waste once the scenarios exist):** `verify.test.ts:141-294`, `describe("ts-lean verify on a broken proof (T-P2-10)")`, with its four `it`s: broken proof, `sorry`, skipKernelTC, external hypothesis.
- **Kept real (regression guards):**
  - `verify.test.ts:67`, the corpus digest golden run;
  - `:297`, a `--project` run without proofs;
  - `:331`, the ill-typed exit-2 run;
  - `:346`, a `--project` run with a proof library;
  - `:378`, usage errors;
  - `:411-551`, the translate tests;
  - `:552-642`, the assembler and validator unit tests;
  - T-BUG-02's `packages/cli/test/analyze-type-valid.test.ts`, unchanged;
  - the soundness red gates in `axiom-audit.test.ts`;
  - the new T-P2-58 real reproduction.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/pipeline.test.ts` → all pass. `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → all pass (no Lean needed).
- [x] Byte-identical corpus report: `diff /tmp/before-digest.json /tmp/after-digest.json` and `cmp /tmp/before.json /tmp/after.json` → no difference. `packages/cli/test/golden/corpus.report.digest.json` is unchanged in `git diff`.
- [x] Byte-identical `--project` report for the `verify.test.ts:297` project (captured before and after).
- [x] `node scripts/lean-scenarios.mjs --check` → exit 0 (including the new project scenarios).
- [x] **T-P2-58 acceptance, verbatim:** "the reproduction above (a workspace whose manifest pins another path) builds against this repository, or is refused with a located usage error, never built against the pinned path". This is the new real test in `verify.test.ts`: exit 0 and a passing build.
- [x] **T-P2-58 acceptance, verbatim:** "`pnpm check` exits 0".
- [x] `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out /tmp/a.json; echo $?` → `2` (T-BUG-02's fixture, now through the pipeline).
- [x] Deletion check: `rg -n 'verifyCorpus|verifyProject|function checkLean|function workspaceProblem|function repositoryPackage|const CORPUS\b' packages/cli/src` → only `pipeline/layout.ts`'s `CORPUS`. `rg -n '"fixtures/golden/tsir"|"apps/"' packages/cli/src scripts/gen-tsir-goldens.mjs scripts/gen-corpus-lean.mjs` → only `pipeline/layout.ts`.
- [x] `rg -n "extractProgram" packages/cli/src` → only `pipeline/extract.ts`.
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check && node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0.

## Pitfalls
- **The module is a leaf with one door (D-12, gate rules L2–L4 since T-PIPE-01).** Everything added to `packages/cli/src/lean/` imports only `node:` built-ins and files inside it. Every importer outside it (cli commands, `pipeline/**`, scripts, tests of other packages) goes through `packages/cli/src/lean/index.ts`. `node scripts/check-lean-seam.mjs` fails otherwise.
- **Stale state caused the last two pipeline bugs.** T-P2-12's reviewer found a stale verify report read from a cache; T-P2-58 is a stale manifest. Add no cache. Lake's build cache stays the only one (D-07 rejected Option B).
- **ADR-EL-013.** Regeneration never overwrites hand-written files. `prepareWorkspace` touches only a workspace carrying the generated header; a foreign workspace is refused, never modified (D-07 Open risks). The `tsir/` and `<Root>/` ownership rules of `staleTsirFiles`/`writeLeanTree` stay as they are.
- **The report must not change.** Every detail string is part of the digest and of the BDD steps (`features/step-definitions/VerifySteps.ts` checks step statuses and skip semantics). Move text; do not reword it.
- **Do not record the corpus target.** Its introspection output changes with every corpus or proof change, and recording it would force re-records on unrelated tasks. The corpus stays covered by the real digest run.
- **"A fake theorem reported as PROVEN."** In T-P2-43's review, a proof library's `<Root>.M.f.fake` was reported as a PROVEN theorem about `f`. The `project-external-hypothesis` and `project-sorry` scenario tests must assert through `assembleReport`, so that attribution stays covered at the report level.

## Out of scope
- DRT's corpus functions and `buildOracle` → T-PIPE-05.
- Claim levels, `tsl-report/1` and the PROVEN rule → T-CLAIM-02.
- Packaging → T-PIPE-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T20:23Z · impl-T-PIPE-04 · claimed → review
- Did: `packages/cli/src/pipeline/{layout,extract,steps,locate,target,verify}.ts` (new): `CORPUS`/`ProjectLayout`/`projectLayout`, the one `extractTypeValid`, `StepOutcome`/`runSteps` (the skip rule, once), the `VerifyTarget` seam with `corpusTarget`/`projectTarget`, `runVerifyPipeline` (absorbs `checkLean`), and `locate.ts` (the source-map index, `locateLean`, `lakeFailures` and the path helpers, moved out of `commands/verify.ts` so the pipeline does not import a command). `packages/cli/src/lean/workspace.ts` (new, through `lean/index.ts`): `prepareWorkspace`, `checkWorkspace` (the T-P2-43 guards, no write), `WORKSPACE_LAKEFILE_HEADER`, the lakefile writer, and the T-P2-58 rule (a `lake-manifest.json` that pins the repository package at another directory, or does not parse, is removed). `commands/verify.ts` is args → target → `runVerifyPipeline` → `reportOf`/`finish` (1229 → 741 lines; `CORPUS`, `CORPUS_LAYOUT`, `checkLean`, `verifyCorpus`, `verifyProject`, `repositoryPackage`, `workspaceProblem` and the lakefile writer deleted); `runVerify(argv, deps?)` takes an optional toolchain factory. `extract`, `analyze`, `drt`, `translate`, `corpus.ts`, `gen-tsir-goldens.mjs` (now type-valid, via `extractTypeValid`; a refused corpus prints its diagnostics and exits 1) and `gen-corpus-lean.mjs` read `CORPUS`/`projectLayout`. Scenarios: the `verify-pipeline` driver and five recorded scenarios (`project-broken-proof`, `project-sorry`, `project-skip-kernel`, `project-external-hypothesis`, `project-introspection-failure`); the scenario format records a workspace inside the scenario directory (`workspace`), and the scenario script and tests await async drivers. Tests: `pipeline.test.ts` (46 tests), the four end-to-end cases of `verify.test.ts` deleted (with the `scratchProofs` helper), the real T-P2-58 reproduction added.
- Acceptance:
  - `pnpm vitest run packages/cli/test/pipeline.test.ts` then `TSL_LAKE=/nonexistent pnpm vitest run packages/cli/test/pipeline.test.ts` → exit 0, 46 passed (both)
  - corpus before/after on the same tree base: `pnpm ts-lean verify --gate --report … --digest …` → exit 0 both; `diff before-digest.json after-digest.json` → no difference; `cmp before.json after.json` → identical; the digest also equals `packages/cli/test/golden/corpus.report.digest.json`; `git diff packages/cli/test/golden` empty; the stdout of both runs is identical apart from the output file names
  - `--project` before/after (2 modules, no proofs; the same with a proof library; an ill-typed project): `cmp` of the three reports → identical; stdout identical; exit 0, 0, 2
  - `node scripts/lean-scenarios.mjs --check` → exit 0, 12 scenarios equal (the 5 new ones recorded with `--write`, then checked; check step 81 in `pnpm check` equal again)
  - T-P2-58 verbatim: the real test in `verify.test.ts` ("a workspace whose lake-manifest.json pins another checkout…") → exit 0 on the second run, `verify: build: pass`, no `/nonexistent` in the output, the rewritten manifest pins this repository, and the second report is byte-identical to the first; with the manifest rule disabled (mutation) the same test fails with `error: effect-lean: package directory not found: /nonexistent/effect-lean`
  - `pnpm check` → exit 0 ("run-check: all steps passed"), exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential); baseline-only: yes. Run on the rebased tree at `68e55466`; the one later code commit (`5171cef5`) adds two tests to `pipeline.test.ts` only, run on their own (46 passed, also with `TSL_LAKE=/nonexistent`), after which typecheck, hygiene, seam and `check-plan` were re-run (exit 0)
  - `pnpm ts-lean analyze --project packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json --out …; echo $?` → 2
  - `rg -n 'verifyCorpus|verifyProject|function checkLean|function workspaceProblem|function repositoryPackage|const CORPUS\b' packages/cli/src` → only `pipeline/layout.ts:29` (`CORPUS`); `rg -n '"fixtures/golden/tsir"|"apps/"' packages/cli/src scripts/gen-tsir-goldens.mjs scripts/gen-corpus-lean.mjs` → only `pipeline/layout.ts`; `rg -n extractProgram packages/cli/src` → only `pipeline/extract.ts`; each is also asserted by the structural tests in `pipeline.test.ts`, which read the files
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check && node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (48 goldens, 129 corpus files byte-identical)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-lean-seam.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (280 tasks valid)
  - `node .tasks/tracker.mjs` → exit 1 on this branch ONLY because `.tasks/TRACKER.md` is stale after the status change (the branch must not edit it); after `node .tasks/tracker.mjs --write` (not committed) it exits 0 with the single expected warning (active overlap T-PIPE-04 / T-P2-58 on verify.ts and verify.test.ts: the paired claim). The merge regenerates both TRACKERs
- Tree: code tree `2a991ab29bca711a96a94698aab7995847f53d15` (HEAD `5171cef5` before this handoff commit); base main `6a35846e`
- Baseline-only: yes
- Probes: nine mutations of the new code against `pipeline.test.ts` (4 s each): translate not skipped on refusal (killed), audit after a failed build (equivalent, a failed build has no value; a test now pins the status check, killed), the project skip message (killed), `refused` ignoring the decoded-goldens case (survived, then a test added: killed), introspection dropped from the build value (killed), corpus flag `translateNeedsExtract` (killed), the manifest comparison (killed), the lakefile.lean guard (killed), the tsconfig-relative derivation (killed); and the manifest removal disabled → the real T-P2-58 test and two `prepareWorkspace` tests fail. No survivors.
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus, corpus digest); the five new scenario files are recorded by `scripts/lean-scenarios.mjs --write`, never hand-edited. Claims-part diff of the digest: none.
- Flakes: none. Machine load average 22-26 during the runs.
- Evidence: commits on `tsl/T-PIPE-04-verify-pipeline`
- Deviations:
  1. `VerifyEvidence` has an extra `leanModules` field (the report assembler needs each TS module's Lean name; `Translation.modules` is not derivable from the maps). Accepted.
  2. `lean/workspace.ts` also exports `checkWorkspace` (the guards without any write): `projectTarget` needs them before anything runs (usage, exit 2, nothing written), and `prepareWorkspace` calls them again before writing. Accepted.
  3. Touches added (PROTOCOL §6.3, none overlaps an open task): `commands/translate.ts` (the acceptance `rg` for `"fixtures/golden/tsir"` finds its default), `scripts/lean-scenarios.mjs` (`await` the now-async driver), `packages/cli/test/lean-scenarios.test.ts` (the committed-scenario list now holds twelve, async replay), `vitest.config.ts` (`pipeline.test.ts` reaches the Lean module, so rule (d) of `tests/vitest-projects.test.ts` classifies it as spawning; it spawns nothing and needs no Lean). Accepted.
  4. The scenario format (`tsl-lean-scenario/0`, `lean/scenario.ts`, `lean/recorded.ts`) now records a call's workspace as `.`, `{repo}` or a directory inside the scenario (`workspace`), refusing absolute and escaping paths: the project target forbids a workspace that contains the project, so the pipeline scenarios need the workspace to be a subdirectory. Additive: the seven existing scenarios are unchanged. Accepted.
  5. `gen-tsir-goldens.mjs` extracts type-valid now (as the task states); a corpus that does not type-check prints its located diagnostics and exits 1 instead of generating from ill-typed code.
  6. `project-introspection-failure` is induced by a proof library that declares `TslVerifyIntrospect.run` (a name the introspection metaprogram defines), not by the "workspace without `[[require]]`" of the corpus scenario: a generated workspace always requires the repository. The step's detail is `introspection failed: ` plus the last five lines of Lean's output (`introspect()`, moved not reworded), which does not contain the literal `<introspection>`; the located diagnostic (`<introspection>/Introspect.lean`, `already been declared`) is in the recorded call and the test asserts it there.
  7. Exit code when the assembled report is invalid (an internal error) is now 1 for a refused project too (it was 2); unreachable by construction (a refused project's report is valid, a test pins it).
  8. The census `cmp` of `qadi.json` was not run: `packages/front`, `packages/tsir` and `packages/translate` are untouched, the TSIR goldens and Lean corpus regenerate byte-identically, and the `--project` reports are identical before and after.
- Open: none filed. Observations, not blocking: the introspection failure detail shows only the last five lines of Lean's output, dropping the first located error (the reason sits before them, e.g. `already been declared`); changing it changes the report text and belongs with the claim-level report work (T-CLAIM-02). `commands/verify.ts` still holds the report assembler and validator (D-08). `drt.ts` still builds its own toolchain (T-PIPE-05).
- Next: reviewer: re-run the corpus `diff`/`cmp` against a clean main worktree (the captures above were made on the same base before the refactor), set T-P2-58 to done with the merge (D-01 §3; its handoff entry points here), regenerate both TRACKERs, and remove the worktree. T-CLAIM-02 consumes `VerifyEvidence`/`reportOf`; T-PIPE-05 can build `drt` on `CORPUS` and the pipeline's toolchain handling.

### 2026-10-04T22:58Z · reviewer-T-PIPE-04 · review → done
- Verdict: APPROVED, merged (ff-only). Covers T-PIPE-04 and T-P2-58 (D-01 §3).
- Deviations ruled: (1) `leanModules` accepted (report assembler needs it); (2) `checkWorkspace` accepted; (3) touches accepted, rule (d) verified: removing `pipeline.test.ts` from SPAWNING_TESTS fails `tests/vitest-projects.test.ts`; (4) scenario format change accepted: the 7 old scenario files are untouched in the diff, `lean-scenarios.test.ts` still pins the stem list (now 12), step 81 equal; (5) accepted, pre-existing detail text; (6) accepted; (7) accepted (unreachable internal error, exit 1 is the right code); (8) census `cmp` run by me, identical.
- Central claim: `rg extractProgram packages/cli/src` is only `pipeline/extract.ts`; every CLI command and `gen-tsir-goldens.mjs` go through `extractTypeValid`. Observation, not blocking, outside this task's touches: `scripts/tsl-census.mjs`, `check-determinism.mjs`, `check-assumptions.mjs`, `gen-loop-examples.mjs` and some package tests still call front `extractProgram` directly (no type validation); decide in a follow-up whether they stay.
- Acceptance re-run by reviewer (real exit codes, no tail): pipeline.test.ts exit 0 (46, now 47), also with `TSL_LAKE=/nonexistent`; corpus `verify --gate` on clean main worktree vs branch: exit 0 both, report, digest and stderr byte-identical, stdout identical except the pnpm banner path, digest equals the committed golden; `--project` (2 modules / with proof library / ill-typed): exit 0, 0, 2 both sides, reports, stdout, stderr, tsir dirs identical (lakefile differs only by repo path); `analyze` corpus report cmp identical, ill-typed exit 2; `extract`, `translate --check` identical; census `qadi.json` cmp vs clean main identical; `drt --profile pr` then `nightly` (1000070 cases) exit 0, reports byte-identical to main; `lean-scenarios --check` exit 0 (12 equal); verify/lean-scenarios/analyze-type-valid/vitest-projects/test-tree-purity tests exit 0 (53); typecheck, hygiene, lean-seam, check-plan, both generators `--check`, rg deletion checks all as stated; gen-tsir-goldens on an ill-typed corpus copy: exit 1 with the located TSL-E001 (main would have generated from it).
- Mutations: 25 run. Killed: translate-not-skipped, order theorems-first, no prepare, drop stale-manifest rule (also the real T-P2-58 test fails with `package directory not found: /nonexistent/effect-lean`), unparseable manifest kept, no type-valid check, swallowed introspection failure, audit always pass, audit skipped, refused definition, corpus needs-extract, introspection not passed on, manifest samePath, foreign lakefile guard, exit 2 -> code, exit pass/fail, extractProgram import in analyze, "apps/" literal in drt, analyze untyped, projectLayout regex, gen-tsir-goldens untyped. Survivors: (a) gen-tsir-goldens `return 1` -> `return 0`: a test gap, FIXED by the reviewer (commit "pin gen-tsir-goldens exit 1", one test in pipeline.test.ts, now killed); (b) dropping `relativeTo` in verify.ts and (c) ignoring the failures of the second corpus build: both survive; the code is moved unchanged from main, whose tests did not pin it either; not introduced here, unfiled.
- Full gate: `pnpm check` on the rebased final tree (main 3fc3fe6f + branch, before this docs-only commit) -> exit 0, "run-check: all steps passed", exactly 3 KNOWN-FAILURE lines (evaluate-decision.differential). Baseline-only: yes. Load average 10 to 31 during the run, no timeouts.
- Next: T-CLAIM-02 consumes `VerifyEvidence`/`reportOf`; T-PIPE-05 builds drt on `CORPUS`.

---
id: D-07
title: "What is the CLI pipeline module (type-valid extract → translate → build → audit) that every command calls, and what is the Lean toolchain seam (port shape, adapters, lake discovery)?"
status: decided
decided_by: d07-decision-fork
date: 2026-09-30
epics: [PIPE]
adrs: [ADR-EL-002, ADR-EL-006, ADR-EL-013, ADR-EL-015]
reopens: []
human_gate: "ADR-EL-002 amendment: a seventh workspace package @ts-lean/lean (next free H-gate in .plan/DECISIONS-NEEDED.md, H-13 at the time of writing; D-01 allocates it). Only PIPE-02 waits on it; the fallback location is fixed below."
---

# D-07: One pipeline module under every CLI command, with the Lean toolchain behind a seam

## Question

Architecture report candidate 07, plus the confirmed ADR-EL-006 bug. Four things need a decision:
- The shape of the CLI's shared pipeline.
- Where the Lean toolchain seam sits and what its port looks like.
- How the test adapter stays honest.
- What happens to `scripts/check-lean-axioms.mjs`, the corpus conventions, `corpusFunctions` and T-P2-58.

The choice fixes the interface every later PIPE task implements, so it can't be left to an implementer.

## Constraints

- **ADR-EL-006:** only type-valid input is verified. `packages/cli/src/commands/analyze.ts:537` calls `extractProgram` directly, so a project with an ill-typed sibling declaration is analyzed. The walk reproduced this: `extract` exits 2 with TSL-E001; `analyze` exits 0 and reports f REFUTED.
- **ADR-EL-002 package rules:**
  - `translate` never invokes Lean.
  - `drt` and `smt` depend on `tsir` only.
  - `cli` composes the packages.
  - `drt` therefore cannot import `translate`, which is where `oracleTable` lives, so `corpusFunctions` cannot move into `drt`.
- **ADR-EL-013:** regeneration never overwrites hand-written files. The existing `workspaceProblem` / `writeLeanTree` guards (T-P2-43 review) must survive intact.
- **ADR-EL-015 / ARCHITECTURE §6:** claim levels are D-08's. This decision supplies evidence records and does not decide PROVEN.
- **In-flight `.plan` tasks:**
  - T-P2-55 (claimed) touches `packages/cli/src/corpus.ts` and `packages/cli/test/golden/corpus.report.digest.json`.
  - T-P4-07 (claimed) adds `scripts/drt-mutation.mjs` and touches `packages/drt/src/run.ts`.
  - PIPE tasks that touch those paths wait for them.
  - T-P2-58 (todo) touches `verify.ts` and is absorbed here (see below).
- **Protocol:**
  - `pnpm check` and the gates call `node scripts/check-lean-axioms.mjs <Lib>` by that name (PROTOCOL §7, DoD row, `scripts/check-steps/51,52,75,76,80`). That command line and its exit-code contract stay.
  - `spec/components/013-tsl-report.md` §1.2 and §1.3 step 4 name the script. Any rewording needs a CCR.

### What is there today (evidence)

| Fact | Where |
|---|---|
| The Lean toolchain is reached by 22 hard-coded `$HOME/.elan/bin/lake` spellings in 21 files (5 source, 9 test, 7 script). The legacy `src/cli.ts` and `spec/scripts/extraction-dashboard.ts` also hard-code `…/.elan/bin/lean`. | `cli/src/commands/verify.ts:208`, `cli/src/commands/drt.ts:189`, `scripts/check-lean-axioms.mjs:600`, `scripts/run-check.mjs:35`, `scripts/gen-lean-tokens.mjs:16`, `scripts/check-steps/{50,51,52,75,76,80}-*.mjs`, `cli/test/axiom-audit.test.ts`, `drt/test/run.test.ts:32`, `translate/test/{backward,permission-provenance,recursive,spread-merge,shapes,oracle}.test.ts`, `translate/test/support/lean-probe.ts:24`, `front/test/adapter-effect.test.ts:547` |
| `lean-probe.ts` is a third, private toolchain adapter: `lake build TsLean`, then `lake env lean <file>`. | `translate/test/support/lean-probe.ts:14–31` |
| `verify` spawns `node scripts/check-lean-axioms.mjs`, although that script's core (`kernelAuditProgram` / `parseKernelAudit`) is TypeScript in the same package. It then regex-parses the script's console text back into data. | `verify.ts:888–911` |
| The lakefile is read three times with three regexes. | `verify.ts:235` `lakeSrcDir`, `verify.ts:1001` `repositoryPackage`, `check-lean-axioms.mjs:59` `libraryConfig` (plus `moduleSources` at `:647`) |
| Steps 1–2 are written twice (`verifyCorpus`, `verifyProject`), with the refusal mapping duplicated. Steps 3–5 are already shared in `checkLean`. | `verify.ts:1041–1228`, `:856–935` |
| Corpus conventions ("fixtures", "apps/", goldens dir, lean root) are restated per command. | `verify.ts:45–54`, `analyze.ts:529–547`, `drt.ts:205,221`, `corpus.ts:180` (`prefix ?? "apps/"`) |
| `analyze` derives the project root with a regex that strips only a trailing `/tsconfig.json`. `extract` and `verify` use `dirname`. | `analyze.ts:529–532`, `extract.ts:81`, `verify.ts:1071` |
| `drt`'s tests import `corpusFunctions` and `readTsirGoldens` from the CLI. | `drt/test/run.test.ts:7–8` |
| A reused `verify --project` workspace keeps a `lake-manifest.json` that pins another checkout. | T-P2-58 |
| Every verify behaviour test other than the report assembler runs the whole CLI, then `lake build`, then `lake env lean`, then the node script, then `lake env lean` again. `assembleReport` / `validateReport` are the only unit-tested parts. | `cli/test/verify.test.ts:66–410` vs `:552–642` |

## Options considered

### Option A: a pipeline module in `cli` plus a Lean toolchain port with two adapters (chosen)

- **Pipeline.** `packages/cli/src/pipeline/` holds:
  - the project layout, stated once;
  - the only type-valid extraction;
  - typed step outcomes;
  - a `VerifyTarget` seam with two real adapters (the corpus and a generated project);
  - one runner that owns the skip rules.
- **Toolchain.** The Lean toolchain sits behind a `LeanToolchain` port in a package of its own, `@ts-lean/lean`, which is the only code that spawns `lake` or `lean`. It has two adapters:
  - `processToolchain`: spawns the resolved `lake`.
  - `recordedToolchain`: replays self-contained scenario recordings that a `pnpm check` step re-runs against the real toolchain.
- **Deep operations over the port.** `auditLibrary`, `introspect`, `readLakefile` and `prepareWorkspace` return data, never console text.
- **Depth.** Commands shrink to argument parsing and printing. `lake` discovery, lakefile reading, audit and workspace rules each exist once.
- **Seams.** Lean is the only external dependency and gets a port with production and test adapters, so the seam is real. `VerifyTarget` has two production adapters, corpus and project.

### Option B: a declarative step graph with content-hash caching

A build-system-like DAG (`extract → translate → build → audit → theorems`) whose nodes are keyed by the hashes of their inputs, with outputs cached under `.reports/tsl/cache`.

- **For:** incremental runs, and one generic runner.
- **Against:**
  - The project's two most recent pipeline defects were stale-state bugs: T-P2-12's reviewer found a stale verify report read from a cache, and T-P2-58 is a stale `lake-manifest.json`.
  - A second cache layer over Lake's own trace-based incremental build adds a class of silent soundness failures (a report about bytes that are not the ones built) and buys little, because `lake build` is already incremental.
  - A generic graph is also a shallower interface than five named steps. Callers would have to learn node wiring.
- **Rejected on soundness.** Lake's build cache stays the only cache.

### Option C: shared helpers only

Add `lake.ts` with `resolveLake()`, fix `analyze` to call `extractTypeValid`, and leave the command structure alone.

- **Result:** removes the path duplication and the bug, and nothing else.
  - `verify` stays testable only end to end.
  - The audit is still a stdout contract, and the lakefile is still read three times.
  - `verifyCorpus` and `verifyProject` stay duplicated.
  - The next command (a combined report, D-08) would rebuild steps again.
- **Deletion test:** `lake.ts` would be a pass-through.
- **Rejected as shallow.** Its useful part, `resolveLake`, is inside Option A.

### Option A′: Option A with the toolchain module inside `cli` (`packages/cli/src/lean/`)

This avoids amending ADR-EL-002. But the toolchain's consumers are:
- `cli` (production);
- tests in four packages: `translate` (7 files), `front` (1), `drt` (1), `cli`;
- 9 scripts.

Placing the toolchain module in `cli` makes the `translate`, `front` and `drt` tests import the package that composes them. That is the same reverse edge the walk flagged for `drt/test/run.test.ts → cli`. It also leaves "only one module spawns Lean" as a convention a check has to police, rather than a package dependency the manifest enforces.

- **Kept as the fallback** if the human owner rejects the ADR-EL-002 amendment. The interfaces are identical; only the directory differs.

## Decision

**Option A.** Concretely:

1. **`@ts-lean/lean` (new package, `packages/lean`, no workspace dependencies)** is the Lean toolchain adapter, as ADR-EL-003 is for the TS checker: the only code that spawns `lake` or `lean`. It exports:
   - **Discovery.** `resolveLake(env)` resolves in one fixed order, and any other failure is an error:
     1. `TSL_LAKE`, an explicit path that must exist;
     2. `$ELAN_HOME/bin/lake`;
     3. `$HOME/.elan/bin/lake`, which is today's behaviour;
     4. `lake` on `PATH`.

     It throws `LeanToolchainMissing`, listing what was tried. There is no silent fallback.
   - **The port.** `LeanToolchain`, with `build`, `elaborate`, `version`.
     - `processToolchain(lake)` spawns.
     - `recordedToolchain(scenario)` replays.
     - `recordingToolchain(inner)` records, for the re-record gate.
   - **Version check.** `checkToolchainVersion(tc, workspace)` compares `lean --version` under the workspace with its `lean-toolchain`. A mismatch is refused.

     This matters because the kernel audit's trusted base is "the running `lean`'s `lib/lean`" (`kernel-audit.ts` header). A non-elan `lake` on `PATH` ignores `lean-toolchain`, and it would otherwise audit against another toolchain silently.
   - **Moved into the package:**
     - `KERNEL_AUDIT_LEAN`, `kernelAuditProgram`, `parseKernelAudit` and `ALLOWED_AXIOMS` from `cli/src/kernel-audit.ts`;
     - `introspectionProgram` and `parseIntrospection` from `cli/src/introspect.ts`;
     - the body of `scripts/check-lean-axioms.mjs`: the TOML key scan, `checkPackages`, `lexLean`, the source scan and `moduleSources`.
   - **New operations over the moved code:**
     - `auditLibrary(tc, workspace, lib): LeanAudit`
     - `introspect(tc, workspace, request)`
     - `readLakefile(dir)`, the one lakefile reader: package name, `[[lean_lib]]` name/srcDir, `[[require]]`, forbidden keys
     - `prepareWorkspace(dir, spec)`, the generated-workspace writer with the T-P2-43 guards and T-P2-58's fix
     - `parseLeanDiagnostics(output)`: multi-line messages kept, paths made relative to the workspace
2. **`scripts/check-lean-axioms.mjs` becomes a thin shell.**
   - It runs `auditLibrary(processToolchain(resolveLake()), cwd, lib)` and prints each finding in the current `check-lean-axioms: …` line format and its current order.
   - The success line stays byte-identical, and so do the exit codes (0 clean / 1 findings / 2 usage).
   - The gates and the DoD row keep calling it by name.
   - `verify` calls `auditLibrary` in process and reads typed findings. The `verify.ts:896` regexes are deleted.
3. **`packages/cli/src/pipeline/`** is the one pipeline every command calls:
   - `layout.ts`:
     - `ProjectLayout` (moved from `verify.ts:58`);
     - `CORPUS`: fixtures dir, `apps/` scope prefix, goldens dir, Lean root dir, `TsLeanCorpus`, provenance file, stated once and imported by `verify`, `analyze`, `drt`, `corpus.ts` and the generator scripts;
     - `projectLayout(tsconfigPath)`, the one tsconfig → project-root derivation (`dirname`), replacing `analyze.ts:531`'s regex.
   - `extract.ts`: `extractTypeValid` (moved from `corpus.ts:78`) is the **only** CLI caller of `extractProgram`. `analyze` goes through it, and a structural gate forbids any other import (see Verification).
   - `steps.ts`:
     - `StepOutcome<T> = { step, status: "pass" | "fail" | "skipped", detail, failures: Failure[], value: T | null }`;
     - `runSteps(target, deps)`, which owns "a step whose input failed is `skipped`" (spec 013 §1.2) once.
   - `target.ts`: the `VerifyTarget` seam, with two adapters that absorb `verifyCorpus` and `verifyProject`:
     - `corpusTarget`: extract and compare with the goldens; translate and compare with the committed Lean.
     - `projectTarget`: extract to `<ws>/tsir`; translate to `<ws>/<Root>`; `prepareWorkspace`.

     `verify.ts` keeps argument parsing, the report assembler/validator (D-08 decides how the claim rule inside them is factored) and text output.
   - `drt-corpus.ts`:
     - `corpusFunctions` (moved from `commands/drt.ts:141`). It stays in `cli` because it needs `translate`'s `oracleTable`, and ADR-EL-002 forbids `drt → translate`.
     - `buildOracle(tc, root): OracleCommand`, used by `drt` and by D-06's replay-through-the-oracle.

     `drt/test/run.test.ts`'s corpus section (the real `tsl-oracle` behind the mutating proxy) moves to `packages/cli/test/drt-gate.test.ts`. `drt`'s tests stop importing `cli`.
4. **Evidence, not claims.** `runVerifyPipeline(target, { toolchain })` returns `VerifyEvidence`: the step outcomes, `LeanAudit`, `Introspection | IntrospectionFailure`, source maps, manifest and modules. D-08's claim-level module turns that into PROVEN / UNPROVEN; this pipeline never assigns a claim level.
5. **Absorbs T-P2-58.** `prepareWorkspace` owns `lake-manifest.json`: a manifest whose pinned package directory for the repository `require` differs from the generated `lakefile.toml`'s `path` is removed before the build. Lake regenerates it, and its traces rebuild what depended on the old `TsLean`. T-P2-58 is closed by PIPE (bookkeeping per D-01).
6. **Honest recordings.** A recording is a self-contained **scenario** (`packages/cli/test/fixtures/lean/<name>.scenario.json`, format `tsl-lean-scenario/0`):
   - `toolchain`: the `lean-toolchain` text;
   - `files`: every file the scenario's scratch workspace holds, as text;
   - `calls`: the ordered port calls, each with `op`, workspace-relative args, the program's sha256 for `elaborate`, and the `LeanRun` result with volatile fields (durations, `replayMs`) stripped.

   `recordedToolchain` throws `UnrecordedLeanCall` on any call it does not hold. It never fabricates.

   A new check-step (next free number after `80-*`, e.g. `81-lean-scenarios.mjs`) runs `node scripts/lean-scenarios.mjs --check`, which:
   - materializes every scenario in a temp dir;
   - replays its calls through `processToolchain`;
   - fails on any difference or on a `lean-toolchain` mismatch.

   `--write` re-records. A recording can therefore not drift from the real toolchain on `main`.

## Rationale

- **Depth and leverage:**
  - One `LeanToolchain` interface (3 methods) replaces 22 spellings and three private adapters (`verify`'s `runTool`, `lean-probe.ts`, `check-lean-axioms.mjs`'s `runLean`).
  - `auditLibrary` hides a 700-line script, a Lean metaprogram and three parsers behind "give me the findings".
  - `runVerifyPipeline` hides the step ordering and skip rules that are written twice today.
- **Locality:**
  - The ADR-EL-006 bug happened because extraction had a second entry point. With one pipeline entry and a structural gate it cannot recur.
  - T-P2-58 happened because workspace generation had no owner; `prepareWorkspace` is now its owner.
  - Toolchain mismatch, lake discovery and lakefile parsing each change in one file.
- **Seam placement:**
  - The external system is Lean, so the port sits exactly at the process edge.
  - Extraction (real TS checker, local-substitutable) and translation (pure) need no port. Tests use real fixture projects, as today.
  - `VerifyTarget` is a seam because two production adapters exist.
- **Soundness over speed:**
  - Option B's cache is rejected on evidence (T-P2-12, T-P2-58).
  - The recorded adapter is trusted only because a `pnpm check` step re-derives every recording from the real toolchain.
  - The audit program's soundness red-gates (skipKernelTC, `run_cmd` injection, re-declared toolchain constants) keep running against the real kernel.
- **Package over A′:** the toolchain is reached from four packages' tests and nine scripts. Only a package gives each consumer a legitimate one-way dependency and makes "only `@ts-lean/lean` spawns Lean" something the manifest enforces. This is the same argument ADR-EL-003 made for the TS checker.

## Interface sketch

```ts
// ───────────── @ts-lean/lean (packages/lean/src/index.ts) ─────────────

/** Where `lake` is: TSL_LAKE → $ELAN_HOME/bin/lake → $HOME/.elan/bin/lake → PATH.
 *  Throws LeanToolchainMissing (lists every place tried). Never guesses further. */
export function resolveLake(env?: Readonly<Record<string, string | undefined>>): LakeBinary
export interface LakeBinary { readonly path: string; readonly source: "TSL_LAKE" | "ELAN_HOME" | "HOME" | "PATH" }
export class LeanToolchainMissing extends Error { readonly tried: readonly string[] }

/** The port. Implementations never throw for a failing build or elaboration (that is
 *  `exit !== 0` with diagnostics); they throw LeanToolchainError only when the tool
 *  could not run at all (spawn error, signal, output over the buffer limit). */
export interface LeanToolchain {
  readonly id: string                                          // "process:<lake path>" | "recorded:<scenario>"
  build(workspace: string, targets: readonly string[]): LeanRun
  /** `lake env lean` on `program.text`, written to a private temp file named
   *  `program.name`.lean; that path is replaced by `<program.name>` in the result. */
  elaborate(workspace: string, program: LeanProgram): LeanRun
  /** `lake env lean --version` under `workspace`'s lean-toolchain. */
  version(workspace: string): string
}
export interface LeanProgram { readonly name: string; readonly text: string }
export interface LeanRun {
  readonly exit: number
  readonly diagnostics: readonly LeanDiagnostic[]   // parsed; paths relative to the workspace
  readonly lines: readonly string[]                  // every other output line, in order (#eval output)
}
export interface LeanDiagnostic {
  readonly file: string; readonly line: number; readonly column: number
  readonly severity: "error" | "warning" | "info"; readonly message: string   // multi-line message kept whole
}
export function processToolchain(lake: LakeBinary, options?: { readonly timeoutMs?: number }): LeanToolchain
export function recordedToolchain(scenario: LeanScenario, root: string): LeanToolchain  // UnrecordedLeanCall otherwise
export function recordingToolchain(inner: LeanToolchain): LeanToolchain & { readonly calls: readonly RecordedCall[] }
/** Refuses (throws LeanToolchainMismatch) when `lean --version` is not the workspace's lean-toolchain. */
export function checkToolchainVersion(tc: LeanToolchain, workspace: string): void
export function parseLeanDiagnostics(output: string, workspace: string): { diagnostics: LeanDiagnostic[]; lines: string[] }

/** The one lakefile.toml reader. */
export function readLakefile(dir: string): Lakefile
export interface Lakefile {
  readonly name: string | null
  readonly libraries: readonly { readonly name: string; readonly srcDir: string }[]
  readonly requires: readonly { readonly name: string | null; readonly path: string | null }[]
  readonly forbiddenKeys: readonly { readonly key: string; readonly why: string }[]   // FORBIDDEN_LAKEFILE_KEYS hits
}

/** A generated verify workspace (T-P2-43 guards; T-P2-58 manifest rule). Returns the
 *  refusal (usage error, nothing written) or null after writing lakefile.toml and
 *  lean-toolchain and dropping a lake-manifest.json that pins another checkout. */
export function prepareWorkspace(dir: string, spec: WorkspaceSpec): WorkspaceProblem | null
export interface WorkspaceSpec {
  readonly repository: string; readonly packageName: string; readonly root: string
  readonly proofs: { readonly lib: string; readonly dir: string } | null
}

/** The Lean audit: lakefile keys, kernel replay (KERNEL_AUDIT_LEAN) and the lexer-faithful
 *  source scan, as data. `clean` iff findings is empty and the kernel summary is present. */
export function auditLibrary(tc: LeanToolchain, workspace: string, library: string): LeanAudit
export interface LeanAudit {
  readonly library: string
  readonly clean: boolean
  readonly findings: readonly LeanAuditFinding[]
  readonly summary: AuditSummary | null        // null: the kernel audit did not complete (a finding says why)
  readonly sourceFiles: number
}
export type LeanAuditFinding =
  | { readonly kind: "shadow" | "redeclare" | "reserved" | "replay" | "axiom" | "uses-axiom" | "unsafe" | "extension"
      readonly decl: string | null; readonly module: string | null; readonly detail: string }            // kernel side
  | { readonly kind: "source-token" | "source-attribute" | "source-option" | "unscannable"
      readonly file: string; readonly line: number; readonly detail: string }                              // source scan
  | { readonly kind: "lakefile-key" | "unlocatable-dependency" | "module-source-missing"
      readonly file: string; readonly detail: string }                                                     // workspace
  | { readonly kind: "incomplete"; readonly detail: string }                                               // audit did not finish
export const ALLOWED_AXIOMS: readonly string[]   // the one set; D-08 imports it, verify.ts:39 is deleted

/** Theorem/declaration introspection of a built environment (introspect.ts, moved). */
export function introspect(tc: LeanToolchain, workspace: string, request: IntrospectionRequest): Introspection | IntrospectionFailure
export interface IntrospectionRequest { readonly proofs: string | null; readonly corpusNames: readonly string[]; readonly root: string }

// ───────────── @ts-lean/cli pipeline (packages/cli/src/pipeline/*) ─────────────

export interface ProjectLayout { tsconfig: string; sourceRoot: string; scope: string; leanRoot: string; provenance: string | null }
export const CORPUS: {
  readonly sourceRoot: "fixtures"; readonly tsconfig: "fixtures/tsconfig.json"; readonly scopePrefix: "apps/"
  readonly goldens: "fixtures/golden/tsir"; readonly leanDir: "lean"; readonly leanRoot: "TsLeanCorpus"
  readonly provenance: "fixtures/README.md"; readonly layout: ProjectLayout
}
/** `dirname` of the tsconfig, and the tsconfig relative to it; the only derivation. */
export function projectLayout(tsconfigPath: string, leanRoot?: string): { readonly dir: string; readonly layout: ProjectLayout }

/** The only CLI extraction (ADR-EL-006, INV-EL-010). Throws ProjectRefused (TSL-E001/E002, located). */
export function extractTypeValid(tsconfig: string, projectDir: string): Promise<ExtractResult>

export type StepName = "extract" | "translate" | "build" | "audit" | "theorems"
export interface StepOutcome<T> {
  readonly step: StepName; readonly status: "pass" | "fail" | "skipped"
  readonly detail: string; readonly failures: readonly ReportFailure[]; readonly value: T | null
}

/** The verify seam: two production adapters. */
export interface VerifyTarget {
  readonly layout: ProjectLayout
  readonly workspace: string                                             // Lake root that is built and introspected
  extract(): Promise<StepOutcome<ExtractedTsir>>                         // corpus: compare goldens; project: write <ws>/tsir
  translate(tsir: ExtractedTsir): StepOutcome<TranslatedLean>            // corpus: compare committed Lean; project: write <ws>/<Root>
  readonly builds: readonly { readonly cwd: string; readonly targets: readonly string[] }[]
  readonly audits: readonly { readonly cwd: string; readonly lib: string }[]
  readonly proofs: string | null
  readonly pathsToRelativize: readonly string[]
}
export function corpusTarget(root: string, options: { lakeRoot: string; proofs: string }): VerifyTarget
export function projectTarget(root: string, tsconfig: string, options: { workspace: string; namespace: string; proofs: { lib: string; dir: string } | null }): VerifyTarget | WorkspaceProblem

/** Steps 1–5 with the skip rules, once. Evidence only: no claim level is decided here (D-08). */
export function runVerifyPipeline(target: VerifyTarget, deps: { readonly toolchain: LeanToolchain }): Promise<VerifyEvidence>
export interface VerifyEvidence {
  readonly steps: readonly StepOutcome<unknown>[]                        // exactly the five, in order
  readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[]; readonly maps: readonly ModuleSourceMap[]
  readonly audits: readonly LeanAudit[]
  readonly introspection: Introspection | IntrospectionFailure | null    // null: build did not pass
  readonly refused: boolean                                              // exit-2 refusal before anything was checked
}

/** DRT's view of the corpus (moved from commands/drt.ts) and the oracle build. */
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string): DrtCorpus
export function buildOracle(tc: LeanToolchain, root: string): OracleCommand | StepOutcome<never>
```

Error modes the interface promises:
- `LeanToolchainMissing` and `LeanToolchainMismatch` make every command exit 2 with the list of places tried. The hint is: install elan, or set `TSL_LAKE`.
- A failing build or elaboration is data (`exit`, `diagnostics`), never an exception.
- `UnrecordedLeanCall` fails the test that made the call.

## Consequences for the plan

**Task order.** PIPE-01 first, independent. The rest after their dependencies.

| Task | Size | Delivers | Deletes | Waits on |
|---|---|---|---|---|
| **PIPE-01**: `analyze` extracts type-valid input | S | `analyze` goes through `extractTypeValid` and `projectLayout`. A refused project prints its located diagnostics like `extract` does, exits 2 and writes no report. Structural test (below). | `analyze.ts:531–532` regex root derivation; `analyze.ts:3` `extractProgram` import | none |
| **PIPE-02**: `@ts-lean/lean` package, discovery and port | M | Package skeleton; `resolveLake`, `LeanToolchain`, `processToolchain`, `parseLeanDiagnostics`, `checkToolchainVersion`. ADR-EL-002 amendment and ARCHITECTURE §2–§3 rows. All 22 `…/.elan/bin/lake` spellings and the `…/.elan/bin/lean` in `spec/scripts/extraction-dashboard.ts` go through `resolveLake` (legacy `src/cli.ts` excluded: lane legacy, deleted at P7). `lean-probe.ts` becomes a thin wrapper over `elaborate`. Seam check-step. | `verify.ts:208–214` `LAKE` / `runTool`; `drt.ts:189` `lakePath`; every per-file `lake` constant | the human gate (ADR-EL-002; fallback A′ if rejected); T-P4-07 (its new script is covered by the seam check) |
| **PIPE-03**: the audit returns data | L | `auditLibrary`, `readLakefile`, `introspect` in `@ts-lean/lean`; `kernel-audit.ts` and `introspect.ts` moved; `check-lean-axioms.mjs` shrinks to a shell with byte-identical output and exit codes; `verify` consumes `LeanAudit` in process. Spec 013 §1.2/§1.3 step 4 reworded (CCR). | `verify.ts:888–911` regex audit parse; `verify.ts:235` `lakeSrcDir`; `verify.ts:1001` `repositoryPackage`'s regexes; the script's `libraryConfig`, `moduleSources` lakefile regex and `runLean` | PIPE-02 |
| **PIPE-04**: scenario recordings | M | `recordedToolchain`, `recordingToolchain`, the `tsl-lean-scenario/0` format, `scripts/lean-scenarios.mjs --check / --write`, the new check-step. First scenarios: broken proof, `sorry`, skipKernelTC, external-hypothesis attribution, introspection failure, audit source-token finding, missing library. | nothing yet | PIPE-02 (the audit scenarios need PIPE-03) |
| **PIPE-05**: one verify pipeline | L | `pipeline/{layout,extract,steps,target}.ts`; `corpusTarget` / `projectTarget`; `runVerifyPipeline` returning `VerifyEvidence`; `prepareWorkspace` with T-P2-58's manifest rule. `verify.ts` shrinks to args, the report (D-08 owns its claim rule) and text output. `CORPUS` consumed by `verify`, `analyze`, `drt`, `corpus.ts` and `scripts/gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, `tsl-census*.mjs`. | `verify.ts:45–54` `CORPUS`, `:1041–1228` duplicated step bodies and refusal mapping, `workspaceProblem`, `WORKSPACE_LAKEFILE_HEADER` (moved), `checkLean` (absorbed); per-command corpus literals | PIPE-03, PIPE-04, T-P2-55 done (`corpus.ts` and the digest golden) |
| **PIPE-06**: DRT through the pipeline | S | `corpusFunctions` and `buildOracle` in `pipeline/drt-corpus.ts`; `commands/drt.ts` uses them and the port; `drt/test/run.test.ts` corpus section moved to `cli/test/drt-gate.test.ts`. | `drt.ts:141–170`, `drt.ts:189`; `drt/test/run.test.ts:7–8` imports and its `LAKE` / `beforeAll` build | PIPE-05; D-06's runner tasks if they touch `drt.ts` (sequence, don't overlap) |

**Tests: replace, don't layer.**

*New, at the new interfaces:*
- `packages/lean/test/`:
  - `resolveLake` precedence and error table;
  - `parseLeanDiagnostics`, including multi-line messages and `./`-prefixed and absolute paths;
  - `readLakefile` (the TOML key-scan cases now in `axiom-audit.test.ts`);
  - `prepareWorkspace`: the T-P2-43 guards and the T-P2-58 manifest rule;
  - `recordedToolchain` refuses unrecorded calls.
- `packages/cli/test/pipeline.test.ts`, on scenarios:
  - skip semantics;
  - build failure located at the TS line;
  - `sorry` / axiom finding located;
  - skipKernelTC → audit finding plus kernel-replay failure evidence;
  - external-hypothesis attribution evidence;
  - introspection failure;
  - `LeanToolchainMissing` → exit 2.

*Kept real (the port's other adapter must be exercised, and soundness lives in Lean):*
- `axiom-audit.test.ts`'s red gates, retargeted from spawning the script and regex-matching to `auditLibrary(processToolchain(...))` typed findings, plus one test of the shell's console format and exit codes.
- `verify.test.ts`:
  - the corpus digest golden run;
  - one `--project` run without proofs;
  - one with proofs;
  - the ill-typed exit-2 run;
  - usage errors.
- One real T-P2-58 reproduction: a workspace whose manifest pins a nonexistent checkout builds against this repository.
- `translate`/`front` Lean probes stay real, through `elaborate`.

*Deleted as waste once the scenarios exist:*
- `verify.test.ts`'s end-to-end "broken proof", "`sorry`", "skipKernelTC" and "external hypothesis" CLI runs (`:141–294`). Their behaviour is covered at the pipeline interface on gate-verified recordings, and at the audit interface for soundness.
- `drt/test/run.test.ts`'s corpus/proxy section, which moves rather than duplicates.

**Regression test for the `analyze` bug (PIPE-01):**
- CLI: `ts-lean analyze --project <tmp>/tsconfig.json` on a project with `export function f(x: number): number { return x + 1 }` and `export function g(): string { return 42 }`. Expect exit 2, stderr carrying `tsconfig.json`'s located `TSL-E001` at `g`'s line, and no report file.
- The same fixture through `extract` exits 2 with the same diagnostic, so the two commands agree.
- Plus a project whose tsconfig is named `tsconfig.src.json`, which is analyzed (the root derivation).

**Spec / ADR / CCR impact:**
- An ADR-EL-002 amendment: seven packages, and `@ts-lean/lean` depends on nothing. It needs the human gate, and ARCHITECTURE §2/§3 rows are updated with it.
- EL-COMP-013 §1.2/§1.3:
  - step 4 names the Lean audit (`auditLibrary`, the implementation `scripts/check-lean-axioms.mjs` runs);
  - exit code 2 includes "the Lean toolchain is missing or not the pinned version".

  This is one CCR in PIPE-03, and PIPE-02's exit-code row goes in the same or its own CCR.
- The DoD row and PROTOCOL §7 command stay valid, because the script name and contract are unchanged.
- `THIRD_PARTY_NOTICES`: none, since there is no new dependency.

## Migration path

Each step keeps `pnpm check` green:

1. PIPE-01 is independent: a small diff in `analyze.ts` plus tests.
2. PIPE-02 adds the package and moves call sites, one kind at a time.
   - `resolveLake` defaults to today's `$HOME/.elan/bin/lake` when neither `TSL_LAKE` nor `ELAN_HOME` is set, so behaviour on existing machines and CI is unchanged.
   - The seam check-step lands last in the task, after every call site is converted.
3. PIPE-03 moves code without changing behaviour.
   - Before the move, capture the script's stdout for every audited library (`TsLean`, `TsLean.Tests`, `TsLean.Examples`, `TsLeanCorpus`, `TsLeanCorpus.Oracle`, `TsLeanProofs`) and for each `axiom-audit.test.ts` red-gate package.
   - After the move, the shell must reproduce it byte for byte, except the timing digits in the success line.
   - `verify`'s corpus digest golden must stay byte-identical: same findings, now read as data.
4. PIPE-04 adds the recorded adapter and the gate before any test depends on it. Scenarios are recorded with `--write` and immediately `--check`ed.
5. PIPE-05 refactors `verify` behind the unchanged CLI:
   - the corpus digest golden stays byte-identical;
   - the `--project` report stays byte-identical for the existing test project;
   - only then are the superseded end-to-end tests deleted.
6. PIPE-06 moves the DRT corpus code; `pr.json` / `nightly.json` DRT reports stay byte-identical for the default seed.

## Verification

- **Seam check-step** (next free number, e.g. `82-lean-seam.mjs`). It fails when:
  - any tracked file outside `packages/lean/src/` (and the legacy `src/`, exempt until P7) contains `.elan/bin` or spawns a process named `lake` or `lean`;
  - any file under `packages/cli/src/` other than `pipeline/extract.ts` imports `extractProgram`;
  - any `packages/*/test` file imports from `packages/cli/src/commands/`.
- **Probes:**
  - `TSL_LAKE=/nonexistent ts-lean verify` exits 2, naming the path.
  - With `PATH` holding a `lake` whose `lean --version` differs from `lean-toolchain`, `verify` exits 2 with a mismatch message, not a report.
  - The walk's reproduction: `analyze` on the ill-typed project exits 2.
  - T-P2-58's reproduction builds against this checkout.
- **Metrics:**
  - `verify.ts` shrinks from 1231 lines to argument parsing plus the report, about 450 lines. The report assembler/validator is D-08's to factor.
  - Hard-coded toolchain paths go from 22 to 0 (outside `@ts-lean/lean`).
  - The lakefile is read in one place instead of 3.
  - `pipeline.test.ts` runs in seconds without Lean installed. `pnpm vitest` on a machine without elan fails only the real-Lean tests, each with the `LeanToolchainMissing` message.
- **Gates:** `lean-scenarios --check` green on `main`. Every recording reproduced by the real toolchain.

## Open risks

- **Lake output is not stable across toolchain bumps** (progress lines, message wording).
  - Mitigation: diagnostics are parsed in one function with samples in its tests.
  - Recordings carry `lean-toolchain`, and the gate fails on a bump until the recordings are re-recorded, which is a deliberate one-command step.
- **The human gate on ADR-EL-002 is rejected.**
  - Mitigation: Option A′, the same modules under `packages/cli/src/lean/`, other packages' tests importing by relative path, and the same seam check.
  - Only PIPE-02's file locations change; every other task is unaffected.
- **Moving the audit changes a byte of the gate output** that some check parses.
  - Mitigation: the check-steps rely on exit codes (stdio inherited). PIPE-03's byte-for-byte capture catches accidental changes.
  - `tests/tsl-census-e2e.test.ts` names the script; it is checked in PIPE-03.
- **Scenario workspaces require the repository's built `TsLean`**, so the gate needs it built first.
  - Mitigation: the check-step is numbered after `50-lake-tslean` (and `76`), and materializes scenarios with a `[[require]] path = <repo>`, as `verify.test.ts:125` does today.
- **Removing a `lake-manifest.json` could discard a user's pinned dependency** in a workspace they edited.
  - Mitigation: `prepareWorkspace` touches only workspaces carrying the generated-lakefile header (the T-P2-43 rule). A foreign workspace is still refused, never modified.
- **Coordination:**
  - T-P2-55 must merge before PIPE-05 touches `corpus.ts` and the digest golden.
  - D-08's claim-level tasks consume `VerifyEvidence` and edit `verify.ts`'s report code, so they sequence after PIPE-05 or rebase onto it. They never run in parallel on `verify.ts`.
  - D-06's replay-through-the-oracle calls `buildOracle`, so it waits for PIPE-06.

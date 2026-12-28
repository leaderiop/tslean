import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { auditLibrary, introspect } from "../../../src/lean/judge.ts"
import type { LeanRun, LeanToolchain } from "../../../src/lean/index.ts"
import type { Introspection, IntrospectionFailure, LeanAudit } from "../../../src/lean/judge.ts"
import { PROJECT_LEAN_ROOT } from "../../../src/pipeline/layout.ts"
import { projectTarget } from "../../../src/pipeline/target.ts"
import type { VerifyTarget } from "../../../src/pipeline/target.ts"
import { runVerifyPipeline } from "../../../src/pipeline/verify.ts"
import type { VerifyEvidence } from "../../../src/pipeline/verify.ts"

/** The scenario drivers (T-PIPE-03). A driver is a named function that runs a
 * fixed sequence of toolchain operations on a materialized scenario directory
 * and returns a JSON-serializable result. The scenario names its driver and
 * its JSON arguments; the calls the driver makes are what the scenario
 * records (`scripts/lean-scenarios.mjs`) and replays (`recordedToolchain`). */

export interface LeanStepsArgs {
  /** `lake build` targets. */
  readonly targets: readonly string[]
  /** The proof library to introspect (`null`: none). */
  readonly proofs: string | null
  /** The Lean names of the translated declarations asked about. */
  readonly corpusNames: readonly string[]
  /** The generated library's root namespace. */
  readonly root: string
  /** Libraries to audit, each in `workspace` (relative to the scenario directory; `.`). */
  readonly audits: readonly { readonly workspace: string; readonly lib: string }[]
}

export interface LeanStepsResult {
  readonly build: LeanRun
  /** `null` when the build did not pass. */
  readonly introspection: Introspection | IntrospectionFailure | null
  /** Empty when the build did not pass. */
  readonly audits: readonly LeanAudit[]
}

/** Today's `checkLean` order (`ts-lean verify` steps 3 and 4):
 *   1. `build(targets)`;
 *   2. `introspect(request)` when the build passed;
 *   3. `auditLibrary(lib)` for each library when the build passed. */
export function leanSteps(tc: LeanToolchain, dir: string, args: unknown): LeanStepsResult {
  const a = args as LeanStepsArgs
  const build = tc.build(dir, a.targets)
  if (build.exit !== 0) return { build, introspection: null, audits: [] }
  const introspection = introspect(tc, dir, { proofs: a.proofs, corpusNames: a.corpusNames, root: a.root })
  const audits = a.audits.map((x) => auditLibrary(tc, join(dir, x.workspace), x.lib))
  return { build, introspection, audits }
}

export interface VerifyPipelineArgs {
  /** The project's tsconfig, relative to the scenario directory. */
  readonly project: string
  /** The generated Lake workspace, relative to the scenario directory (a directory of its own, outside the project). */
  readonly workspace: string
  /** The root namespace (default `TsLeanProject`). */
  readonly namespace?: string
  /** The proof library and its source directory (relative to the scenario directory), or `null`. */
  readonly proofs: { readonly lib: string; readonly dir: string } | null
}

export interface VerifyPipelineResult {
  readonly target: VerifyTarget
  readonly evidence: VerifyEvidence
}

/** The repository this fixture is in (`packages/cli/test/fixtures/lean/` is five levels below it). */
const REPO = resolve(import.meta.dirname, "../../../../..")

/** The Lean sources in the folder `dir`, as paths from there; what lies in a folder with a dot is not one. */
const leanSources = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() && !entry.name.startsWith(".") ? leanSources(join(dir, entry.name)).map((path) => join(entry.name, path)) : entry.name.endsWith(".lean") ? [entry.name] : [],
  )

/** A recorded build leaves no compiled files, and `verify` wants to have found one of each module: they are put there, empty, after
 * each build of a workspace. A real toolchain is left as it is. */
function withCompiledFiles(tc: LeanToolchain): LeanToolchain {
  if (!tc.id.startsWith("recorded:")) return tc
  const build: LeanToolchain["build"] = (workspace, targets) => {
    const run = tc.build(workspace, targets)
    for (const source of leanSources(workspace)) {
      const compiled = join(workspace, ".lake/build/lib/lean", source.replace(/\.lean$/, ".olean"))
      mkdirSync(dirname(compiled), { recursive: true })
      // As lake: a module that is built already is left alone, so its file is not a changed one.
      if (statSync(compiled, { throwIfNoEntry: false }) === undefined) writeFileSync(compiled, "")
    }
    return run
  }
  return { ...tc, build, buildAsync: async (workspace, targets) => build(workspace, targets) }
}

/** `ts-lean verify --project` as `runVerifyPipeline(projectTarget(…))` on a materialized scenario (T-PIPE-04): the
 * scenario's `files` are a small TypeScript project and, optionally, a proof library; the recorded calls are the
 * pipeline's own (`build`, the introspection, one audit per library) in the generated workspace. Extraction and
 * translation run for real (the TypeScript checker, no Lean); the evidence is what the report assembler reads. */
export async function verifyPipeline(tc: LeanToolchain, dir: string, args: unknown): Promise<VerifyPipelineResult> {
  const a = args as VerifyPipelineArgs
  const target = projectTarget(REPO, join(dir, a.project), {
    workspace: join(dir, a.workspace),
    namespace: a.namespace ?? PROJECT_LEAN_ROOT,
    proofs: a.proofs === null ? null : { lib: a.proofs.lib, dir: join(dir, a.proofs.dir) },
  })
  if ("problem" in target) throw new Error(target.problem)
  return { target, evidence: await runVerifyPipeline(target, { toolchain: withCompiledFiles(tc) }) }
}

export const DRIVERS: Readonly<Record<string, (tc: LeanToolchain, dir: string, args: unknown) => unknown>> = {
  "lean-steps": leanSteps,
  "verify-pipeline": verifyPipeline,
}

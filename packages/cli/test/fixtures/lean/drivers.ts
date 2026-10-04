import { join } from "node:path"
import { auditLibrary, introspect } from "../../../src/lean/index.ts"
import type { Introspection, IntrospectionFailure, LeanAudit, LeanRun, LeanToolchain } from "../../../src/lean/index.ts"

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

export const DRIVERS: Readonly<Record<string, (tc: LeanToolchain, dir: string, args: unknown) => unknown>> = {
  "lean-steps": leanSteps,
}

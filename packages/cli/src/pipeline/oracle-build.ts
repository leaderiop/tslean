import type { OracleCommand } from "@ts-lean/drt"
import { translate } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { writeLeanTree } from "../corpus.ts"
import { prepareWorkspace, processToolchain, readLakefile, resolveLake } from "../lean/index.ts"
import type { LeanToolchain } from "../lean/index.ts"
import { buildOracle, isOracleCommand, toolchainProblem } from "./drt-corpus.ts"
import { PROJECT_LEAN_ROOT } from "./layout.ts"

/** The oracle of an analyzed program (D-06 Decision 6, D-07 Decision 2): the program's own translation, the
 * `tsl-oracle` executable the translator generates for it, built in a generated Lake workspace through the Lean
 * toolchain seam. `analyze --project` and `analyze --bench` ask it for the Lean side of every replay (the corpus asks
 * the repository's own `tsl-oracle`, `corpusOracle`).
 *
 * The workspace is `verify --project`'s: `prepareWorkspace` owns its lakefile (and the oracle stanza in it), its guards
 * and its manifest rule; nothing here writes a lakefile. */

/** What an oracle is built from: the program's TSIR, and the repository providing `TsLean`. */
export interface OracleProgram {
  readonly modules: readonly TsirModule[]
  /** The repository (its `lakefile.toml` names the package, its `lean-toolchain` pins Lean). */
  readonly repository: string
}

/** The reason every Lean side carries when there is no oracle: the first lines of why. */
export const unavailableBecause = (lines: readonly string[]): { readonly unavailable: string } => ({
  unavailable: `oracle unavailable: ${lines.filter((l) => l.trim() !== "").slice(0, 2).join(" - ")}`,
})

/** Translates `program` (as ONE program, under {@link PROJECT_LEAN_ROOT}), writes the module and oracle files into
 * `dir`, prepares `dir` as a generated workspace with a `tsl-oracle` executable stanza and builds it through `tc`.
 * Returns the executable, or why there is none (`oracle unavailable: ...`: a repository that is not one, a program the
 * translator refuses, a workspace that is not a generated one, a toolchain that is missing or the wrong version, a Lean
 * build that fails, with its first error). A failing build is data, never a throw; only an error that is none of
 * these (a bug in the adapter) propagates. `dir` is the caller's: it is not removed here. */
export function buildProgramOracle(tc: LeanToolchain, program: OracleProgram, dir: string): OracleCommand | { readonly unavailable: string } {
  let packageName: string | null
  let hasTsLean: boolean
  try {
    const lakefile = readLakefile(program.repository)
    packageName = lakefile.name
    hasTsLean = lakefile.libraries.some((l) => l.name === "TsLean")
  } catch {
    return unavailableBecause([`--root ${program.repository} has no lakefile.toml (it must be this repository, which provides TsLean)`])
  }
  if (packageName === null || !hasTsLean) return unavailableBecause([`--root ${program.repository}: its lakefile.toml does not declare the TsLean library`])
  const root = PROJECT_LEAN_ROOT
  let files: Readonly<Record<string, string>>
  try {
    const translation = translate(program.modules, { root })
    if (translation.projectRefusals.length > 0) return unavailableBecause([`the program does not translate: ${translation.projectRefusals[0]!.code} ${translation.projectRefusals[0]!.message}`])
    files = translation.files
  } catch (error) {
    return unavailableBecause([`the program does not translate: ${error instanceof Error ? error.message : String(error)}`])
  }
  if (files[`${root}/Oracle.lean`] === undefined) return unavailableBecause(["the translation has no oracle module"])
  const problem = prepareWorkspace(dir, { repository: program.repository, packageName, root, proofs: null, oracle: { exe: "tsl-oracle", root: `${root}.Oracle` } })
  if (problem !== null) return unavailableBecause([problem.problem])
  try {
    writeLeanTree(dir, files, root)
  } catch (error) {
    return unavailableBecause([error instanceof Error ? error.message : String(error)])
  }
  const built = buildOracle(tc, dir)
  if (isOracleCommand(built)) return built
  return unavailableBecause(built.detail.split("\n"))
}

/** {@link buildProgramOracle} through the real toolchain (`lake`, found as everywhere else): a missing or mismatched
 * toolchain, or any error the build raises, is the reason there is no oracle, never a throw (the analyze run goes on). */
export function processProgramOracle(program: OracleProgram, dir: string): OracleCommand | { readonly unavailable: string } {
  try {
    return buildProgramOracle(processToolchain(resolveLake()), program, dir)
  } catch (error) {
    return unavailableBecause([toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))])
  }
}

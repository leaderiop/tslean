/** The corpus as a DRT run sees it, and the one way to build the oracle
 * (T-PIPE-05, D-07 Decision 3). `corpusFunctions` needs the translator's
 * oracle table, and ADR-EL-002 forbids `drt -> translate`, so it lives here
 * and not in `@ts-lean/drt`. */

import { resolve } from "node:path"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, ValueCodec } from "@ts-lean/tsir"
import { literalPools } from "@ts-lean/drt"
import type { DrtFunction, LiteralPools, OracleCommand } from "@ts-lean/drt"
import { DEFAULT_LEAN_ROOT, translate } from "@ts-lean/translate"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, checkToolchainVersion, processToolchain, resolveLake, toolchainHint } from "../lean/index.ts"
import type { LeanToolchain } from "../lean/index.ts"
import { step } from "./steps.ts"
import type { StepOutcome } from "./steps.ts"

/** PR profile: cases per function with parameters. */
export const PR_CASES = 200
/** Nightly profile: the case floor over the whole corpus (TSL-S3). */
export const NIGHTLY_MIN_TOTAL = 1_000_000

/** The corpus as the DRT run sees it: every function/constant with its
 * oracle entry, effect summary and TypeScript file. */
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string): { functions: DrtFunction[]; codec: ValueCodec; literals: Map<string, LiteralPools> } {
  const codec = valueCodec(programTypeTable(modules))
  const byId = new Map(modules.flatMap((m) => m.functions.map((f) => [f.id as string, f] as const)))
  // The table is the same under every root: the oracle this command runs is the corpus's.
  const functions = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle.map((e): DrtFunction => {
    const fn = byId.get(e.key)
    const mutated = new Set<string>(fn?.effects.mutatesParams ?? [])
    return {
      key: e.key,
      module: e.module,
      name: e.name,
      kind: e.kind,
      exported: e.exported,
      params: e.params,
      paramNames: (fn?.params ?? []).map((p) => p.name),
      result: e.result,
      throws: e.throws,
      refused: e.refused,
      modulePath: resolve(sourceRoot, e.module),
      mutatesParams: (fn?.params ?? []).flatMap((p, i) => (mutated.has(p.id) ? [i] : [])),
      mutatesCaptures: fn?.effects.mutatesCaptures ?? false,
      async: fn?.effects.async ?? false,
    }
  })
  const literals = new Map(modules.map((m) => [m.path as string, literalPools(m)] as const))
  return { functions, codec, literals }
}

/** Cases per function with parameters: `--cases`, else the profile's (PR:
 * `PR_CASES`; nightly: the `NIGHTLY_MIN_TOTAL` floor spread over the WHOLE
 * corpus's runnable declarations, one case per constant or nullary one), so
 * a declaration's cases never depend on which others `--only` selects. */
export function profileCases(profile: "pr" | "nightly", cases: number | null, corpus: readonly DrtFunction[]): number {
  if (cases !== null) return cases
  if (profile === "pr") return PR_CASES
  const runnable = corpus.filter((f) => f.exported && f.refused === null && f.mutatesParams.length === 0)
  const withParams = runnable.filter((f) => f.kind === "function" && f.params.length > 0).length
  const nullary = runnable.length - withParams
  return Math.ceil(Math.max(0, NIGHTLY_MIN_TOTAL - nullary) / Math.max(1, withParams))
}

/** The message for a toolchain error that is data to a command (the tool is
 * missing, has the wrong version, or could not run); `null` for any other error. */
export function toolchainProblem(error: unknown): string | null {
  if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) return toolchainHint(error)
  if (error instanceof LeanToolchainError) return error.message
  return null
}

/** `lake build tsl-oracle` in `root` through the port (after
 * `checkToolchainVersion`): the executable's `OracleCommand`, or a failed
 * `build` outcome whose detail is the message (the toolchain problem, or the
 * build's diagnostics and output). A failing build or an unusable toolchain
 * is data, never a throw; any other error propagates. */
export function buildOracle(tc: LeanToolchain, root: string): OracleCommand | StepOutcome<never> {
  let build
  try {
    checkToolchainVersion(tc, root)
    build = tc.build(root, ["tsl-oracle"])
  } catch (error) {
    const problem = toolchainProblem(error)
    if (problem === null) throw error
    return step("build", "fail", problem)
  }
  if (build.exit !== 0) {
    const shown = [...build.diagnostics.map((d) => `${d.severity}: ${d.file}:${d.line}:${d.column}: ${d.message}`), ...build.lines]
    return step("build", "fail", `lake build tsl-oracle failed (exit ${build.exit}):\n${shown.join("\n")}`)
  }
  return { command: resolve(root, ".lake/build/bin/tsl-oracle"), args: [], cwd: root }
}

/** Narrows `buildOracle`'s result. */
export const isOracleCommand = (r: OracleCommand | StepOutcome<never>): r is OracleCommand => "command" in r

/** The corpus oracle for a run that may not have one (T-RUN-03, D-06 Decision 6): the built executable, or why there
 * is none, as the reason every Lean side then carries (`oracle unavailable: <the toolchain problem, or the build's
 * first error>`). Never throws a toolchain problem; the build time is the caller's to record. */
export function corpusOracle(root: string): OracleCommand | { readonly unavailable: string } {
  let built: OracleCommand | StepOutcome<never>
  try {
    built = buildOracle(processToolchain(resolveLake()), root)
  } catch (error) {
    return { unavailable: `oracle unavailable: ${toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))}` }
  }
  if (isOracleCommand(built)) return built
  const lines = built.detail.split("\n").filter((l) => l.trim() !== "")
  return { unavailable: `oracle unavailable: ${lines.slice(0, 2).join(" - ")}` }
}

import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { TestRunner, expect } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../../../cli/src/lean/index.ts"
import type { LeanRun } from "../../../cli/src/lean/index.ts"
import { translate } from "../../src/translation.ts"

/** Shared harness of the tests that type-check emitted Lean with the real
 * compiler and `#guard`-evaluate it (the pattern of `recursive.test.ts`). */
export const REPO = resolve(import.meta.dirname, "../../../..")

/** What a probe reports: the exit code and the run's text (diagnostics, then every other output line). */
export interface LeanOutcome {
  readonly status: number | null
  readonly output: string
}

/** The text of a run, in the shape the raw `lake` output had: `file:line:column: severity: message` per
 * diagnostic, then the other lines. Callers match on content (`not.toContain("error")`, `KEYCASE n verdict`). */
export const renderRun = (run: LeanRun): string => {
  const rows = [...run.diagnostics.map((d) => `${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`), ...run.lines]
  return rows.length === 0 ? "" : `${rows.join("\n")}\n`
}

/**
 * TSL_LEAN_PROBE=skip (set only by the mutation run, stryker.config.vitest.mjs, T-P2-68): the probe starts no Lean
 * process and reports the calling test **skipped**, never passed, so the assertions before the probe still judge a
 * mutant. Unset (or empty), the probe runs Lean as always. Any other value is an error, so a typo cannot skip silently.
 */
export const LEAN_PROBE_ENV = "TSL_LEAN_PROBE"

function skipWhenAsked(what: string): void {
  const mode = process.env[LEAN_PROBE_ENV]
  if (mode === undefined || mode === "") return
  if (mode !== "skip") throw new Error(`${LEAN_PROBE_ENV} must be "skip" or unset, got "${mode}"`)
  // A skip reaches only a running test; outside one (a hook, module scope) there is nothing to report as skipped.
  TestRunner.getCurrentTest()?.context.skip(`${LEAN_PROBE_ENV}=skip: ${what} not run`)
  throw new Error(`${LEAN_PROBE_ENV}=skip: ${what} called outside a running test`)
}

/** `lake build <targets…>` in `workspace` through the Lean port (D-12: no spawn of this file's own). Every Lean start of
 * this file goes through here first (`lean()` builds before it elaborates), so this is where TSL_LEAN_PROBE=skip stops it. */
export function leanBuild(workspace: string, targets: readonly string[], timeoutMs = 240000): LeanOutcome {
  skipWhenAsked(`lake build ${targets.join(" ")}`)
  const run = processToolchain(resolveLake(), { timeoutMs }).build(workspace, targets)
  return { status: run.exit, output: renderRun(run) }
}

export interface LeanOptions {
  /** What is built first (default the `TsLean` library). */
  readonly buildTargets?: readonly string[]
  readonly buildTimeoutMs?: number
  readonly runTimeoutMs?: number
  /** The probe file's stem (default `Probe`). */
  readonly name?: string
  readonly workspace?: string
}

/** Builds the targets in the repository (expecting success), then elaborates `text` as a file with `lake env lean`. */
export async function lean(text: string, options: LeanOptions = {}): Promise<LeanOutcome> {
  const workspace = options.workspace ?? REPO
  const built = leanBuild(workspace, options.buildTargets ?? ["TsLean"], options.buildTimeoutMs ?? 240000)
  expect(built.status, built.output).toBe(0)
  const name = options.name ?? "Probe"
  const run = processToolchain(resolveLake(), { timeoutMs: options.runTimeoutMs ?? 200000 }).elaborate(workspace, { name, file: `${name}.lean`, text })
  return { status: run.exit, output: renderRun(run) }
}

/** The emitted Lean of one module (a program of its own, `translate()`): its namespace blocks, without the
 * import header (`HEADER` supplies it). */
export function moduleText(m: TsirModule): string[] {
  const translation = translate([m])
  if (translation.projectRefusals.length > 0) throw new Error(`moduleText: ${translation.projectRefusals.map((r) => r.message).join("; ")}`)
  const lines = translation.files[translation.modules.get(m.path)!.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).filter((l, i, all) => i < all.length - 1 || l !== "")
}

const EXTERNALS = readFileSync(join(REPO, "lean/TsLeanCorpus/External.lean"), "utf8").split("\n").filter((l) => !l.startsWith("import ")).join("\n")

export const HEADER = (modules: readonly TsirModule[]): string => {
  const translation = translate(modules)
  const shapes = translation.files[`${translation.root}/Shapes.lean`] ?? ""
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${shapes.split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\n${EXTERNALS}`
}

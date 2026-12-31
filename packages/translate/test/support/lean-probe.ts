import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { TestRunner, expect } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { boundedToolchain, resolveLake } from "../../../cli/src/lean/start.ts"
import type { LeanRun } from "../../../cli/src/lean/start.ts"
import { translate } from "../../src/translation.ts"
import { asksAgain, atLimit, isVerdict, markRecorded, printsText, probeCacheDirectory, probeKey, readRecorded, record, refuteRecorded, timeNow } from "./lean-probe-cache.ts"
import { sharedLeanIfBusy } from "../../../../tests/support/shared-lean.mjs"

await sharedLeanIfBusy("TsLean")

/** For a file that needs another target built: from here, or the mutation run leaves the file out as one that starts processes itself (`isLeanProbeOnly`). */
export { sharedLean } from "../../../../tests/support/shared-lean.mjs"

/** Shared harness of the tests that type-check emitted Lean with the real
 * compiler and `#guard`-evaluate it (the pattern of `recursive.test.ts`). */
export const REPO = resolve(import.meta.dirname, "../../../..")

/** What a probe reports: the exit code and the run's text (diagnostics, then every other output line). */
export interface LeanOutcome {
  readonly status: number | null
  readonly output: string
}

/** The text of a run, in the shape the raw `lake` output had: `file:line:column: severity: message` (`severity(name)` when Lean names it) per
 * diagnostic, then the other lines. Callers match on content (`not.toContain("error")`, `KEYCASE n verdict`). */
export const renderRun = (run: LeanRun): string => {
  const rows = [...run.diagnostics.map((d) => `${d.file}:${d.line}:${d.column}: ${d.severity}${d.name === undefined ? "" : `(${d.name})`}: ${d.message}`), ...run.lines]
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

/** `lake build <targets…>` in `workspace` through the Lean port (D-12: no spawn of this file's own). Never recorded: its callers
 * use what the build leaves on disk. Builds of one workspace wait for one another (T-P6-422), and nearly every probe finds
 * everything built, so it asks for that first, which waits for nobody. */
export function leanBuild(workspace: string, targets: readonly string[], timeoutMs = 240000): LeanOutcome {
  skipWhenAsked(`lake build ${targets.join(" ")}`)
  const tools = boundedToolchain(resolveLake(), { timeoutMs })
  const ready = tools.build(workspace, ["--no-build", ...targets])
  const run = ready.exit === 0 ? ready : tools.build(workspace, targets)
  return { status: run.exit, output: renderRun(run) }
}

export interface LeanOptions {
  /** What is built first (default the `TsLean` library). */
  readonly buildTargets?: readonly string[]
  readonly buildTimeoutMs?: number
  readonly runTimeoutMs?: number
  /** The probe file's stem (default `Probe`). */
  readonly name?: string
  /** Terms of type `String` over the text: the run prints the value of each, a line for each. A text with `#eval` is never recorded, and this one can be. */
  readonly prints?: readonly string[]
  /** The test expects that Lean stops at a limit that it counts (heartbeats, the depth of recursion). Only then is such an answer kept, and a kept one used. */
  readonly limit?: boolean
  readonly workspace?: string
}

/** The compiler `lean()` would run, or `null` when it does not say (the run then fails for the reason itself). */
function compilerVersion(workspace: string): string | null {
  try {
    return boundedToolchain(resolveLake(), { timeoutMs: 60000 }).version(workspace)
  } catch {
    return null
  }
}

/** Builds the targets in the repository (expecting success), then elaborates `text` as a file with `lake env lean`. When
 * the same text was elaborated before by the same compiler over the same sources, in any worktree, the recorded result
 * is returned and neither runs (`lean-probe-cache.ts`, T-P6-114; `TSL_LEAN_PROBE_CACHE=off` always runs Lean, and with `again` it
 * runs too, and must give what is recorded). */
export async function lean(text: string, options: LeanOptions = {}): Promise<LeanOutcome> {
  const { workspace = REPO, buildTargets = ["TsLean"], buildTimeoutMs = 240000, runTimeoutMs = 200000, name = "Probe", prints = [], limit = false } = options
  skipWhenAsked(`lake build ${buildTargets.join(" ")}`)
  const cache = probeCacheDirectory()
  const keyNow = (): string | null => {
    const version = compilerVersion(workspace)
    const found = version === null ? null : probeKey({ workspace, name, text, prints, buildTargets, buildTimeoutMs, runTimeoutMs, version })
    return found !== null && "key" in found ? found.key : null
  }
  const key = cache === null ? null : keyNow()
  const steady = (output: string): boolean => limit || !atLimit(output)
  const found = cache === null || key === null ? null : readRecorded(cache, key)
  const recorded = found !== null && steady(found.output) ? found : null
  const again = asksAgain()
  if (recorded !== null && !again) return recorded
  const startedAt = Math.floor(timeNow())
  const unmark = cache !== null && key !== null && again ? markRecorded(cache, key) : null
  const built = leanBuild(workspace, buildTargets, buildTimeoutMs)
  expect(built.status, built.output).toBe(0)
  const run = boundedToolchain(resolveLake(), { timeoutMs: runTimeoutMs }).elaborate(workspace, { name, file: `${name}.lean`, text: prints.length === 0 ? text : `${text}\n${printsText(prints)}` })
  const outcome = { status: run.exit, output: renderRun(run) }
  // The key again: a source edited while Lean ran makes the result nobody's.
  if (cache !== null && key !== null && isVerdict(run, name, workspace) && steady(outcome.output) && keyNow() === key) {
    // At a limit two answers do not say that the store is wrong: the count is not quite the same in two runs.
    if (recorded !== null && !atLimit(recorded.output) && !atLimit(outcome.output) && (recorded.status !== outcome.status || recorded.output !== outcome.output)) throw new Error(`A KEPT ANSWER OF LEAN WAS WRONG: ${refuteRecorded(cache, key, name, recorded, outcome)}`)
    record(cache, key, outcome, startedAt)
    unmark?.()
  } else if (recorded === null) unmark?.() // No answer was used, and none is kept: there is nothing that the mark could end.
  return outcome
}

/** The emitted Lean of one module (a program of its own, `translate()`): its namespace blocks, without the
 * import header (`HEADER` supplies it). */
export function moduleText(m: TsirModule): string[] {
  const translation = translate([m])
  if (translation.projectRefusals.length > 0) throw new Error(`moduleText: ${translation.projectRefusals.map((r) => r.message).join("; ")}`)
  const lines = translation.files[translation.modules.get(m.path)!.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).filter((l, i, all) => i < all.length - 1 || l !== "")
}

/** The declaration that the type `name` (a reference may qualify it) of an emitted module is: the canonical shape its `abbrev`
 * names (`shapes.ts`), or the type itself when it is declared in the module. */
export const declaredAs = (text: string, name: string): string =>
  text.split("\n").find((line) => line.startsWith(`abbrev ${name.slice(name.lastIndexOf(".") + 1)} := `))?.split(" := ")[1] ?? name

/** `deriving instance <cls>` for the types `names` of an emitted module, for guards that compare their values: on what each
 * one is declared as, once, in the order given (one that holds another comes after it). */
export const derivingInstance = (cls: string, names: readonly string[], text: string): string =>
  [...new Set(names.map((name) => declaredAs(text, name)))].map((name) => `deriving instance ${cls} for ${name}`).join("\n")

/** The declaration in `Shapes.lean` of the type `name` of `m`, with the helpers under it, written as `name`. */
export function canonicalText(m: TsirModule, name: string): string {
  const translation = translate([m])
  const shape = declaredAs(moduleText(m).join("\n"), name)
  const own = shape.slice(shape.lastIndexOf(".") + 1)
  const block = translation.files[`${translation.root}/Shapes.lean`]!.split("\n\n").find((b) => new RegExp(`^ *(?:structure|inductive) ${own} where$`, "m").test(b))
  if (block === undefined) throw new Error(`${name} has no canonical declaration`)
  return `${block.replaceAll(shape, name).replaceAll(own, name)}\n`
}

const EXTERNALS = readFileSync(join(REPO, "lean/TsLeanCorpus/External.lean"), "utf8").split("\n").filter((l) => !l.startsWith("import ")).join("\n")

export const HEADER = (modules: readonly TsirModule[]): string => {
  const translation = translate(modules)
  const shapes = translation.files[`${translation.root}/Shapes.lean`] ?? ""
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${shapes.split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\n${EXTERNALS}`
}

/** The names that Lean proved from the standard axioms: a proof that breaks leaves `sorryAx`, and a statement that is no Lean
 * leaves no theorem. */
export function provedNames(output: string): ReadonlySet<string> {
  const standard = new Set(["propext", "Classical.choice", "Quot.sound"])
  const proved = [...output.matchAll(/'([^']+)' (?:does not depend on any axioms|depends on axioms: \[([^\]]*)\])/g)]
  return new Set(proved.filter((m) => (m[2] ?? "").split(",").every((a) => a.trim() === "" || standard.has(a.trim()))).map((m) => m[1]!))
}

import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { LeanToolchainError, callsOver, leanBeside, plainEnv } from "./adapter.ts"
import type { CallOptions, LeanToolchain } from "./adapter.ts"
import { parseLeanDiagnostics } from "./diagnostics.ts"
import type { LakeBinary } from "./discovery.ts"
import { helperEnded, watchedCommand } from "./helper-watch.ts"
import { INSPECT_ENV, readReport } from "./inspect.ts"
import { pinnedToolchain } from "./version.ts"

export { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
export type { LeanDiagnostic, LeanInspection, LeanProgram, LeanRun, LeanStarter, LeanToolchain } from "./adapter.ts"

/** The production adapter: every call is on the list of the watchdog (T-P6-391), so lake and the `lean` processes it starts
 * end with this process at once, however it ends, or plainly where there is no watchdog. */
export function processToolchain(lake: LakeBinary, options: CallOptions = {}): LeanToolchain {
  const { starter, run } = callsOver({ start: watchedCommand, ended: helperEnded }, lake, options)
  const leans = new Map<string, string>()
  /** The toolchain's own `lean` for `workspace`, asked of the installation that holds `lake`, never of the project: `lake env
   * lean` is the first `lean` on a PATH that begins with the project's `.lake/build/bin`, and elan takes a folder for a
   * toolchain when a `lean-toolchain` names one. So the pin is read here (a release of Lean, or an error) and handed to the
   * `lean` beside `lake`, in a folder (`cwd`) that is not the project's. */
  const leanOf = (workspace: string, cwd: string): string => {
    let pin: string
    try {
      pin = pinnedToolchain(workspace)
    } catch (error) {
      throw new LeanToolchainError(error instanceof Error ? error.message : String(error), [lake.path], error)
    }
    const known = leans.get(pin)
    if (known !== undefined) return known
    const beside = leanBeside(lake)
    const r = run(["--print-prefix"], cwd, { path: beside, env: plainEnv({ ELAN_TOOLCHAIN: pin }) })
    const lean = join(r.stdout.trim(), "bin", "lean")
    if (r.exit !== 0 || statSync(lean, { throwIfNoEntry: false })?.isFile() !== true) throw new LeanToolchainError(`lean --print-prefix does not name the toolchain ${pin} (exit ${r.exit}): ${r.output.trim()}`, [beside, "--print-prefix"])
    leans.set(pin, lean)
    return lean
  }
  /** The folders of the compiled modules of `workspace`, which are data for the program: `lake env` without a command prints its values. */
  const modulePath = (workspace: string): string => {
    const r = run(["env"], workspace)
    const line = r.stdout.split(/\r?\n/).find((each) => each.startsWith("LEAN_PATH="))
    if (r.exit !== 0 || line === undefined) throw new LeanToolchainError(`lake env does not say where the compiled modules are (exit ${r.exit}): ${r.output.trim().split("\n").slice(-5).join(" | ")}`, [lake.path, "env"])
    return line.slice("LEAN_PATH=".length)
  }
  return {
    ...starter,
    moduleFolders(workspace) {
      const toolchains = join(leanOf(workspace, tmpdir()), "../../lib/lean")
      return modulePath(workspace).split(":").filter((folder) => folder !== "" && folder !== toolchains)
    },
    inspect(workspace, program) {
      const dir = mkdtempSync(join(tmpdir(), "tsl-lean-"))
      try {
        const path = leanOf(workspace, dir)
        const file = join(dir, program.file)
        const report = join(dir, "report")
        const key = randomBytes(16).toString("hex")
        writeFileSync(file, program.text, "utf8")
        writeFileSync(report, "", "utf8")
        const env = plainEnv({ [INSPECT_ENV.searchPath]: modulePath(workspace), [INSPECT_ENV.report]: report, [INSPECT_ENV.key]: key })
        const r = run([file], dir, { path, env })
        return { exit: r.exit, ...parseLeanDiagnostics(r.output.split(dir).join(`<${program.name}>`), workspace), report: readReport(readFileSync(report, "utf8"), key) }
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
  }
}

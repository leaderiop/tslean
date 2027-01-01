import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { LeanToolchainError, callsOver, leanBeside, plainEnv } from "./adapter.ts"
import type { CallOptions, LeanToolchain, OtherProgram } from "./adapter.ts"
import { alteredLine, alteredProgram } from "./built.ts"
import { CARRIER, carry, toolchainModules } from "./carry.ts"
import type { Carried } from "./carry.ts"
import { parseLeanDiagnostics } from "./diagnostics.ts"
import type { LakeBinary } from "./discovery.ts"
import { helperEnded, watchedCommand } from "./helper-watch.ts"
import { INSPECT_ENV, programFile, readReport } from "./inspect.ts"
import { compiledLibrary } from "./judge-build.ts"
import { ownLibrary } from "./own-library.ts"
import { isRelease, pinnedToolchain } from "./version.ts"
import { openWall } from "./wall.ts"
import type { Walled } from "./wall.ts"
import { LAKE_ENV, TOOLCHAIN } from "./workspace.ts"

export { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
export type { InspectProgram, LeanDiagnostic, LeanInspection, LeanLibrary, LeanProgram, LeanRun, LeanStarter, LeanToolchain } from "./adapter.ts"

/** The production adapter: every call is on the list of the watchdog (T-P6-391), so lake and the `lean` processes it starts
 * end with this process at once, however it ends, or plainly where there is no watchdog. What is behind a wall has a session of its own and
 * ends with its call (`wall.ts`). */
export function processToolchain(lake: LakeBinary, options: CallOptions = {}): LeanToolchain {
  const { starter, run, runAsync } = callsOver({ start: watchedCommand, ended: helperEnded }, lake, options)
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
  /** A command behind a wall, for {@link run}: with its arguments, and what an error calls it. */
  const walled = ({ path, args, env }: Walled, shown: readonly string[]): { readonly args: readonly string[]; readonly program: OtherProgram } => ({ args, program: { path, env, shown: ["bwrap", "…", ...shown] } })
  return {
    ...starter,
    openWall: (workspace) => openWall({
      reads: [dirname(dirname(leanOf(workspace, tmpdir())))],
      run: (program) => {
        const { args, program: bwrap } = walled(program, ["sh"])
        return run(args, tmpdir(), bwrap)
      },
    }),
    compiled: (repository, library, { signal } = {}) => compiledLibrary(starter, repository, library, signal),
    ownLibrary: (repository, options = {}) => ownLibrary(starter, repository, options),
    async carrier(repository, options = {}) {
      const { exit, diagnostics, lines } = await starter.buildAsync!(repository, [CARRIER], options)
      const program = join(repository, ".lake/build/bin", CARRIER)
      const problem = exit !== 0
        ? `lake build ${CARRIER} failed: ${[...diagnostics.filter((d) => d.severity === "error").map((d) => `${d.file}:${d.line}: ${d.message}`), ...lines].join(" | ").slice(0, 1000)}`
        : alteredLine(alteredProgram(repository, CARRIER), "what it says of a proof library is not known to be right")
      if (problem !== null) throw new LeanToolchainError(problem, [lake.path, "build", CARRIER])
      return program
    },
    async buildAsync(workspace, targets, callOptions = {}) {
      const { behind, signal } = callOptions
      if (behind === undefined) return starter.buildAsync!(workspace, targets, callOptions)
      // The toolchain's own lake and lean: elan would look for its settings in the home of the user.
      const bin = dirname(leanOf(workspace, tmpdir()))
      const args = ["build", ...targets]
      const places = [{ from: dirname(bin), to: TOOLCHAIN }, ...behind.places]
      const call = walled(behind.wall.start(`${TOOLCHAIN}/bin/lake`, args, { cwd: behind.cwd, places, env: LAKE_ENV }), ["lake", ...args])
      const r = await runAsync(call.args, workspace, signal, call.program)
      const said = parseLeanDiagnostics(r.output, behind.cwd)
      return { exit: r.exit, ...said, diagnostics: said.diagnostics.map((each) => (each.file === null ? each : { ...each, file: behind.named(each.file) })) }
    },
    releaseOf(workspace) {
      const lean = leanOf(workspace, tmpdir())
      const prefix = dirname(dirname(lean))
      if (!isRelease(prefix)) return null
      const r = run(["--version"], tmpdir(), { path: lean, env: plainEnv() })
      return r.exit === 0 ? r.output.trim() : null
    },
    moduleFolders(workspace) {
      const toolchains = toolchainModules(leanOf(workspace, tmpdir()))
      return modulePath(workspace).split(":").filter((folder) => folder !== "" && folder !== toolchains)
    },
    inspect(workspace, program, options = {}) {
      const dir = mkdtempSync(join(tmpdir(), "tsl-lean-"))
      let carried: Carried | null = null
      try {
        const path = leanOf(workspace, dir)
        const file = join(dir, program.file)
        const report = join(dir, "report")
        const key = randomBytes(16).toString("hex")
        const { library } = program
        const compiled = library === undefined ? null : options.compiled ?? null
        // The copy is named to Lean, not searched for: Lean divides a list of folders at each colon, and `TMPDIR` can have one in it.
        const loaded: readonly string[] = library === undefined || compiled === null ? [] : ["--setup", join(dir, "setup.json")]
        if (library !== undefined && compiled !== null) {
          const copy = join(dir, `${library.module}.olean`)
          writeFileSync(copy, compiled)
          writeFileSync(join(dir, "setup.json"), JSON.stringify({ name: "Program", isModule: false, plugins: [], options: {}, dynlibs: [], importArts: { [library.module]: [[copy]] } }), "utf8")
        }
        const read = programFile(program, compiled !== null)
        writeFileSync(file, read.text, "utf8")
        writeFileSync(report, "", "utf8")
        const ours = options.folders === undefined ? modulePath(workspace).split(":").filter((folder) => folder !== "") : [...options.folders, toolchainModules(path)]
        if (options.theirs != null) carried = carry({ theirs: options.theirs, ours, toolchain: toolchainModules(path), wall: options.wall ?? null, env: plainEnv(), run })
        // Lean takes the first folder that has the first part of a module's name, and no folder of ours has one of a carried module but that of its own package.
        const asked = { [INSPECT_ENV.searchPath]: [...(carried === null ? [] : [carried.folder]), ...ours].join(":"), [INSPECT_ENV.report]: report, [INSPECT_ENV.key]: key }
        const call = options.wall === undefined
          ? { args: [...loaded, file], program: { path, env: plainEnv(asked) } }
          : walled(options.wall.start(path, [...loaded, file], { cwd: dir, writes: [dir], reads: [...(options.reads ?? []), ...(carried === null ? [] : [carried.folder])], env: asked }), ["lean", program.file])
        const r = run(call.args, dir, call.program)
        const { diagnostics, lines } = parseLeanDiagnostics(r.output.split(dir).join(`<${program.name}>`), workspace)
        return { exit: r.exit, diagnostics: read.told(diagnostics, `<${program.name}>/${program.file}`), lines, report: readReport(readFileSync(report, "utf8"), key), ...(loaded.length === 0 ? {} : { loaded: true as const }), ...(carried === null ? {} : { carried: carried.said }) }
      } finally {
        rmSync(dir, { recursive: true, force: true })
        carried?.remove()
      }
    },
  }
}

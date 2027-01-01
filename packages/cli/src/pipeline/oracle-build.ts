import { rmSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { dropCompileCache } from "@ts-lean/drt/without-runner"
import type { OracleCommand } from "@ts-lean/drt"
import { declarationsAt } from "@ts-lean/translate"
import type { Translation } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { writeLeanTree } from "../corpus.ts"
import { prepareWorkspace, readLakefile } from "../lean/index.ts"
import { failureOf } from "./defects.ts"
import { translating } from "./translation.ts"
import type { LeanToolchain } from "../lean/index.ts"
import { gaveUpIn } from "./locate.ts"
import { boundedToolchain, buildOracle, buildOracleAsync, isOracleCommand, noRepositoryReason, toolchainProblem } from "./drt-corpus.ts"
import type { GaveUp, NoOracle, OracleBuildOptions } from "./drt-corpus.ts"
import { PROJECT_LEAN_ROOT } from "./layout.ts"
import type { StepOutcome } from "./steps.ts"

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
 * `dir` and prepares `dir` as a generated workspace with a `tsl-oracle` executable stanza: why there is no oracle yet, or how to
 * read from a failed build what Lean gave up on. `without`: what it gave up on before, left out. */
function prepareProgramOracle(program: OracleProgram, dir: string, without: ReadonlyMap<string, string>): { readonly unavailable: string } | { readonly gaveUp: GaveUp } {
  let packageName: string | null
  let hasTsLean: boolean
  try {
    const lakefile = readLakefile(program.repository)
    packageName = lakefile.name
    hasTsLean = lakefile.libraries.some((l) => l.name === "TsLean")
  } catch {
    return unavailableBecause([noRepositoryReason(program.repository)])
  }
  if (packageName === null || !hasTsLean) return unavailableBecause([`--root ${program.repository}: its lakefile.toml does not declare the TsLean library`])
  const root = PROJECT_LEAN_ROOT
  let translation: Translation
  try {
    translation = translating(program.modules, { root, gaveUp: without })
  } catch (error) {
    // The command says it and ends with its own code (`failingOnDefects`); here it is the reason of each side that Lean does not answer.
    return unavailableBecause([failureOf(error).message])
  }
  const { files, projectRefusals } = translation
  if (projectRefusals.length > 0) return unavailableBecause([`the program does not translate: ${projectRefusals[0]!.code} ${projectRefusals[0]!.message}`])
  if (files[`${root}/Oracle.lean`] === undefined) return unavailableBecause(["the translation has no oracle module"])
  const problem = prepareWorkspace(dir, { repository: program.repository, packageName, root, oracle: { exe: "tsl-oracle", root: `${root}.Oracle` } })
  if (problem !== null) return unavailableBecause([problem.problem])
  try {
    writeLeanTree(dir, translation.files, root)
  } catch (error) {
    return unavailableBecause([error instanceof Error ? error.message : String(error)])
  }
  return { gaveUp: (build) => gaveUpIn(build, (file, line) => declarationsAt(translation, file, line)) }
}

/** The builds of a program's oracle, each without what Lean gave up on in the one before (T-P6-448): `build` runs one. It ends, for
 * every further build leaves out a declaration more. */
function* oracleBuilds(program: OracleProgram, dir: string): Generator<GaveUp, OracleCommand | NoOracle, OracleCommand | StepOutcome<never>> {
  const without = new Map<string, string>()
  for (;;) {
    const prepared = prepareProgramOracle(program, dir, without)
    if ("unavailable" in prepared) return prepared
    const built = yield prepared.gaveUp
    if (isOracleCommand(built)) return built
    const more = [...(built.gaveUp ?? [])].filter(([id]) => !without.has(id))
    if (more.length === 0) return { ...unavailableBecause(built.detail.split("\n")), ...(built.noResult === true ? { noResult: true } : {}) }
    for (const [id, said] of more) without.set(id, said)
  }
}

/** Translates `program` (as ONE program, under {@link PROJECT_LEAN_ROOT}), writes the module and oracle files into
 * `dir`, prepares `dir` as a generated workspace with a `tsl-oracle` executable stanza and builds it through `tc`.
 * Returns the executable, or why there is none (`oracle unavailable: ...`: a repository that is not one, a program the
 * translator refuses, a workspace that is not a generated one, a toolchain that is missing or the wrong version, a Lean
 * build that fails, with its first error). A failing build is data, never a throw; only an error that is none of
 * these (a bug in the adapter) propagates. `dir` is the caller's: it is not removed here. */
export function buildProgramOracle(tc: LeanToolchain, program: OracleProgram, dir: string): OracleCommand | NoOracle {
  const builds = oracleBuilds(program, dir)
  let next = builds.next()
  while (next.done !== true) next = builds.next(buildOracle(tc, dir, next.value))
  return next.value
}

/** {@link buildProgramOracle} that does not block the event loop (`analyze`'s way: a signal interrupts it, and
 * `signal` stops the build). An interrupted build rejects. */
export async function buildProgramOracleAsync(tc: LeanToolchain, program: OracleProgram, dir: string, options: { readonly signal?: AbortSignal } = {}): Promise<OracleCommand | NoOracle> {
  const builds = oracleBuilds(program, dir)
  let next = builds.next()
  while (next.done !== true) next = builds.next(await buildOracleAsync(tc, dir, options, next.value))
  return next.value
}

/** {@link buildProgramOracle} through the real toolchain (`lake`, found as everywhere else), bounded
 * (`options.timeoutSeconds`, else `--oracle-build-timeout` / the environment / the default of `drt-corpus.ts`): a missing
 * or mismatched toolchain, a build that outlived the bound (`oracle build timed out after <N>s`, the lake it started
 * killed), or any error the build raises, is the reason there is no oracle, never a throw (the analyze run goes on). */
export function processProgramOracle(program: OracleProgram, dir: string, options: OracleBuildOptions = {}): OracleCommand | NoOracle {
  try {
    return buildProgramOracle(boundedToolchain(options.timeoutSeconds), program, dir)
  } catch (error) {
    return unavailableBecause([toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))])
  }
}

/** {@link processProgramOracle} that does not block the event loop: what `analyze` runs, so SIGINT and SIGTERM are
 * handled while `lake` runs. Rejects only when `options.signal` aborted the build. */
export async function processProgramOracleAsync(program: OracleProgram, dir: string, options: OracleBuildOptions = {}): Promise<OracleCommand | NoOracle> {
  try {
    return await buildProgramOracleAsync(boundedToolchain(options.timeoutSeconds), program, dir, options.signal === undefined ? {} : { signal: options.signal })
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return unavailableBecause([toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))])
  }
}

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true

/** The repository that provides `TsLean` when `--root` is not given: the one that this program belongs to, the nearest folder above
 * `from` (itself included) with a `lakefile.toml` or `lakefile.lean`, else `from` (a build then reports `--root <from> has no
 * lakefile.toml`, naming the flag). Never one found around the working directory: Lake runs its `lakefile.lean` with the rights of
 * the user, elan starts the program that its `lean-toolchain` names, and its `TsLean` says what a proof means (T-P6-491). */
export function defaultRepositoryRoot(from: string = import.meta.dirname): string {
  for (let dir = from; ; dir = dirname(dir)) {
    if (isFile(join(dir, "lakefile.toml")) || isFile(join(dir, "lakefile.lean"))) return dir
    if (dirname(dir) === dir) return from
  }
}

/** Removes a directory tree, retrying while a killed process is still releasing files in it; absent is fine. */
export const removeTree = (dir: string): void => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })

/** What {@link installInterruptCleanup} hands the run. */
export interface InterruptGuard {
  /** Aborted on SIGINT/SIGTERM: pass it to the oracle builds, which kill the `lake` they started. */
  readonly signal: AbortSignal
  /** A directory to remove if the run is interrupted (removing it again is harmless). */
  track(dir: string): void
  /** Something to close first if the run is interrupted (the replay target's runners and oracle process). */
  onInterrupt(close: () => void): void
  /** Removes the handlers (the run ended normally or with an error). */
  dispose(): void
}

/** SIGINT and SIGTERM for the duration of a run (T-RUN-09): the signal aborts the builds in flight (their `lake` is
 * killed), closes what {@link InterruptGuard.onInterrupt} registered, removes every tracked directory and the compile
 * cache of the TypeScript runners, removes the handlers and re-raises the signal, so the process ends with the signal's own status. A handler runs only while the
 * event loop does: the oracle build is asynchronous for exactly that reason. SIGKILL cannot be handled and leaks the
 * workspace (documented in `docs/cli.md`). */
export function installInterruptCleanup(): InterruptGuard {
  const abort = new AbortController()
  const dirs = new Set<string>()
  const closers: Array<() => void> = []
  const signals = ["SIGINT", "SIGTERM"] as const
  const dispose = (): void => {
    for (const s of signals) process.removeListener(s, handlers[s])
  }
  const handler = (signal: string): void => {
    abort.abort()
    for (const close of closers.splice(0)) {
      try {
        close()
      } catch {
        // closing is best effort: the process is ending
      }
    }
    dropCompileCache()
    for (const dir of dirs) {
      try {
        removeTree(dir)
      } catch {
        // a directory that cannot be removed is reported by the leak, not by a second failure
      }
    }
    dispose()
    process.kill(process.pid, signal)
  }
  const handlers = { SIGINT: () => handler("SIGINT"), SIGTERM: () => handler("SIGTERM") }
  for (const s of signals) process.on(s, handlers[s])
  return {
    signal: abort.signal,
    track: (dir) => void dirs.add(dir),
    onInterrupt: (close) => void closers.push(close),
    dispose,
  }
}

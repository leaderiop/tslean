import { spawn as nodeSpawn, spawnSync } from "node:child_process"
import { accessSync, closeSync, constants, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join } from "node:path"
import type { LakeBinary } from "./discovery.ts"
import { HELD, WAITING, lockedBy } from "./build-lock.ts"
import { parseLeanDiagnostics } from "./diagnostics.ts"
import type { OwnLibrary } from "./own-library.ts"
import type { NoWall, Place, Wall } from "./wall.ts"

/** The `LeanToolchain` port (D-07): the four things anything in this
 * repository asks of Lean. {@link callsOver} runs `lake` as a process; what ends that process when the caller is gone is
 * its {@link Guard}: `toolchain.ts` has one, `start.ts` another. */

export interface LeanProgram {
  /** The placeholder the private temp directory is replaced by in the output (`audit`, `introspection`). */
  readonly name: string
  /** The file name inside the temp directory (`KernelAudit.lean`, `Introspect.lean`). */
  readonly file: string
  readonly text: string
}

/** A Lean module of ours that programs begin with. */
export interface LeanLibrary {
  readonly module: string
  readonly text: string
  /** The SHA-256 of a `text`, and that of the file which the toolchain `lean` made of it. */
  readonly built: { readonly lean: string; readonly text: string; readonly olean: string }
}

/** A program about compiled libraries ({@link LeanToolchain.inspect}). */
export interface InspectProgram extends LeanProgram {
  /** What stands before `text`: loaded where {@link InspectOptions.compiled} has it, read as text otherwise. */
  readonly library?: LeanLibrary
}

export interface LeanDiagnostic {
  /** Workspace-relative, `/`-separated, no `./` prefix; `<name>/<file>` for an elaborated program. */
  readonly file: string
  /** Of a program with a `library`: counted from the first line of the program itself, in both forms of the library (`programFile`). */
  readonly line: number
  readonly column: number
  readonly severity: "error" | "warning" | "info"
  /** The name that Lean gives some errors and warnings (`lean.invalidField`). Only a run of `lean` itself says it: Lake leaves it out. */
  readonly name?: string
  /** A multi-line message kept whole (`\n`-joined). */
  readonly message: string
}

export interface LeanRun {
  readonly exit: number
  /** In output order. */
  readonly diagnostics: readonly LeanDiagnostic[]
  /** Every other non-empty output line, in order (`#eval` / `IO.println` output, lake progress). */
  readonly lines: readonly string[]
}

/** What a program of ours reported about the libraries of a workspace ({@link LeanToolchain.inspect}). */
export interface LeanInspection extends LeanRun {
  /** The lines of its report; `null` when the report is not whole, and then nothing was reported. */
  readonly report: readonly string[] | null
  /** The program's `library` was loaded from {@link InspectOptions.compiled}. Without this its text was read. */
  readonly loaded?: true
  /** What of {@link InspectOptions.theirs} was read, and what not. */
  readonly carried?: string
}

/** What `start.ts` gives: Lean builds, runs a program and says its version. A library can change what such a program means, so
 * no statement about a library comes from here; that takes {@link LeanToolchain.inspect}. */
export interface LeanStarter {
  /** `process:<lake path>` | `recorded:<scenario>` | `recording:…` | `checking:…`. */
  readonly id: string
  /** `lake build <targets…>` in `workspace`. A failing build is data (exit 1 to 128), never an exception.
   * That holds for a `lean` that a signal ended during the build too: lake then exits 1 and prints `error: Lean exited with
   * code 137`. So a test that expects a build to fail asks for the error it means, not only for a code other than 0. */
  build(workspace: string, targets: readonly string[]): LeanRun
  /** `lake env lean <tmp>/<program.file>` in `workspace`. The temp directory is private to the call and removed
   * afterwards; every occurrence of it in the output is replaced by `<${program.name}>`.
   * A library of `workspace` can change what the program means and prints. */
  elaborate(workspace: string, program: LeanProgram): LeanRun
  /** `lean --version` of the `lean` beside `lake`, in `workspace` (so under its `lean-toolchain`), trimmed. */
  version(workspace: string): string
  /** {@link build} without blocking the event loop, so the caller can react to a signal while `lake` runs. Optional:
   * an adapter without it (the recorded ones, which never wait) is called through `build`. `signal` aborts the run:
   * the lake process this call started (and its process group) is killed, and the call rejects with a
   * {@link LeanToolchainError} saying it was interrupted.
   * With `behind`, lake runs behind a wall (T-P6-472), finds only its `places` and the toolchain, starts in the place `cwd`, and is the toolchain's own; `named` gives the files of its messages the names they have in `workspace`. */
  buildAsync?(workspace: string, targets: readonly string[], options?: { readonly signal?: AbortSignal; readonly behind?: { readonly wall: Wall; readonly places: readonly Place[]; readonly cwd: string; readonly named: (file: string) => string } }): Promise<LeanRun>
  /** {@link version} without blocking the event loop (same contract as {@link buildAsync}). */
  versionAsync?(workspace: string, options?: { readonly signal?: AbortSignal }): Promise<string>
}

/** The compiled modules of a proof library, which no program that is believed opens (`carry.ts`). */
export interface Theirs {
  /** What carries their declarations over ({@link LeanToolchain.carrier}). */
  readonly program: string
  readonly modules: readonly string[]
  /** The packages that they were built in. */
  readonly packages: readonly string[]
  /** The modules of ours that theirs can import. */
  readonly known: readonly string[]
  /** The extensions of which the program counts the entries. */
  readonly counted: readonly string[]
}

export interface InspectOptions {
  readonly wall?: Wall
  /** Modules of these are read as plain data, behind `wall` where there is one, and the program finds files that were made from that. */
  readonly theirs?: Theirs | null
  /** What it can read behind the wall, beside the toolchain. */
  readonly reads?: readonly string[]
  /** Where the compiled modules are. Without it Lake is asked, which no one may do where code of others could write. */
  readonly folders?: readonly string[]
  /** The compiled form of the program's `library` ({@link LeanToolchain.compiled}). */
  readonly compiled?: Uint8Array | null
}

export interface LeanToolchain extends LeanStarter {
  /** Runs a program about the libraries of `workspace` in which none of them takes part (T-P6-465, `inspect.ts`): with the
   * toolchain's own `lean`, by its full path, whose search path holds the toolchain only. */
  inspect(workspace: string, program: InspectProgram, options?: InspectOptions): LeanInspection
  /** A wall behind which a build and a program can run, with the toolchain of `workspace` to read (`wall.ts`), or why there
   * is none. The caller closes it. An adapter without it starts no process: a recorded one. */
  openWall?(workspace: string): Wall | NoWall
  /** What names the toolchain of `workspace` whole, its version with its commit, when it is a release as `elan` installed it; else `null`. */
  releaseOf?(workspace: string): string | null
  /** The folders in which Lean looks for the compiled modules of the packages of `workspace`, as Lake itself says; not that of the toolchain. */
  moduleFolders?(workspace: string): readonly string[]
  /** The compiled form of `library`, built in `repository`; `null` where it is not known to be that of its text (`judge-build.ts`).
   * An adapter without it has none, and each program is read as text. */
  compiled?(repository: string, library: LeanLibrary, options?: { readonly signal?: AbortSignal }): Promise<Uint8Array | null>
  /** The program that carries the declarations of a proof library over, built in `repository` and held against its trace. An adapter
   * without it starts no process. */
  carrier?(repository: string, options?: { readonly signal?: AbortSignal }): Promise<string>
  /** Whether the compiled files of `TsLean` in `repository` are those of its sources (`own-library.ts`). */
  ownLibrary?(repository: string, options?: { readonly signal?: AbortSignal }): Promise<OwnLibrary>
}

/** Thrown only when the tool gave no answer: a spawn error, a signal that ended lake or the `lean` it ran, or
 * output over the buffer limit. */
export class LeanToolchainError extends Error {
  readonly command: readonly string[]
  override readonly cause?: unknown
  constructor(message: string, command: readonly string[], cause?: unknown) {
    super(`${message} (${command.join(" ")})`)
    this.name = "LeanToolchainError"
    this.command = command
    if (cause !== undefined) this.cause = cause
  }
}

/** Thrown when a `lake` call outlived the adapter's `timeoutMs` and was killed (the process this adapter started, and
 * the process group it leads: never a pattern kill). */
export class LeanToolchainTimeout extends LeanToolchainError {
  readonly timeoutMs: number
  constructor(timeoutMs: number, command: readonly string[]) {
    super(`lake did not finish within ${timeoutMs} ms and was killed`, command)
    this.name = "LeanToolchainTimeout"
    this.timeoutMs = timeoutMs
  }
}

/** The part of a child process the async adapter uses (the workspace types `node:child_process` with small stubs). */
interface LakeChild {
  readonly pid?: number
  readonly stdout: { setEncoding(encoding: "utf8"): void; on(event: "data", listener: (chunk: string) => void): void; destroy(): void }
  readonly stderr: { setEncoding(encoding: "utf8"): void; on(event: "data", listener: (chunk: string) => void): void; destroy(): void }
  on(event: "error", listener: (error: Error) => void): void
  on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  /** After `exit` and once both pipes have ended: only then is everything lake wrote read (T-TRK-37). */
  on(event: "close", listener: (code: number | null, signal: string | null) => void): void
}
const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly cwd: string; readonly env?: Env; readonly detached: true; readonly stdio: readonly ["ignore", "pipe", "pipe", ...(number | "ignore")[]] }) => LakeChild
/** `spawnSync` with the descriptors the package's type stub leaves out. */
const spawnSyncWith = spawnSync as unknown as (
  command: string,
  args: readonly string[],
  options: { readonly cwd: string; readonly env?: Env; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly killSignal?: "SIGKILL"; readonly detached?: true; readonly stdio?: readonly ["pipe", "pipe", "pipe", ...(number | "ignore")[]] },
) => { readonly pid?: number; readonly status: number | null; readonly signal?: string | null; readonly stdout: string; readonly stderr: string; readonly error?: Error }

/** The same with the bytes that the program wrote. */
type Bytes = { toString(encoding: "utf8"): string; subarray(start: number): Bytes } & Uint8Array
type SpawnOptions = Parameters<typeof spawnSyncWith>[2]
const bytesOf = spawnSync as unknown as (
  command: string,
  args: readonly string[],
  options: Omit<SpawnOptions, "encoding"> & { readonly encoding: "buffer" },
) => { readonly pid?: number; readonly status: number | null; readonly signal?: string | null; readonly stdout: Bytes | null; readonly stderr: Bytes | null; readonly error?: Error }

/** The grace a timed-out `lake` gets to exit on SIGTERM before it is killed with SIGKILL (async adapter). */
const KILL_GRACE_MS = 2000

const DEFAULT_MAX_BUFFER = 256 * 1024 * 1024

/** The longest bound a `lake` call can have: 2^31 - 1 ms (about 24.8 days), the largest delay `setTimeout` honours.
 * Node sets a longer delay to 1 ms (with a `TimeoutOverflowWarning`), which would kill every call at once, so a longer
 * `timeoutMs` is clamped to this, in both adapters (T-RUN-14). */
const MAX_LAKE_TIMEOUT_MS = 2 ** 31 - 1

/** Who ends `lake` and the `lean` processes it starts when this process is gone. */
export interface Guard {
  /** How to start `command` so that it ends with this process: another command, with what it gets as its descriptor 3.
   * `null` where that cannot be done; it then starts plainly. */
  start(command: string, args: readonly string[]): { readonly command: string; readonly args: readonly string[]; readonly fd?: number } | null
  /** The call has ended (`undefined`: it was not started). */
  ended(pid: number | undefined): void
}

export interface CallOptions {
  readonly timeoutMs?: number
  readonly maxBuffer?: number
}

/** The process group `pid` leads gets `signal`; nothing happens when it leads none or the group is gone. */
function signalGroup(pid: number, signal: "SIGTERM" | "SIGKILL"): void {
  try {
    host.kill(-pid, signal)
  } catch {
    // already gone
  }
}
/** Kills the process group `pid` leads. It takes no signal: one that opens the debugger could be handed to it (T-P6-559). */
export const endGroup = (pid: number): void => signalGroup(pid, "SIGKILL")
/** The program `name`, or `null` where there is none. */
export function findProgram(name: string): string | null {
  const dirs = [...(host.env.PATH ?? "").split(delimiter), "/usr/bin", "/bin"].filter((dir) => dir !== "")
  return dirs.map((dir) => join(dir, name)).find((file) => {
    try {
      accessSync(file, constants.X_OK)
      return true
    } catch {
      return false
    }
  }) ?? null
}
const host = (globalThis as unknown as { readonly process: { readonly platform: string; readonly env: Readonly<Record<string, string | undefined>>; kill(pid: number, signal: "SIGTERM" | "SIGKILL"): void } }).process
export const onLinux = host.platform === "linux"

/** A code above 128 is no answer of Lean: 128 + n is how lake says that signal n ended its `lean`, and how a shell in front of lake
 * says it of lake. Were it a result, "the exit code is not 0" would hold for a text that Lean never judged (T-P6-415). The end of
 * the output is in the error. */
function requireAnswer(exit: number, output: string, command: readonly string[]): void {
  if (exit <= 128) return
  const said = output.trim().slice(-2000)
  throw new LeanToolchainError(`lake or the lean it ran was ended by signal ${exit - 128} (exit code ${exit})${said === "" ? "" : `, after it printed:\n${said}\n`}`, command)
}

type Env = Readonly<Record<string, string | undefined>>

type Descriptor = number | "ignore"
/** The descriptors above 2, the lowest first, that this process was started with and would hand on to each program that it starts. Node takes this from all that it
 * opens, and at its start from what it was given, but there only up to the first number above 15 that is free. */
export function handedOn(): readonly number[] {
  if (!onLinux) return []
  const passes = (fd: number): boolean => {
    try {
      const flags = /^flags:\s*([0-7]+)$/m.exec(readFileSync(`/proc/self/fdinfo/${fd}`, "utf8"))
      return flags === null || (Number.parseInt(flags[1]!, 8) & 0o2000000) === 0 // O_CLOEXEC
    } catch {
      return false // It was the one of the folder that is read here, and is closed.
    }
  }
  try {
    return readdirSync("/proc/self/fdinfo").map(Number).filter((fd) => fd > 2 && passes(fd)).sort((a, b) => a - b)
  } catch {
    return []
  }
}
/** Calls `start` with what a program gets as its descriptors from 3 on: `given`, and `/dev/null` in the place of all else that it would get from
 * the caller of this process (T-P6-816). `"ignore"` is not enough: above 2 it leaves open what is open. */
export function withNothingElse<T>(given: readonly Descriptor[], start: (fds: readonly Descriptor[]) => T): T {
  const others = handedOn().filter((fd) => given[fd - 3] === undefined || given[fd - 3] === "ignore")
  if (others.length === 0) return start(given)
  const empty = openSync("/dev/null", "r+")
  try {
    const fds: Descriptor[] = [...given]
    while (fds.length < others.at(-1)! - 2) fds.push("ignore")
    for (const fd of others) fds[fd - 3] = empty
    return start(fds)
  } finally {
    closeSync(empty)
  }
}

/** The environment of a `lean` that nothing of a project may steer: without what `lake env` or a shell sets for one. */
export const plainEnv = (more: Env = {}): Env => ({ ...host.env, LEAN_PATH: undefined, LEAN_SRC_PATH: undefined, LEAN_SYSROOT: undefined, ...more })

/** The environment of every `lake`: its artifact cache is not used. Lake believes what lies in it, and reads it for each package whose
 * lakefile says nothing, our own among them. A package that says yes itself goes before this
 * variable: the lakefiles that we write say no (T-P6-515). */
const lakeEnv = (): Env => ({ ...host.env, LAKE_ARTIFACT_CACHE: "false" })

const realOrSelf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** The `lean` that was installed with `lake`: beside it, or beside the file that a link to it names. */
export function leanBeside(lake: LakeBinary): string {
  const places = [...new Set([lake.path, realOrSelf(lake.path)].map((path) => dirname(path)))]
  const beside = places.map((dir) => join(dir, "lean")).find((path) => statSync(path, { throwIfNoEntry: false })?.isFile() === true)
  if (beside === undefined) {
    throw new LeanToolchainError(
      `there is no program \`lean\` beside this lake (looked in ${places.join(" and ")}); ts-lean asks the \`lean\` that was installed with lake, never one that a project names. An elan installation has both in one folder: set TSL_LAKE to the lake there (usually ~/.elan/bin/lake), or install elan (https://github.com/leanprover/elan)`,
      [lake.path],
    )
  }
  return beside
}

/** Another program than lake for a call, with its environment. */
export interface OtherProgram {
  readonly path: string
  readonly env: Env
  /** What an error names in the place of the whole command. */
  readonly shown?: readonly string[]
  /** Its own limits. The shorter time counts. Its standard output is then data (`bytes`), and `output` is what it says beside that. */
  readonly limit?: { readonly timeoutMs: number; readonly maxBuffer: number }
}

/** The calls of one `lake`: what every door gives, and how a door runs a `lean` by its path. */
export function callsOver(
  guard: Guard,
  lake: LakeBinary,
  options: CallOptions = {},
): { readonly starter: LeanStarter; runAsync(args: readonly string[], cwd: string, signal: AbortSignal | undefined, lean?: OtherProgram): Promise<{ readonly exit: number; readonly output: string }>; run(args: readonly string[], cwd: string, lean?: OtherProgram): { readonly exit: number; readonly output: string; readonly stdout: string; readonly bytes: Uint8Array } } {
  const maxBuffer = options.maxBuffer ?? DEFAULT_MAX_BUFFER
  const timeoutMs = options.timeoutMs === undefined ? undefined : Math.min(options.timeoutMs, MAX_LAKE_TIMEOUT_MS)
  /** What stands in front of a build: a lock on each folder that it writes to ({@link lockedBy}, {@link WAITING}). The next build of the
   * same folder waits, and that time counts for its limit. A lock ends with the last process of the build, however it ends. A build of
   * what is built does not wait, and one that waits says for whom. It binds only builds that come through here. Where `flock` is missing or cannot
   * take a lock (some network file systems refuse it, an older `flock` lacks an option), lake starts without one, as before. `--no-build`
   * builds nothing and does not wait. */
  const oneAtATime = (args: readonly string[], cwd: string, program: string): { readonly command: readonly [string, ...string[]]; readonly waits: boolean } => {
    const plain = { command: [program, ...args], waits: false } as const
    const flock = host.platform === "linux" && args[0] === "build" && !args.includes("--no-build") ? findProgram("flock") : null
    if (flock === null) return plain
    const trial = (folder: string): number | null => spawnSyncWith(flock, ["--nonblock", "--conflict-exit-code", String(HELD), "--no-fork", folder, "true"], { cwd, encoding: "utf8" }).status
    const own = trial(".")
    if (own !== 0 && own !== HELD) return plain
    const { folders, sources } = lockedBy(cwd)
    const shared = sources.length > 0 && folders.every((folder) => [0, HELD].includes(trial(folder) ?? -1))
    if (!shared && own === 0) return { command: [flock, "--no-fork", ".", ...plain.command], waits: false }
    const held = shared ? folders : [realOrSelf(cwd)]
    return { command: ["/bin/sh", "-c", WAITING, "tsl-lean-waits", WAITING, shared ? "all" : "one", flock, program, held.join("\n"), sources.join("\n"), "0", ...args.slice(1)], waits: true }
  }
  /** How a call is started: under the guard before lake's first instruction (T-P6-391). */
  const starting = (args: readonly string[], cwd: string, program = lake.path): { readonly command: string; readonly args: readonly string[]; readonly fds: readonly (number | "ignore")[] } => {
    const { command: [command, ...rest], waits } = oneAtATime(args, cwd, program)
    const guarded = guard.start(command, rest)
    const fds = waits ? [guarded?.fd ?? "ignore", 2] as const : guarded?.fd === undefined ? [] : [guarded.fd]
    return { command: guarded?.command ?? command, args: guarded?.args ?? rest, fds }
  }
  /** Why lake could not be started at all, from the system. A guarded start cannot tell: what stands in front of lake then
   * ends with 126 or 127 (`flock` with 69), as a lake that ran might, or was not started itself (no such `cwd`). So lake is started once
   * more, plainly, for the error alone; the system gives that at once, so a lake that runs is not waited for. */
  const startFailure = (cwd: string): Error | undefined => {
    const { error } = spawnSyncWith(lake.path, ["--version"], { cwd, encoding: "utf8", timeout: 1000, killSignal: "SIGKILL" })
    return (error as { readonly code?: string } | undefined)?.code === "ETIMEDOUT" ? undefined : error
  }
  const mayNotHaveStarted = (status: number | null): boolean => status === 126 || status === 127 || status === 69
  /** Runs lake, or a `lean` with its environment; the combined stdout + stderr, and the exit code. */
  const run = (args: readonly string[], cwd: string, lean?: OtherProgram): { readonly exit: number; readonly output: string; readonly stdout: string; readonly bytes: Uint8Array } => {
    const command = lean?.shown ?? [lean?.path ?? lake.path, ...args]
    // A bound makes `lake` the leader of its own process group and kills it with SIGKILL (a lake that ignores SIGTERM
    // would otherwise never let `spawnSync` return); the group is then killed too, so no `lean` child outlives it.
    const own = lean?.limit
    const limitMs = own === undefined ? timeoutMs : Math.min(own.timeoutMs, timeoutMs ?? own.timeoutMs)
    const bounded = limitMs === undefined ? {} : { timeout: limitMs, killSignal: "SIGKILL" as const, detached: true as const }
    // Without a bound it stays in the group of this process, so a Ctrl-C still reaches it while `spawnSync` blocks.
    const start = starting(args, cwd, lean?.path)
    const r = withNothingElse(start.fds, (fds) => bytesOf(start.command, start.args, { cwd, env: lean?.env ?? lakeEnv(), encoding: "buffer", maxBuffer: own?.maxBuffer ?? maxBuffer, ...bounded, stdio: ["pipe", "pipe", "pipe", ...fds] }))
    guard.ended(r.pid)
    if (limitMs !== undefined && (r.error as { readonly code?: string } | undefined)?.code === "ETIMEDOUT") throw new LeanToolchainTimeout(limitMs, command)
    const failed = r.pid === 0 || r.pid === undefined || mayNotHaveStarted(r.status) ? (startFailure(cwd) ?? r.error) : r.error
    if (failed !== undefined) throw new LeanToolchainError(`could not run lake: ${failed.message}`, command, failed)
    if (r.status === null) throw new LeanToolchainError(`lake was terminated by ${r.signal ?? "a signal"}`, command)
    const bytes = r.stdout ?? new Uint8Array()
    // What a program with limits of its own wrote is data, which can be too long for a text; of one that failed the end is read.
    const stdout = own === undefined ? r.stdout?.toString("utf8") ?? "" : r.status === 0 ? "" : r.stdout?.subarray(-2000).toString("utf8") ?? ""
    const output = `${stdout}${r.stderr?.toString("utf8") ?? ""}`
    requireAnswer(r.status, output, command)
    return { exit: r.status, output, stdout, bytes }
  }
  /** {@link run} without blocking: `lake` leads its own process group; on `timeoutMs` it gets SIGTERM and, after
   * {@link KILL_GRACE_MS}, SIGKILL; on `signal` it is killed with SIGKILL at once (the caller is exiting).
   * A run that was not killed settles on `close` (lake exited **and** both pipes ended), never on `exit`: Node may emit
   * `exit` before the last chunk lake wrote has been read, and settling there would lose it (an empty version line, a
   * build error missing from the output; T-TRK-37). A killed run settles once lake exited, its pipes destroyed: a child
   * left in the group may hold them open, and the bound must still settle the call. The timer stays armed until the
   * call settles, so a child that keeps the pipes open after lake exited is bounded too. */
  const runAsync = (args: readonly string[], cwd: string, signal: AbortSignal | undefined, lean?: OtherProgram): Promise<{ readonly exit: number; readonly output: string }> =>
    new Promise((resolvePromise, reject) => {
      const command = lean?.shown ?? [lean?.path ?? lake.path, ...args]
      if (signal?.aborted === true) {
        reject(new LeanToolchainError("lake was interrupted before it started", command))
        return
      }
      const start = starting(args, cwd, lean?.path)
      const child = withNothingElse(start.fds, (fds) => spawn(start.command, start.args, { cwd, env: lean?.env ?? lakeEnv(), detached: true, stdio: ["ignore", "pipe", "pipe", ...fds] }))
      // stdout then stderr, as the synchronous adapter returns them (a version line comes first, whatever lake printed to stderr)
      const out: string[] = []
      const err: string[] = []
      let size = 0
      let failure: Error | null = null
      let settled = false
      /** The code and signal lake exited with, once it has (the pipes may still hold output). */
      let exited: { readonly code: number | null; readonly signal: string | null } | null = null
      /** A killed run does not wait for its pipes: settle as soon as lake has exited. */
      const settleIfKilled = (): void => {
        if (failure !== null && exited !== null) finish(exited.code, exited.signal, null)
      }
      let grace: ReturnType<typeof setTimeout> | undefined
      const timer = timeoutMs === undefined ? undefined : setTimeout(() => {
        failure ??= new LeanToolchainTimeout(timeoutMs, command)
        if (child.pid !== undefined) signalGroup(child.pid, "SIGTERM")
        grace = setTimeout(() => {
          if (child.pid !== undefined) signalGroup(child.pid, "SIGKILL")
        }, KILL_GRACE_MS)
        settleIfKilled()
      }, timeoutMs)
      const onAbort = (): void => {
        failure ??= new LeanToolchainError("lake was interrupted", command)
        if (child.pid !== undefined) signalGroup(child.pid, "SIGKILL")
        settleIfKilled()
      }
      signal?.addEventListener("abort", onAbort, { once: true })
      child.stdout.setEncoding("utf8")
      child.stderr.setEncoding("utf8")
      const take = (into: string[]) => (chunk: string): void => {
        size += chunk.length
        if (size > maxBuffer) {
          failure ??= new LeanToolchainError(`lake wrote more than ${maxBuffer} bytes`, command)
          if (child.pid !== undefined) signalGroup(child.pid, "SIGKILL")
          settleIfKilled()
          return
        }
        into.push(chunk)
      }
      child.stdout.on("data", take(out))
      child.stderr.on("data", take(err))
      const finish = (code: number | null, exitSignal: string | null, error: Error | null): void => {
        if (settled) return
        settled = true
        if (timer !== undefined) clearTimeout(timer)
        if (grace !== undefined) clearTimeout(grace)
        signal?.removeEventListener("abort", onAbort)
        // Whatever the run left in its group (a `lean` the lake spawned) dies with it.
        guard.ended(child.pid)
        const unstarted = error !== null || mayNotHaveStarted(code) ? (startFailure(cwd) ?? error) : null
        child.stdout.destroy()
        child.stderr.destroy()
        if (failure !== null) reject(failure)
        else if (unstarted !== null) reject(new LeanToolchainError(`could not run lake: ${unstarted.message}`, command, unstarted))
        else if (code === null) reject(new LeanToolchainError(`lake was terminated by ${exitSignal ?? "a signal"}`, command))
        else {
          const output = [...out, ...err].join("")
          try {
            requireAnswer(code, output, command)
            resolvePromise({ exit: code, output })
          } catch (ended) {
            reject(ended as Error)
          }
        }
      }
      child.on("error", (error) => finish(null, null, error))
      child.on("exit", (code, exitSignal) => {
        exited = { code, signal: exitSignal }
        settleIfKilled()
      })
      child.on("close", (code, exitSignal) => finish(code, exitSignal, null))
    })
  const toRun = (exit: number, output: string, workspace: string): LeanRun => ({ exit, ...parseLeanDiagnostics(output, workspace) })
  const starter: LeanStarter = {
    id: `process:${lake.path}`,
    build(workspace, targets) {
      const r = run(["build", ...targets], workspace)
      return toRun(r.exit, r.output, workspace)
    },
    async buildAsync(workspace, targets, callOptions = {}) {
      const r = await runAsync(["build", ...targets], workspace, callOptions.signal)
      return toRun(r.exit, r.output, workspace)
    },
    async versionAsync(workspace, callOptions = {}) {
      const lean = leanBeside(lake)
      const r = await runAsync(["--version"], workspace, callOptions.signal, { path: lean, env: plainEnv() })
      if (r.exit !== 0) throw new LeanToolchainError(`lean --version exited ${r.exit}: ${r.output.trim()}`, [lean, "--version"])
      return r.output.trim()
    },
    elaborate(workspace, program) {
      const dir = mkdtempSync(join(tmpdir(), "tsl-lean-"))
      try {
        const file = join(dir, program.file)
        writeFileSync(file, program.text, "utf8")
        const r = run(["env", "lean", file], workspace)
        return toRun(r.exit, r.output.split(dir).join(`<${program.name}>`), workspace)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
    version(workspace) {
      const lean = leanBeside(lake)
      const r = run(["--version"], workspace, { path: lean, env: plainEnv() })
      if (r.exit !== 0) throw new LeanToolchainError(`lean --version exited ${r.exit}: ${r.output.trim()}`, [lean, "--version"])
      return r.output.trim()
    },
  }
  return { starter, run, runAsync }
}

import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { LakeBinary } from "./discovery.ts"
import { parseLeanDiagnostics } from "./diagnostics.ts"

/** The `LeanToolchain` port (D-07): the three things anything in this
 * repository asks of Lean. `processToolchain` is the production adapter. */

export interface LeanProgram {
  /** The placeholder the private temp directory is replaced by in the output (`audit`, `introspection`). */
  readonly name: string
  /** The file name inside the temp directory (`KernelAudit.lean`, `Introspect.lean`). */
  readonly file: string
  readonly text: string
}

export interface LeanDiagnostic {
  /** Workspace-relative, `/`-separated, no `./` prefix; `<name>/<file>` for an elaborated program. */
  readonly file: string
  readonly line: number
  readonly column: number
  readonly severity: "error" | "warning" | "info"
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

export interface LeanToolchain {
  /** `process:<lake path>` | `recorded:<scenario>` | `recording:…` | `checking:…`. */
  readonly id: string
  /** `lake build <targets…>` in `workspace`. A failing build is data (exit ≠ 0), never an exception. */
  build(workspace: string, targets: readonly string[]): LeanRun
  /** `lake env lean <tmp>/<program.file>` in `workspace`. The temp directory is private to the call and removed
   * afterwards; every occurrence of it in the output is replaced by `<${program.name}>`. */
  elaborate(workspace: string, program: LeanProgram): LeanRun
  /** `lake env lean --version` in `workspace` (so under its `lean-toolchain`), trimmed. */
  version(workspace: string): string
}

/** Thrown only when the tool could not run: a spawn error, a signal, or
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

const DEFAULT_MAX_BUFFER = 256 * 1024 * 1024

export function processToolchain(lake: LakeBinary, options: { readonly timeoutMs?: number; readonly maxBuffer?: number } = {}): LeanToolchain {
  const maxBuffer = options.maxBuffer ?? DEFAULT_MAX_BUFFER
  /** Runs lake; the combined stdout + stderr, and the exit code. */
  const run = (args: readonly string[], cwd: string): { readonly exit: number; readonly output: string } => {
    const command = [lake.path, ...args]
    const r = spawnSync(lake.path, args, { cwd, encoding: "utf8", maxBuffer, ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }) })
    if (r.error !== undefined) throw new LeanToolchainError(`could not run lake: ${r.error.message}`, command, r.error)
    if (r.status === null) throw new LeanToolchainError(`lake was terminated by ${r.signal ?? "a signal"}`, command)
    return { exit: r.status, output: `${r.stdout ?? ""}${r.stderr ?? ""}` }
  }
  const toRun = (exit: number, output: string, workspace: string): LeanRun => ({ exit, ...parseLeanDiagnostics(output, workspace) })
  return {
    id: `process:${lake.path}`,
    build(workspace, targets) {
      const r = run(["build", ...targets], workspace)
      return toRun(r.exit, r.output, workspace)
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
      const r = run(["env", "lean", "--version"], workspace)
      if (r.exit !== 0) throw new LeanToolchainError(`lake env lean --version exited ${r.exit}: ${r.output.trim()}`, [lake.path, "env", "lean", "--version"])
      return r.output.trim()
    },
  }
}

import { statSync } from "node:fs"
import { join, resolve } from "node:path"
import { REPO_TOKEN, SCENARIO_DIR, UnrecordedLeanCall, normalizeInspection, normalizeRun, sha256 } from "./scenario.ts"
import type { LeanScenario, RecordedCall } from "./scenario.ts"
import { wholeText } from "./inspect.ts"
import type { InspectProgram, LeanRun, LeanToolchain } from "./toolchain.ts"

/** The second and third adapters of the `LeanToolchain` port (T-PIPE-03,
 * D-07 Decision 6):
 *
 * - `recordedToolchain` replays a scenario, in order, and refuses any call it
 *   does not hold. It never runs a process and never fabricates an answer.
 * - `recordingToolchain` wraps a real toolchain and records what it answers.
 * - `checkingToolchain` wraps a real toolchain and compares each answer with
 *   the scenario's: the recording is trusted only because this finds no
 *   difference (`scripts/lean-scenarios.mjs --check`, check step 81). */

/** The repository this module is in (`packages/cli/src/lean/` is four levels below it). */
const defaultRepo = (): string => resolve(new URL(".", import.meta.url).pathname, "../../../..")

/** `workspace` in the recorded form: `.` for the scenario directory, `{{repo}}` for the repository, `a/b` for a directory inside the scenario. */
function recordedWorkspace(workspace: string, dir: string, repo: string): string {
  const w = resolve(workspace)
  if (w === resolve(dir)) return SCENARIO_DIR
  if (w === resolve(repo)) return REPO_TOKEN
  const inside = `${resolve(dir)}/`
  if (w.startsWith(inside) && !w.slice(inside.length).split("/").some((p) => p === "" || p === "." || p === "..")) return w.slice(inside.length)
  throw new Error(`a scenario records calls in its own directory (${dir}), a directory inside it, or the repository (${repo}) only, not in ${workspace}`)
}

const programKey = (p: InspectProgram): { readonly name: string; readonly file: string; readonly sha256: string } => ({ name: p.name, file: p.file, sha256: sha256(wholeText(p)) })

/** The call as it is asked, without a result. */
type Asked = { readonly op: "build"; readonly workspace: string; readonly targets: readonly string[] } | { readonly op: "elaborate" | "inspect"; readonly workspace: string; readonly program: ReturnType<typeof programKey> } | { readonly op: "version"; readonly workspace: string }

const sameAsked = (a: Asked, c: RecordedCall): boolean => {
  if (a.op !== c.op || a.workspace !== c.workspace) return false
  if (a.op === "build" && c.op === "build") return a.targets.length === c.targets.length && a.targets.every((t, i) => t === c.targets[i])
  if ((a.op === "elaborate" || a.op === "inspect") && (c.op === "elaborate" || c.op === "inspect")) return a.program.name === c.program.name && a.program.file === c.program.file && a.program.sha256 === c.program.sha256
  return true
}

/** Replays `s.calls` in order; any call whose op, workspace, targets or program
 * sha256 differs, or any call past the end, throws `UnrecordedLeanCall`. Never
 * runs a process, never fabricates. `dir` is the directory the scenario was
 * materialized in; `options.repo` defaults to this repository. */
export function recordedToolchain(s: LeanScenario, dir: string, options: { readonly repo?: string } = {}): LeanToolchain {
  const repo = options.repo ?? defaultRepo()
  let next = 0
  const take = (asked: Asked): RecordedCall => {
    const index = next
    const call = s.calls[index] ?? null
    if (call === null || !sameAsked(asked, call)) throw new UnrecordedLeanCall(s.name, index, call, asked)
    next += 1
    return call
  }
  const build: LeanToolchain["build"] = (workspace, targets) => {
    const call = take({ op: "build", workspace: recordedWorkspace(workspace, dir, repo), targets })
    return (call as Extract<RecordedCall, { op: "build" }>).result
  }
  return {
    id: `recorded:${s.name}`,
    build,
    buildAsync: async (workspace, targets) => build(workspace, targets),
    // Nothing runs, so nothing has to be shut off.
    openWall: () => ({ start: (path, args) => ({ path, args, env: {} }), rules: "", close() {} }),
    elaborate(workspace, program) {
      const call = take({ op: "elaborate", workspace: recordedWorkspace(workspace, dir, repo), program: programKey(program) })
      return (call as Extract<RecordedCall, { op: "elaborate" }>).result
    },
    inspect(workspace, program) {
      const call = take({ op: "inspect", workspace: recordedWorkspace(workspace, dir, repo), program: programKey(program) })
      return (call as Extract<RecordedCall, { op: "inspect" }>).result
    },
    version(workspace) {
      const call = take({ op: "version", workspace: recordedWorkspace(workspace, dir, repo) })
      return (call as Extract<RecordedCall, { op: "version" }>).result
    },
  }
}

interface Tap {
  /** Runs `inner`'s operation and hands the call, as recorded, to `seen`. */
  readonly toolchain: LeanToolchain
}

/** Wraps `inner` so that every call is passed, in the recorded form, to `seen`. */
function tap(inner: LeanToolchain, id: string, dir: string, repo: string, seen: (call: RecordedCall) => void): Tap {
  /** Whether `file` is of the scenario: from `workspace`, or from the one that it is in (the proofs have a workspace in the generated one). */
  const own = (workspace: string, file: string): boolean =>
    statSync(join(workspace, file), { throwIfNoEntry: false }) !== undefined || (resolve(workspace).startsWith(`${resolve(dir)}/`) && own(join(workspace, ".."), file))
  const normalization = (op: "build" | "elaborate" | "inspect", workspace: string): Parameters<typeof normalizeRun>[1] => ({ dir, repo, sortDiagnostics: op === "build", ownFile: (file) => own(workspace, file) })
  const run = (r: LeanRun, op: "build" | "elaborate", workspace: string): LeanRun => normalizeRun(r, normalization(op, workspace))
  return {
    toolchain: {
      id,
      build(workspace, targets) {
        const w = recordedWorkspace(workspace, dir, repo)
        const result = inner.build(workspace, targets)
        seen({ op: "build", workspace: w, targets: [...targets], result: run(result, "build", workspace) })
        return result
      },
      ...(inner.buildAsync === undefined ? {} : {
        async buildAsync(workspace, targets, options) {
          const w = recordedWorkspace(workspace, dir, repo)
          const result = await inner.buildAsync!(workspace, targets, options)
          seen({ op: "build", workspace: w, targets: [...targets], result: run(result, "build", workspace) })
          return result
        },
      }),
      ...(inner.openWall === undefined ? {} : { openWall: (workspace) => inner.openWall!(workspace) }),
      ...(inner.ownLibrary === undefined ? {} : { ownLibrary: (repository, options) => inner.ownLibrary!(repository, options) }),
      ...(inner.carrier === undefined ? {} : { carrier: (repository, options) => inner.carrier!(repository, options) }),
      elaborate(workspace, program) {
        const w = recordedWorkspace(workspace, dir, repo)
        const result = inner.elaborate(workspace, program)
        seen({ op: "elaborate", workspace: w, program: programKey(program), result: run(result, "elaborate", workspace) })
        return result
      },
      inspect(workspace, program, options) {
        const w = recordedWorkspace(workspace, dir, repo)
        const result = inner.inspect(workspace, program, options)
        seen({ op: "inspect", workspace: w, program: programKey(program), result: normalizeInspection(result, normalization("inspect", workspace)) })
        return result
      },
      version(workspace) {
        const w = recordedWorkspace(workspace, dir, repo)
        const result = inner.version(workspace)
        seen({ op: "version", workspace: w, result })
        return result
      },
    },
  }
}

/** Delegates to `inner` and records every call (results normalized, calls in the order made). */
export function recordingToolchain(inner: LeanToolchain, dir: string, options: { readonly repo: string }): LeanToolchain & { readonly calls: readonly RecordedCall[] } {
  const calls: RecordedCall[] = []
  const t = tap(inner, `recording:${inner.id}`, dir, options.repo, (c) => calls.push(c))
  return { ...t.toolchain, calls }
}

/** The first field at which two JSON values differ, as `path: recorded X, real Y`; `null` when equal. */
export function firstDifference(recorded: unknown, real: unknown, path = ""): string | null {
  if (recorded === real) return null
  const shown = (v: unknown): string => {
    const text = JSON.stringify(v)
    return text === undefined ? "undefined" : text.length > 200 ? `${text.slice(0, 200)}…` : text
  }
  if (Array.isArray(recorded) && Array.isArray(real)) {
    const n = Math.max(recorded.length, real.length)
    for (let i = 0; i < n; i += 1) {
      if (i >= recorded.length) return `${path}[${i}]: recorded nothing, real ${shown(real[i])}`
      if (i >= real.length) return `${path}[${i}]: recorded ${shown(recorded[i])}, real nothing`
      const d = firstDifference(recorded[i], real[i], `${path}[${i}]`)
      if (d !== null) return d
    }
    return null
  }
  if (typeof recorded === "object" && recorded !== null && typeof real === "object" && real !== null && !Array.isArray(recorded) && !Array.isArray(real)) {
    const a = recorded as Record<string, unknown>
    const b = real as Record<string, unknown>
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) {
      const d = firstDifference(a[k], b[k], path === "" ? k : `${path}.${k}`)
      if (d !== null) return d
    }
    return null
  }
  return `${path === "" ? "value" : path}: recorded ${shown(recorded)}, real ${shown(real)}`
}

/** Delegates to `inner` and compares each call with `s.calls[i]` (same op, arguments and program; normalized result equal);
 * collects every difference. `differences()` lists them: one per call (the first differing field), plus one when the driver
 * made fewer calls than the scenario holds. */
export function checkingToolchain(inner: LeanToolchain, s: LeanScenario, dir: string, options: { readonly repo: string }): LeanToolchain & { differences(): readonly string[] } {
  const found: string[] = []
  let index = 0
  const t = tap(inner, `checking:${inner.id}`, dir, options.repo, (actual) => {
    const i = index
    index += 1
    const recorded = s.calls[i]
    if (recorded === undefined) {
      found.push(`${s.name}: call #${i} (${actual.op}): the scenario records no such call`)
      return
    }
    const d = firstDifference(recorded, actual)
    if (d !== null) found.push(`${s.name}: call #${i} (${actual.op}): ${d}`)
  })
  return {
    ...t.toolchain,
    differences() {
      const missing = index < s.calls.length ? [`${s.name}: the driver made ${index} call(s), the scenario records ${s.calls.length}`] : []
      return [...found, ...missing]
    },
  }
}

/** The libraries of the repository that the scenarios read. */
export const LIBRARIES: readonly string[] = ["TsLean", "TsLeanCorpus"]

/** Are the libraries of the repository built from their sources as they are now? The scenarios are recorded side by side, and each
 * would build what is missing into the one folder of the repository, or record the answers of an older library (T-P6-473). */
export const libraryIsBuilt = (tc: Pick<LeanToolchain, "build">, repo: string): boolean => tc.build(repo, ["--no-build", ...LIBRARIES]).exit === 0

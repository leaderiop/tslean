import { createHash } from "node:crypto"
import { mkdirSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, isAbsolute, join, resolve } from "node:path"
import type { LeanDiagnostic, LeanInspection, LeanRun } from "./toolchain.ts"

/** Recorded Lean scenarios (T-PIPE-03, D-07 Decision 6): the self-contained
 * recording format `tsl-lean-scenario/0`, behind `recordedToolchain`
 * (`recorded.ts`) and re-derived from the real toolchain by
 * `scripts/lean-scenarios.mjs --check` (check step 81).
 *
 * A scenario holds the files of a scratch workspace (the repository path is
 * spelled `{{repo}}`), the driver that runs a fixed sequence of toolchain
 * operations on it, and every call the driver made with the toolchain's
 * normalized answer. Paths never appear absolute: the scenario directory is
 * `.` and the repository is `{{repo}}`. */

export const SCENARIO_FORMAT = "tsl-lean-scenario/0"

/** The scenario directory, in a recorded call's `workspace`. A directory inside it is spelled `workspace`-relative: `workspace`, `a/b`. */
export const SCENARIO_DIR = "."
/** The repository, in a recorded call's `workspace` and in `files`. */
export const REPO_TOKEN = "{{repo}}"

export type RecordedCall =
  | { readonly op: "build"; readonly workspace: string; readonly targets: readonly string[]; readonly result: LeanRun }
  | { readonly op: "elaborate"; readonly workspace: string; readonly program: { readonly name: string; readonly file: string; readonly sha256: string }; readonly result: LeanRun }
  | { readonly op: "inspect"; readonly workspace: string; readonly program: { readonly name: string; readonly file: string; readonly sha256: string }; readonly result: LeanInspection }
  | { readonly op: "version"; readonly workspace: string; readonly result: string }

export interface LeanScenario {
  readonly format: typeof SCENARIO_FORMAT
  /** = the file stem of `<name>.scenario.json`. */
  readonly name: string
  readonly description: string
  /** A key of the fixtures' `DRIVERS`. */
  readonly driver: string
  /** The driver's JSON arguments. */
  readonly args: unknown
  /** The repository's `lean-toolchain` text when recorded. */
  readonly toolchain: string
  /** Every file of the scratch workspace (no `.lake`), `/`-relative; the repository path is `{{repo}}`. */
  readonly files: Readonly<Record<string, string>>
  /** In call order. */
  readonly calls: readonly RecordedCall[]
}

/** A call no recording holds: a different op, workspace, target list or
 * program, or a call past the end. Never answered, never fabricated. */
export class UnrecordedLeanCall extends Error {
  readonly index: number
  /** The recorded call at `index`, `null` past the end. */
  readonly expected: RecordedCall | null
  /** What was asked, in the recorded form (workspace as `.` / `{{repo}}`, program as its sha256). */
  readonly actual: unknown
  constructor(scenario: string, index: number, expected: RecordedCall | null, actual: unknown) {
    super(
      `scenario ${scenario}: the call #${index} is not recorded: asked ${JSON.stringify(actual)}, ${expected === null ? "the recording has no such call" : `recorded ${JSON.stringify({ ...expected, result: undefined })}`}; ` +
        "re-record with: node scripts/lean-scenarios.mjs --write " + scenario,
    )
    this.name = "UnrecordedLeanCall"
    this.index = index
    this.expected = expected
    this.actual = actual
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

function exact(value: unknown, keys: readonly string[], where: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${where}: expected an object`)
  for (const key of Object.keys(value)) if (!keys.includes(key)) throw new Error(`${where}: unknown key ${JSON.stringify(key)}`)
  for (const key of keys) if (!(key in value)) throw new Error(`${where}: missing key ${JSON.stringify(key)}`)
  return value
}

const str = (v: unknown, where: string): string => {
  if (typeof v !== "string") throw new Error(`${where}: expected a string`)
  return v
}
const int = (v: unknown, where: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new Error(`${where}: expected an integer`)
  return v
}
const strings = (v: unknown, where: string): string[] => {
  if (!Array.isArray(v)) throw new Error(`${where}: expected an array`)
  return v.map((x, i) => str(x, `${where}[${i}]`))
}

function decodeDiagnostic(v: unknown, where: string): LeanDiagnostic {
  const named = isRecord(v) && "name" in v
  const o = exact(v, ["file", "line", "column", "severity", ...(named ? ["name"] : []), "message"], where)
  const severity = str(o.severity, `${where}.severity`)
  if (severity !== "error" && severity !== "warning" && severity !== "info") throw new Error(`${where}.severity: expected error | warning | info`)
  return { file: str(o.file, `${where}.file`), line: int(o.line, `${where}.line`), column: int(o.column, `${where}.column`), severity, ...(named ? { name: str(o.name, `${where}.name`) } : {}), message: str(o.message, `${where}.message`) }
}

function decodeInspection(v: unknown, where: string): LeanInspection {
  if (!isRecord(v)) throw new Error(`${where}: expected an object`)
  const { report, ...run } = v
  return { ...decodeRun(run, where), report: report === null ? null : strings(report, `${where}.report`) }
}

function decodeRun(v: unknown, where: string): LeanRun {
  const o = exact(v, ["exit", "diagnostics", "lines"], where)
  if (!Array.isArray(o.diagnostics)) throw new Error(`${where}.diagnostics: expected an array`)
  return { exit: int(o.exit, `${where}.exit`), diagnostics: o.diagnostics.map((d, i) => decodeDiagnostic(d, `${where}.diagnostics[${i}]`)), lines: strings(o.lines, `${where}.lines`) }
}

/** `.`, `{{repo}}`, or a `/`-separated directory inside the scenario directory (`workspace`, `a/b`; no `..`, never absolute). */
function decodeWorkspace(v: unknown, where: string): string {
  const w = str(v, where)
  if (w === SCENARIO_DIR || w === REPO_TOKEN) return w
  const parts = w.split("/")
  if (w === "" || isAbsolute(w) || w.includes("\\") || parts.some((p) => p === "" || p === "." || p === "..") || w.includes("{{")) {
    throw new Error(`${where}: expected ".", "{{repo}}" or a directory inside the scenario, got ${JSON.stringify(w)} (never an absolute path)`)
  }
  return w
}

function decodeCall(v: unknown, where: string): RecordedCall {
  if (!isRecord(v)) throw new Error(`${where}: expected an object`)
  switch (v.op) {
    case "build": {
      const o = exact(v, ["op", "workspace", "targets", "result"], where)
      return { op: "build", workspace: decodeWorkspace(o.workspace, `${where}.workspace`), targets: strings(o.targets, `${where}.targets`), result: decodeRun(o.result, `${where}.result`) }
    }
    case "elaborate":
    case "inspect": {
      const o = exact(v, ["op", "workspace", "program", "result"], where)
      const p = exact(o.program, ["name", "file", "sha256"], `${where}.program`)
      const sha256 = str(p.sha256, `${where}.program.sha256`)
      if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`${where}.program.sha256: expected 64 lowercase hex digits`)
      const call = { workspace: decodeWorkspace(o.workspace, `${where}.workspace`), program: { name: str(p.name, `${where}.program.name`), file: str(p.file, `${where}.program.file`), sha256 } }
      if (v.op === "inspect") return { op: "inspect", ...call, result: decodeInspection(o.result, `${where}.result`) }
      return { op: "elaborate", ...call, result: decodeRun(o.result, `${where}.result`) }
    }
    case "version": {
      const o = exact(v, ["op", "workspace", "result"], where)
      return { op: "version", workspace: decodeWorkspace(o.workspace, `${where}.workspace`), result: str(o.result, `${where}.result`) }
    }
    default:
      throw new Error(`${where}.op: expected build | elaborate | inspect | version, got ${JSON.stringify(v.op)}`)
  }
}

/** A scenario file's relative path is `/`-separated, inside the scenario directory, and not `.lake`. */
function checkFilePath(path: string): void {
  const parts = path.split("/")
  if (path === "" || isAbsolute(path) || path.includes("\\") || parts.some((p) => p === "" || p === "." || p === "..")) throw new Error(`files: ${JSON.stringify(path)} is not a relative path inside the scenario directory`)
  if (parts[0] === ".lake") throw new Error(`files: ${JSON.stringify(path)} is a build artifact (.lake is not part of a scenario)`)
}

/** Strict: the format is checked and an unknown or missing key at any level is refused. */
export function decodeScenario(json: string): LeanScenario {
  const value: unknown = JSON.parse(json)
  const o = exact(value, ["format", "name", "description", "driver", "args", "toolchain", "files", "calls"], "scenario")
  if (o.format !== SCENARIO_FORMAT) throw new Error(`scenario.format: expected ${JSON.stringify(SCENARIO_FORMAT)}, got ${JSON.stringify(o.format)}`)
  if (!isRecord(o.files)) throw new Error("scenario.files: expected an object")
  const files: Record<string, string> = {}
  for (const [path, text] of Object.entries(o.files)) {
    checkFilePath(path)
    files[path] = str(text, `scenario.files[${JSON.stringify(path)}]`)
  }
  if (!Array.isArray(o.calls)) throw new Error("scenario.calls: expected an array")
  return {
    format: SCENARIO_FORMAT,
    name: str(o.name, "scenario.name"),
    description: str(o.description, "scenario.description"),
    driver: str(o.driver, "scenario.driver"),
    args: o.args,
    toolchain: str(o.toolchain, "scenario.toolchain"),
    files,
    calls: o.calls.map((c, i) => decodeCall(c, `scenario.calls[${i}]`)),
  }
}

/** Canonical JSON: keys of `files` sorted, every other object in the field order of the format, two-space indent, one trailing newline. */
export function encodeScenario(s: LeanScenario): string {
  const run = (r: LeanRun): unknown => ({
    exit: r.exit,
    diagnostics: r.diagnostics.map((d) => ({ file: d.file, line: d.line, column: d.column, severity: d.severity, ...(d.name === undefined ? {} : { name: d.name }), message: d.message })),
    lines: [...r.lines],
  })
  const call = (c: RecordedCall): unknown => {
    switch (c.op) {
      case "build":
        return { op: c.op, workspace: c.workspace, targets: [...c.targets], result: run(c.result) }
      case "elaborate":
        return { op: c.op, workspace: c.workspace, program: { name: c.program.name, file: c.program.file, sha256: c.program.sha256 }, result: run(c.result) }
      case "inspect":
        return { op: c.op, workspace: c.workspace, program: { name: c.program.name, file: c.program.file, sha256: c.program.sha256 }, result: { ...(run(c.result) as object), report: c.result.report === null ? null : [...c.result.report] } }
      case "version":
        return { op: c.op, workspace: c.workspace, result: c.result }
    }
  }
  const files: Record<string, string> = {}
  for (const path of Object.keys(s.files).sort()) files[path] = s.files[path]!
  const doc = { format: s.format, name: s.name, description: s.description, driver: s.driver, args: s.args, toolchain: s.toolchain, files, calls: s.calls.map(call) }
  return `${JSON.stringify(doc, null, 2)}\n`
}

/** Writes `files` into `dir` with `{{repo}}` → `options.repo`; returns `dir`. */
export function materializeScenario(s: LeanScenario, dir: string, options: { readonly repo: string }): string {
  mkdirSync(dir, { recursive: true })
  for (const [path, text] of Object.entries(s.files)) {
    checkFilePath(path)
    const file = join(dir, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text.split(REPO_TOKEN).join(options.repo), "utf8")
  }
  return dir
}

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

const realOrSelf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** The spellings of an absolute path the toolchain may print (as given, resolved, symlinks resolved), longest first. */
function spellings(path: string): string[] {
  const forms = new Set<string>([path, resolve(path), realOrSelf(path)].map((p) => p.replace(/\/+$/, "")))
  return [...forms].filter((p) => p !== "").sort((a, b) => b.length - a.length)
}

/** `dir` / `repo` (and their symlink-resolved spellings) → `.` / `{{repo}}`, the toolchain's directory → `{{sysroot}}`, and the counters of the environment's size (`replayMs`, `declarations`, `modules`, `checked`, `replayed`, `skipped`) → 0, in `text`: they change whenever any module of the repository does, not when the answer does. */
export function normalizeText(text: string, options: { readonly dir: string; readonly repo: string }): string {
  let out = text
  // The longer of the two first: the scenario directory may sit inside the repository.
  const targets: [string, string][] = [...spellings(options.dir).map((p): [string, string] => [p, SCENARIO_DIR]), ...spellings(options.repo).map((p): [string, string] => [p, REPO_TOKEN])]
  targets.sort((a, b) => b[0].length - a[0].length)
  for (const [from, to] of targets) out = out.split(`${from}/`).join(to === SCENARIO_DIR ? "./" : `${to}/`).split(from).join(to)
  // The toolchain's own directory (`~/.elan/toolchains/leanprover--lean4---v4.34.0`) is the machine's, not the answer's.
  return out.replace(/[^\s'"]*\/toolchains\/[\w.-]+/g, "{{sysroot}}").replace(/"(replayMs|declarations|modules|checked|replayed|skipped)":\d+/g, '"$1":0')
}

/** Lake's progress (`✔ [3/7] Built X`, `✖ [4/7] Building Y`, `⚠ …`, `trace: …`) and its summary line. The job counts and the set of jobs
 * depend on the cache, not on the answer. */
const NOISE = /^(?:[✔✖⚠] \[\d+\/\d+\] |trace: |Build completed successfully)/u

/** The kernel audit's `TSL_AUDIT_SUMMARY` line lists every module outside the toolchain the library imports, the repository's
 * (`TsLean.*`, `TsLeanCorpus.*`) included: a new repository module would change every recording. Keep the modules the scenario
 * owns (their `<A/B>.lean` exists in the workspace); a missing scenario module still differs. Without \`own\`, unchanged. */
function ownModulesOnly(line: string, own: ((file: string) => boolean) | undefined): string {
  const marker = "TSL_AUDIT_SUMMARY "
  const at = line.indexOf(marker)
  if (own === undefined || at < 0) return line
  try {
    const summary = JSON.parse(line.slice(at + marker.length)) as Record<string, unknown>
    if (!Array.isArray(summary.moduleNames)) return line
    const kept = summary.moduleNames.filter((m): m is string => typeof m === "string" && own(`${m.split(".").join("/")}.lean`))
    return `${line.slice(0, at + marker.length)}${JSON.stringify({ ...summary, moduleNames: kept })}`
  } catch {
    return line
  }
}

const compareDiagnostics = (a: LeanDiagnostic, b: LeanDiagnostic): number =>
  a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || a.column - b.column || (a.severity < b.severity ? -1 : a.severity > b.severity ? 1 : a.message < b.message ? -1 : a.message > b.message ? 1 : 0)

/** The comparison form of a run (used by `--check` and when recording): see the module header.
 * `sortDiagnostics` (default true): lake builds in parallel, so the order of diagnostics across modules is not semantic;
 * a single `lean` process (`elaborate`, `inspect`) is deterministic, so
 * `recordingToolchain` and `checkingToolchain` pass `false` for it. `ownFile` (when given) says which workspace-relative
 * `.lean` files the scenario owns: warnings and infos located in any other `.lean` file are dropped. */
export function normalizeRun(run: LeanRun, options: { readonly dir: string; readonly repo: string; readonly sortDiagnostics?: boolean; readonly ownFile?: (file: string) => boolean }): LeanRun {
  const own = options.ownFile
  // `lake build` replays the warnings of the dependency modules it finds up to date (`lean/TsLean/Fixpoint.lean:89:39: warning`):
  // they belong to the repository's sources, not to the scenario, so they are not part of the answer.
  const kept = run.diagnostics.filter((d) => own === undefined || d.severity === "error" || d.file.startsWith("<") || !d.file.endsWith(".lean") || own(d.file))
  const diagnostics = kept.map((d) => ({ ...d, file: normalizeText(d.file, options), message: normalizeText(d.message, options) }))
  if (options.sortDiagnostics !== false) diagnostics.sort(compareDiagnostics)
  const lines = run.lines.filter((l) => !NOISE.test(l)).map((l) => normalizeText(l, options))
  return { exit: run.exit, diagnostics, lines }
}

/** The calls whose answer is none of Lean about the scenario, each with why (T-P6-473): lake or lean ended with another code than
 * 0 or 1, or did not find a file that the build of the repository's own library makes. Such a recording would make a run on an
 * unbuilt or half built library the expected one. */
export function noAnswers(calls: readonly RecordedCall[]): string[] {
  const made = `${REPO_TOKEN}/.lake/`
  return calls.flatMap((call, i) => {
    if (call.op === "version") return []
    const { exit, diagnostics, lines } = call.result
    if (exit !== 0 && exit !== 1) return [`call #${i} (${call.op}) ended with exit code ${exit}`]
    const text = [...diagnostics.flatMap((d) => [d.file, d.message]), ...lines].find((t) => t.includes(made))
    return text === undefined ? [] : [`call #${i} (${call.op}) speaks of the build of the repository's library: ${text.trim()}`]
  })
}

/** {@link normalizeRun} of an inspection, its report included. */
export function normalizeInspection(run: LeanInspection, options: Parameters<typeof normalizeRun>[1]): LeanInspection {
  return { ...normalizeRun(run, options), report: run.report === null ? null : run.report.map((l) => normalizeText(ownModulesOnly(l, options.ownFile), options)) }
}

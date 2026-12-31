import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { isAbsolute, join, resolve } from "node:path"
import { readLakefile } from "../../../cli/src/lean/start.ts"
import type { LeanRun } from "../../../cli/src/lean/start.ts"
// @ts-expect-error -- a plain ES module of the scripts, with no declaration file
import { counts, mark, newRun, unmark } from "../../../../scripts/lib/marks.mjs"
// @ts-expect-error -- the same
import { timeOfFiles } from "../../../../scripts/lib/file-time.mjs"

// The Node functions of this file that the workspace's small ambient stubs do not declare.
declare module "node:fs" {
  export function renameSync(from: string, to: string): void
  export function utimesSync(path: string, atime: Date, mtime: Date): void
  export function statSync(path: string, options: { readonly throwIfNoEntry: false }): { readonly mtimeMs: number; readonly ctimeMs: number; readonly size: number; isFile(): boolean; isDirectory(): boolean } | undefined
}
declare module "node:path" {
  export function isAbsolute(path: string): boolean
}

/**
 * The recorded results of Lean probes (T-P6-114). Read only by `lean()` of `lean-probe.ts`: `ts-lean verify`, the audit,
 * the oracle and every check-step run Lean.
 *
 * An elaboration is a function of the probe text, the compiler and the modules it imports. {@link probeKey} hashes the
 * content of all of them (never a path of the worktree, never a time), so a result recorded in one worktree answers in
 * another. When something the result could depend on is not in the key, there is no key, and Lean runs:
 *
 * - an import that is not a module of the toolchain or in the import closure of what the probe builds: its `.olean` may
 *   be older than its source;
 * - a text or an imported file that can run code with effects while it elaborates (`#eval`, `include_str`, `elab`, …):
 *   it could read a file, the clock or the environment. A caller that wants values gives them as terms ({@link printsText});
 * - a text or an imported file that asks the SAT solver (`bv_decide`, …), whose time limit makes the answer depend on the load;
 * - a workspace whose lakefile is not the plain form read here.
 *
 * An answer in which Lean stops at a limit that it counts is kept only for a test that says it expects one ({@link atLimit}).
 *
 * With `TSL_LEAN_PROBE_CACHE=again`, which a run that reuses nothing sets (`scripts/lib/test-reuse.mjs`, T-P6-589), Lean runs, and its answer must be
 * the one that is kept. From before Lean runs until then a mark (`scripts/lib/marks.mjs`) says that what is kept does not count, so it does not
 * either when the run is ended. An answer that was not given again turns the whole store off ({@link refuteRecorded}).
 *
 * `TSL_LEAN_PROBE_CACHE=off` turns it off; it is always off on GitHub Actions and under `TSL_CHECK_PROFILE=local`.
 * Deleting the directory (`${XDG_CACHE_HOME:-~/.cache}/tslean/lean-probe`) is always safe.
 */
export const LEAN_PROBE_CACHE_ENV = "TSL_LEAN_PROBE_CACHE"

/** The clock that nothing moves; the stubs of the workspace do not declare it. */
declare const performance: { readonly timeOrigin: number; now(): number }

type Env = Readonly<Record<string, string | undefined>>

const isThere = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

/** Where results are kept, or `null` when none may be read or written. */
export function probeCacheDirectory(env: Env = process.env): string | null {
  const mode = env[LEAN_PROBE_CACHE_ENV] ?? ""
  if (mode !== "" && mode !== "off" && mode !== "again") throw new Error(`${LEAN_PROBE_CACHE_ENV} must be "off", "again" or unset, got "${mode}"`)
  if (mode === "off" || env.GITHUB_ACTIONS === "true" || env.TSL_CHECK_PROFILE === "local") return null
  const xdg = env.XDG_CACHE_HOME ?? ""
  const home = env.HOME ?? ""
  // The XDG specification: a relative path is ignored.
  const dir = isAbsolute(xdg) ? join(xdg, "tslean", "lean-probe") : isAbsolute(home) ? join(home, ".cache", "tslean", "lean-probe") : null
  return dir === null || isThere(join(dir, OFF)) ? null : dir
}

/** Is Lean asked although an answer is kept? */
export const asksAgain = (env: Env = process.env): boolean => env[LEAN_PROBE_CACHE_ENV] === "again"

/** While this file is there no answer is taken or kept. `node scripts/test-record.mjs on` removes it, and the answers with it. */
const OFF = "OFF"
/** Inside the directory: what a test reads there is no input of its own (`toolFolders` of scripts/lib/test-record.mjs). */
const marksOf = (dir: string): string => join(dir, "marks")

/** Now, as the kernel gives it to a new file, in ms. A lone record run moves `Date` by 1000 days (`scripts/lib/test-record-clock.mjs`) and shares this store: on
 * 2026-12-31 a third of the answers said that they began in 2029, and no mark could end them (T-P6-763). */
export function timeNow(): number {
  const now = timeOfFiles(tmpdir()) as number | null
  if (now === null) throw new Error(`there is no folder for temporary files: ${tmpdir()}`)
  return now
}

/** Says that no answer to `key` counts that was asked for until now, and gives what takes that back. */
export function markRecorded(dir: string, key: string): () => void {
  const run = newRun()
  try {
    // Rounded up, and the beginning of an answer down: in the same millisecond the mark ends it.
    mark(marksOf(dir), key, run, Math.ceil(timeNow()))
  } catch (error) {
    // A directory that cannot be written keeps nothing. But an answer that is there would go on counting.
    if (isThere(entryPath(dir, key))) throw error
  }
  return () => unmark(marksOf(dir), key, run)
}

/** Turns the store off for the machine: Lean did not give the answer again that is kept under `key`. */
export function refuteRecorded(dir: string, key: string, name: string, kept: RecordedOutcome, now: RecordedOutcome): string {
  const line = ({ status, output }: RecordedOutcome): string => `exit ${status}, ${JSON.stringify(output.slice(0, 200))}`
  const why = `the kept answer ${key} of Lean to ${name} was ${line(kept)}, now it is ${line(now)}`
  writeFileSync(join(dir, OFF), JSON.stringify({ at: new Date().toISOString(), why }))
  return why
}

const sha256 = (data: string): string => createHash("sha256").update(data).digest("hex")

const readOrNull = (path: string): string | null => {
  try {
    return readFileSync(path, "utf8")
  } catch (error) {
    if ((error as { readonly code?: string }).code === "ENOENT") return null
    throw error
  }
}

/** What a probe asks. */
export interface ProbeRequest {
  readonly workspace: string
  readonly name: string
  readonly text: string
  /** The terms whose values the run prints, after the text ({@link printsText}). */
  readonly prints?: readonly string[]
  readonly buildTargets: readonly string[]
  readonly buildTimeoutMs: number
  readonly runTimeoutMs: number
  /** What the compiler that would run says it is (`lake env lean --version` in the workspace): release, platform, commit. */
  readonly version: string
}

export type ProbeKey = { readonly key: string } | { readonly uncached: string }

/** Thrown inside {@link probeKey}: something the result could depend on is not known. */
class Unknown extends Error {}

/** The modules a Lean file imports. Only white space, comments and imports come before the first command, and a comment
 * Lean would not accept there is skipped too, so nothing Lean imports is missing. */
function importsOf(text: string, where: string): string[] {
  const modules: string[] = []
  let at = 0
  const word = (): string => {
    for (;;) {
      while (at < text.length && /\s/.test(text[at]!)) at += 1
      if (text.startsWith("--", at)) {
        const end = text.indexOf("\n", at)
        at = end === -1 ? text.length : end
      } else if (text.startsWith("/-", at)) {
        let depth = 0
        do {
          if (text.startsWith("/-", at)) {
            depth += 1
            at += 2
          } else if (text.startsWith("-/", at)) {
            depth -= 1
            at += 2
          } else at += 1
        } while (depth > 0 && at < text.length)
      } else break
    }
    const start = at
    while (at < text.length && !/\s/.test(text[at]!)) at += 1
    return text.slice(start, at)
  }
  for (;;) {
    const token = word()
    if (token === "module" || token === "prelude" || token === "public" || token === "meta") continue
    if (token !== "import") return modules
    let name = word()
    if (name === "all") name = word()
    if (!/^[A-Za-z_][\w']*(?:\.[A-Za-z_][\w']*)*$/.test(name)) throw new Unknown(`${where}: the import ${JSON.stringify(name)} is not a plain module name`)
    modules.push(name)
  }
}

/** The libraries of the toolchain: their content is the compiler's version. */
const TOOLCHAIN_ROOTS = new Set(["Init", "Std", "Lean", "Lake"])

/** Text that can run code with effects during elaboration, that defines an elaborator, which can, or that prints times. */
const RUNS_CODE =
  /#eval|#time|\bprofiler\b|(?:@|\battribute\s*)\[[^\]]*\bextern\b|\b(?:include_str|include_bytes|run_cmd|run_elab|run_meta|run_tac|by_elab|initialize|builtin_initialize|elab|elab_rules|d?simproc(?:_decl)?|command_elab|term_elab|Elab|Meta)\b|\b\w*(?:Elab|Tactic|Meta|Core|Simp|Command|Term)M\b|\bunsafe(?:Base|E)?IO\b/

/** The tactics that wait for the SAT solver under a wall-clock limit (`sat.timeout`, 10 s): the same text passes on an idle
 * machine and is refused on a busy one. `bv_normalize` and `bv_omega` do not call it. */
const ASKS_SOLVER = /\bbv_(?:decide|check)\b/

const refuseUnsteady = (text: string, where: string): void => {
  const code = RUNS_CODE.exec(text)
  if (code !== null) throw new Unknown(`${where} can run code while it elaborates (${code[0]})`)
  const solver = ASKS_SOLVER.exec(text)
  if (solver !== null) throw new Unknown(`${where} asks a solver that has a time limit (${solver[0]})`)
}

/** What a term of type `String` could still do beside having a value, were it named: functions of the toolchain that print, wait or look at an address behind a
 * pure type, and code that the compiler runs in the place of a definition. */
const HIDES_EFFECT = /\b(?:dbg\w*|timeit|allocprof\w*|\w*[pP]tr(?:Addr|Eq)\w*|isExclusive\w*|csimp)\b|\[[^\]]*\bimplemented_by\b|\bunsafe\s+(?:def|abbrev|opaque|instance|inductive|structure)\b/
/** What could make the commands of {@link printsText} mean something else: a syntax of the text's own. */
const OWN_SYNTAX = /\b(?:macro|macro_rules|syntax|declare_syntax_cat|notation3?|infix[lr]?|prefix|postfix)\b/
/** An action, or a way to run one. A text whose values are printed has no use for it, in a string neither: `s!"{…}"` holds code. */
const NAMES_ACTION = /\b(?:unsafe|IO|BaseIO|EIO|ST|EST|Void|RealWorld|System|MonadEvalT?)\b/

/** What stands before a string of the emitted texts. The string is the argument of a function there, so its braces hold no code. */
const PLAIN_STRING = "(TsLean.JsString.ofUtf16 "

/** The text without what is inside a string, a quoted name (`«notation»`) or a comment, read from the start as Lean reads it: no command begins in there. All of
 * the text when one of its strings has a brace: in `s!"{…}"`, and in what else takes such a string, the braces hold code, which may have quotation marks of its
 * own, and a word before the string does not say for certain whether it is one. Only one after `PLAIN_STRING` is known to be plain. */
export function codeOf(text: string): string {
  const word = /[\p{L}\p{N}_!?']/u
  let out = ""
  let at = 0
  const skipTo = (end: number, what: string): void => {
    if (end < 0) throw new Unknown(`the probe has ${what} without an end`)
    out += " "
    at = end
  }
  while (at < text.length) {
    const rest = (n: number): string => text.slice(at, at + n)
    const begins = at === 0 || !word.test(text[at - 1]!)
    const raw = text[at] === "r" && begins ? /^r(#*)"/.exec(text.slice(at, at + 40)) : null
    if (rest(2) === "--") skipTo(text.indexOf("\n", at) < 0 ? text.length : text.indexOf("\n", at), "a comment")
    else if (rest(2) === "/-") {
      const mark = /\/-|-\//g
      let depth = 0
      let end = -1
      mark.lastIndex = at
      for (let m = mark.exec(text); m !== null; m = mark.exec(text)) {
        depth += m[0] === "/-" ? 1 : -1
        if (depth === 0) {
          end = mark.lastIndex
          break
        }
      }
      skipTo(end, "a comment")
    } else if (raw !== null) {
      const close = `"${raw[1]}`
      const end = text.indexOf(close, at + raw[0].length)
      skipTo(end < 0 ? end : end + close.length, "a string")
    } else if (text[at] === '"') {
      let end = at + 1
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1
      if (text.slice(at, end).includes("{") && !out.endsWith(PLAIN_STRING)) return text
      skipTo(end < text.length ? end + 1 : -1, "a string")
    } else if (text[at] === "«") skipTo(text.indexOf("»", at) + 1 || -1, "a quoted name")
    else if (text[at] === "'" && begins) {
      // A character, which may be a quotation mark; else a mark alone.
      const character = /^'(?:\\(?:x..|u....|[^xu])|[^\\'])'/su.exec(text.slice(at, at + 10))
      if (character === null) out += text[at++]
      else skipTo(at + character[0].length, "a character")
    } else out += text[at++]
  }
  return out
}

/** The commands that print the value of each term, one line of output for a term, in their order. They are written here and not by the caller, so what is run is
 * known: each term is a definition of type `String`, which Lean checks, and the one action is to print it. A term is one line. */
export function printsText(terms: readonly string[]): string {
  return terms.map((term, i) => {
    if (/[\r\n]/.test(term)) throw new Error(`a term to print is one line: ${term}`)
    return `def tslProbePrint_${i} : _root_.String := ${term}\n#eval (_root_.IO.println (α := _root_.String) _root_.tslProbePrint_${i} : _root_.IO _root_.Unit)\n`
  }).join("")
}

/** Throws when the values that a run prints could depend on more than the text, the modules and the compiler. */
function refuseUnsteadyPrints(terms: readonly string[], text: string, modules: ReadonlyMap<string, string>): void {
  if (terms.length === 0) return
  for (const term of terms) refuseUnsteady(term, "a term to print")
  for (const code of [text, ...terms]) {
    const action = NAMES_ACTION.exec(code)
    if (action !== null) throw new Unknown(`the probe prints values and names an action (${action[0]})`)
    const syntax = OWN_SYNTAX.exec(codeOf(code))
    if (syntax !== null) throw new Unknown(`the probe prints values and has a syntax of its own (${syntax[0]})`)
  }
  for (const [where, code] of [["the probe", text], ...terms.map((term) => ["a term to print", term] as const), ...modules] as const) {
    const hidden = HIDES_EFFECT.exec(code)
    if (hidden !== null) throw new Unknown(`${where} can hide an effect behind a value (${hidden[0]})`)
  }
}

/** The import closure of the build targets: every workspace module a build of them brings up to date, with its source. */
function closureOf(workspace: string, targets: readonly string[]): Map<string, string> {
  if (readOrNull(join(workspace, "lakefile.lean")) !== null) throw new Unknown("a lakefile.lean configures the workspace")
  const lakefile = readLakefile(workspace)
  if (lakefile.requires.length > 0 || lakefile.forbiddenKeys.length > 0) throw new Unknown("the lakefile requires packages or passes options")
  const closure = new Map<string, string>()
  const visit = (module: string, target: boolean): void => {
    if (closure.has(module)) return
    const file = `${module.split(".").join("/")}.lean`
    const sources = lakefile.srcDirs.map((dir) => readOrNull(join(workspace, dir, file))).filter((text) => text !== null)
    if (sources.length === 0 && !target && TOOLCHAIN_ROOTS.has(module.split(".")[0]!)) return
    if (sources.length !== 1) throw new Unknown(`the module ${module} has ${sources.length} sources in the workspace`)
    const text = sources[0]!
    refuseUnsteady(text, module)
    closure.set(module, text)
    for (const next of importsOf(text, module)) visit(next, false)
  }
  for (const target of targets) visit(target, true)
  return closure
}

/** The code between the compiler's output and the recorded text: this directory's two probe files, the marks, and the door of the Lean port
 * they use with all it loads. Not the whole port: every file read here is an input of each test that asks Lean (T-P6-415). */
export function harnessFiles(): readonly string[] {
  const port = new Set([resolve(import.meta.dirname, "../../../cli/src/lean/start.ts")])
  for (const file of port) {
    for (const [, types, next] of readFileSync(file, "utf8").matchAll(/^(?:import|export)( type)? [^"]*"(\.[^"]+)"/gm)) if (types === undefined) port.add(resolve(file, "..", next!))
  }
  return [...["lean-probe.ts", "lean-probe-cache.ts"].map((f) => join(import.meta.dirname, f)), ...["marks.mjs", "file-time.mjs"].map((f) => resolve(import.meta.dirname, "../../../../scripts/lib", f)), ...[...port].sort()]
}

/** The variables that change which compiler runs, what it finds, or how it runs. */
const COMPILER_ENV = /^(?:LEAN|LAKE|ELAN|LD_)/

/** The key of a probe: a hash of everything its result depends on, or why there is none (Lean must run). */
export function probeKey(request: ProbeRequest, env: Env = process.env, harness: readonly string[] = harnessFiles()): ProbeKey {
  const { workspace, text, prints = [], ...rest } = request
  try {
    const toolchain = readOrNull(join(workspace, "lean-toolchain"))
    if (toolchain === null) throw new Unknown("the workspace has no lean-toolchain")
    if (!request.version.startsWith("Lean (version ")) throw new Unknown("the compiler does not report a version")
    refuseUnsteady(text, "the probe")
    const closure = closureOf(workspace, request.buildTargets)
    refuseUnsteadyPrints(prints, text, closure)
    for (const module of importsOf(text, "the probe")) {
      if (!closure.has(module) && !TOOLCHAIN_ROOTS.has(module.split(".")[0]!)) throw new Unknown(`the probe imports ${module}, which its build targets do not build`)
    }
    return {
      key: sha256(JSON.stringify({
        ...rest,
        text: sha256(text),
        prints: sha256(printsText(prints)),
        toolchain,
        env: Object.entries(env).filter(([name]) => COMPILER_ENV.test(name)).sort(([a], [b]) => (a < b ? -1 : 1)),
        lakefile: readOrNull(join(workspace, "lakefile.toml")),
        manifest: readOrNull(join(workspace, "lake-manifest.json")),
        modules: [...closure].sort(([a], [b]) => (a < b ? -1 : 1)).map(([module, source]) => [module, sha256(source)]),
        harness: harness.map((path) => sha256(readFileSync(path, "utf8"))),
      })),
    }
  } catch (error) {
    // A file that cannot be read is unknown too; the run then says what is wrong.
    return { uncached: (error as Error).message }
  }
}

/** A crash, a failing machine, or a limit of time, stack or memory, which may print this and still exit 0 or 1. Lean's own
 * limits (heartbeats, `maxRecDepth`) are counted, not measured, and an answer at one is a verdict of the run that got it; {@link atLimit} says when it is kept. */
const NOT_A_VERDICT = /PANIC|uncaught exception|stack overflow|out of memory|no space left|cannot allocate|timed out|deep recursion (?:was )?detected|excessive memory consumption/i
const LEANS_LIMIT = /maximum number of heartbeats|maximum recursion depth/i
/** Does Lean stop at one of the limits that it counts? The count of one text is not quite the same in two runs: on 2026-12-31 one that takes 192,806 of 200,000
 * heartbeats was answered four times and refused once, and the refusal was kept. So only a test that expects the limit, which then is far away, may
 * have such an answer kept (T-P6-763). */
export const atLimit = (output: string): boolean => LEANS_LIMIT.test(output)
/** An error about the build products instead of the text: another process may be writing them. */
const ABOUT_FILES = /object file|\.olean|unknown module prefix|failed to (?:read|open)/i

/** Is this run the compiler's verdict on the text? Exit 0, or exit 1 with an error located in the probe file. A timeout,
 * a signal, to lake or to the lean it runs, and a failure to start never get here: the port throws (`LeanToolchainError`). */
export function isVerdict(run: LeanRun, name: string, workspace: string): boolean {
  const messages = [...run.lines, ...run.diagnostics.map((d) => d.message)]
  if (messages.some((m) => NOT_A_VERDICT.test(m) || m.includes(workspace))) return false
  if (run.exit === 0) return true
  const errors = run.diagnostics.filter((d) => d.severity === "error")
  return run.exit === 1 && errors.some((d) => d.file === `<${name}>/${name}.lean`) && !errors.some((d) => ABOUT_FILES.test(d.message)) && !run.lines.some((l) => l.startsWith("error"))
}

export interface RecordedOutcome {
  readonly status: number
  readonly output: string
}

const checksum = (key: string, outcome: RecordedOutcome, startedAt: number): string => sha256(JSON.stringify([key, outcome.status, outcome.output, startedAt]))

const entryPath = (dir: string, key: string): string => join(dir, `${key}.json`)

/** The recorded result, or `null`: none, a marked one, or an entry that is not exactly what {@link record} wrote for this key. */
export function readRecorded(dir: string, key: string): RecordedOutcome | null {
  const path = entryPath(dir, key)
  try {
    const { status, output, startedAt, sum } = JSON.parse(readFileSync(path, "utf8")) as { readonly status: number; readonly output: string; readonly startedAt: number; readonly sum: string }
    if (typeof status !== "number" || typeof output !== "string" || sum !== checksum(key, { status, output }, startedAt) || !counts(marksOf(dir), key, startedAt)) return null
    // It cannot have begun after its file was made: that time is of a moved clock, and no mark would end it.
    if (startedAt > statSync(path, { throwIfNoEntry: false })!.ctimeMs) return null
    try {
      // Not `Date`, see `timeNow`. This clock stands still while the machine sleeps, which is good enough for an order.
      const now = new Date(performance.timeOrigin + performance.now())
      utimesSync(path, now, now) // the size bound drops the least recently used first
    } catch {
      // another process dropped it, or the directory is read-only: the entry read is good
    }
    return { status, output }
  } catch {
    return null
  }
}

/** The size bound: `sweepEvery` writes of a process apart, the least recently used entries are dropped until both limits hold. */
export const PROBE_CACHE_LIMITS = { entries: 20_000, bytes: 256 * 1024 * 1024, sweepEvery: 100 }

let writes = 0

/** Keeps the result of a run that began at `startedAt`. Written beside its place and renamed, so a reader sees a whole entry or none. A directory that cannot
 * be written keeps nothing. */
export function record(dir: string, key: string, outcome: RecordedOutcome, startedAt: number, limits: typeof PROBE_CACHE_LIMITS = PROBE_CACHE_LIMITS): void {
  const temporary = join(dir, `${key}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`)
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(temporary, JSON.stringify({ status: outcome.status, output: outcome.output, startedAt, sum: checksum(key, outcome, startedAt) }))
    renameSync(temporary, entryPath(dir, key))
    if (writes++ % limits.sweepEvery === 0) sweep(dir, limits)
  } catch {
    try {
      rmSync(temporary, { force: true })
    } catch {
      // nothing was written: the directory is not one
    }
  }
}

/** The last use is the time that a reader gave the file, and never later than the kernel's own time of that change: a date in the future would keep an
 * answer for good. */
function sweep(dir: string, limits: typeof PROBE_CACHE_LIMITS): void {
  const files = readdirSync(dir)
    .map((name) => ({ path: join(dir, name), stat: statSync(join(dir, name), { throwIfNoEntry: false }) }))
    .flatMap(({ path, stat }) => (stat?.isFile() === true && path !== join(dir, OFF) ? [{ path, bytes: stat.size, used: Math.min(stat.mtimeMs, stat.ctimeMs) }] : []))
    .sort((a, b) => b.used - a.used)
  let bytes = 0
  for (const [index, file] of files.entries()) {
    bytes += file.bytes
    if (index >= limits.entries || bytes > limits.bytes) rmSync(file.path, { force: true })
  }
}

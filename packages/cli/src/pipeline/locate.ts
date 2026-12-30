import { readFileSync } from "node:fs"
import { join } from "node:path"
import { idModule, idName } from "@ts-lean/tsir"
import type { ModuleSourceMap, RefusedEntry, SourceMapEntry } from "@ts-lean/translate"
import type { LeanRun } from "../lean/index.ts"
import type { IntrospectedDecl } from "../lean/judge.ts"
import type { Location, ReportFailure } from "./steps.ts"
import { CORPUS } from "./layout.ts"
import { boundNames, isLabel, leanNames } from "./lean-names.ts"
import type { ProjectLayout } from "./layout.ts"

/** Where a Lean failure comes from in the TypeScript (T-P2-10, moved from
 * `commands/verify.ts` by T-PIPE-04): the source-map index, the located
 * failures of a build, and the path helpers the pipeline and the report
 * assembler share. */

/** A TypeScript file name (relative to the project) as the report names it. */
export const tsPath = (sourceRoot: string, file: string): string => (sourceRoot === "." || sourceRoot === "" ? file : `${sourceRoot}/${file}`)

export const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/* ---------------- path helpers ---------------- */

export const toPosix = (p: string): string => p.split("\\").join("/")

/** `to` relative to `from` (both absolute), `/`-separated; `""` when equal. */
export function relative(from: string, to: string): string {
  const a = toPosix(from).split("/").filter((x) => x !== "")
  const b = toPosix(to).split("/").filter((x) => x !== "")
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1
  return [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/")
}

export const fileExists = (path: string): boolean => {
  try {
    readFileSync(path, "utf8")
    return true
  } catch {
    return false
  }
}

/* ---------------- source mapping of failures ---------------- */

export interface SourceIndex {
  /** Lean module name → its source map. */
  readonly byModule: ReadonlyMap<string, ModuleSourceMap>
  /** Lean declaration name, by its parts ({@link partsOf}) → source-map entry: read by {@link namedExactly} and {@link entryOf}. */
  readonly byParts: ReadonlyMap<string, SourceMapEntry>
  /** TSIR id → source-map entry. */
  readonly byId: ReadonlyMap<string, SourceMapEntry>
  /** The types that the translator made and no declaration has, by the parts of their Lean names. */
  readonly made: ReadonlySet<string>
}

export function indexMaps(maps: readonly ModuleSourceMap[], leanModules: ReadonlyMap<string, string>): SourceIndex {
  const byModule = new Map<string, ModuleSourceMap>()
  const byParts = new Map<string, SourceMapEntry>()
  const byId = new Map<string, SourceMapEntry>()
  for (const m of maps) {
    byModule.set(leanModules.get(m.module)!, m)
    for (const e of m.entries) {
      byParts.set(partsOf(e.lean), e)
      byId.set(e.tsirId, e)
    }
  }
  return { byModule, byParts, byId, made: new Set(maps.flatMap((m) => m.made ?? []).map(partsOf)) }
}

const BETWEEN = "\0"

/** The parts of a Lean name without their quotation marks. A name has more than one spelling: the translator writes `«end»`, since Lean
 * keeps the word, and Lean prints `end`. */
const partsOf = (lean: string): string => [...lean.matchAll(/«([^»]*)»|[^.«]+/g)].map((part) => part[1] ?? part[0]).join(BETWEEN)

/** The source-map entry of exactly this Lean constant, however it is spelled. */
export const namedExactly = (index: SourceIndex, lean: string): SourceMapEntry | undefined => index.byParts.get(partsOf(lean))

/** What `of` has, by the parts of a name, for a Lean constant, or for the declaration it belongs to (`Record_X.mk` → `Record_X`). */
function under<A>(of: ReadonlyMap<string, A>, lean: string): A | undefined {
  for (const name of andAbove(partsOf(lean))) {
    const hit = of.get(name)
    if (hit !== undefined) return hit
  }
  return undefined
}
/** A name, and then each name that it is below, the nearest first. */
function* andAbove(parts: string): Generator<string> {
  for (let name = parts; ; name = name.slice(0, name.lastIndexOf(BETWEEN))) {
    yield name
    if (name.lastIndexOf(BETWEEN) <= 0) return
  }
}

/** What the translator writes beside the declarations, for the whole program: the types that have their name from their shape, and the
 * external functions, which a theorem names apart (`externals`). No module of a program can have one of these names (`TSL-E510`). */
const GENERATED: readonly string[] = ["Shapes", "External"]

/** What Lean makes of a declaration for itself can be private to the module (`_private.<module>.0.f.match_1.splitter`): the name without that. */
const withoutPrivate = (parts: string): string => (parts.startsWith(`_private${BETWEEN}`) ? parts.slice(parts.indexOf(`${BETWEEN}0${BETWEEN}`) + 3) : parts)

/** Of the names that Lean gave of the program, those that belong to no declaration of the source map and to nothing that the translator
 * writes beside them: nobody can say what they are. */
export function unknownNames(index: SourceIndex, names: readonly string[]): readonly string[] {
  const lost = names.filter((lean) => !andAbove(withoutPrivate(partsOf(lean))).some((name) => index.byParts.has(name) || index.made.has(name)))
  if (lost.length === 0) return lost
  // The codecs of a module's types are in a namespace of the module.
  const beside = [...index.byModule.keys()].flatMap((module) => {
    const parts = partsOf(module)
    return [...GENERATED.map((name) => `${parts.split(BETWEEN)[0]!}${BETWEEN}${name}${BETWEEN}`), `${parts}${BETWEEN}Codec${BETWEEN}`]
  })
  return lost.filter((lean) => !beside.some((prefix) => partsOf(lean).startsWith(prefix)))
}

/** The source-map entry of a Lean constant, or of the declaration it belongs to. */
export const entryOf = (index: SourceIndex, lean: string): SourceMapEntry | undefined => under(index.byParts, lean)

/** The types of the program by the parts of the declaration of `Shapes.lean` that each is a name of: every type equal to them is that one (T-P6-458). */
export function typesByShape(index: SourceIndex, decls: readonly IntrospectedDecl[]): ReadonlyMap<string, readonly SourceMapEntry[]> {
  const out = new Map<string, SourceMapEntry[]>()
  for (const { lean, shape } of decls) {
    const entry = namedExactly(index, lean)
    if (shape === undefined || entry === undefined) continue
    const parts = partsOf(shape)
    out.set(parts, [...(out.get(parts) ?? []), entry])
  }
  return out
}

/** The declarations of the program that stand behind the constants `names` of a statement or of a definition. Lean sees no difference between
 * the types that share a declaration of `Shapes.lean`. So of several those count that `reached` holds, what the source of a definition
 * refers to. A statement has no source: there those count of the modules that the other names say. When none is left, all of them count,
 * for one too many costs a note and one too few hides an assumption. */
export function declarationsBehind(index: SourceIndex, types: ReadonlyMap<string, readonly SourceMapEntry[]>, names: readonly string[], reached?: () => ReadonlySet<string>): readonly SourceMapEntry[] {
  const found = new Set(names.flatMap((name) => entryOf(index, name) ?? []))
  const said = new Set([...found].map((e) => idModule(e.tsirId)))
  for (const name of names) {
    const equal = under(types, name) ?? []
    const meant = equal.length < 2 ? equal : equal.filter((e) => (reached === undefined ? said.has(idModule(e.tsirId)) : reached().has(e.tsirId)))
    for (const entry of meant.length > 0 ? meant : equal) found.add(entry)
  }
  return [...found]
}

/** The start of a declaration, up to its name; matched on code without its comments and strings. */
const DECL_START = /^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|nonrec|partial|unsafe)\s+)*(theorem|lemma|def|abbrev|instance|example|structure|inductive|class|opaque|axiom)\b[^\S\n]*/

/** Is the name at `at` the one that a declaration on its line declares? */
function isDeclared(code: string, at: number): boolean {
  const line = code.lastIndexOf("\n", at - 1) + 1
  return DECL_START.exec(code.slice(line, at))?.[0].length === at - line
}

/** The TS declarations a failure at `file:line` is about. In a corpus Lean
 * module: the declaration whose Lean text contains the line (source map). In
 * a proof file: the corpus declarations named in the enclosing Lean
 * declaration's text, resolved in the corpus modules the file imports or
 * opens. A short name gives every declaration that it may mean, and none when
 * the file declares or binds it, or when it may mean a type (T-P6-345). */
export function locateLean(
  index: SourceIndex,
  lakeRoot: string,
  loc: Location,
  layout: ProjectLayout,
): { readonly theorem: string | null; readonly ts: ReportFailure["ts"] } {
  const root = layout.leanRoot
  const asTs = (e: SourceMapEntry): ReportFailure["ts"][number] | null =>
    e.ts === null ? null : { decl: e.tsirId, file: tsPath(layout.sourceRoot, e.ts.file), line: e.ts.line, column: e.ts.column }
  const generated = leanModuleOf(root, loc.file)
  if (generated !== null) {
    // `Shapes.lean` holds the types of a module that another imports back (T-P6-413): the entry names the file.
    const holder = (module: string, e: SourceMapEntry): string | null => (e.leanFile === undefined ? module : leanModuleOf(root, e.leanFile))
    const held = [...index.byModule].flatMap(([module, map]) => map.entries.filter((e) => holder(module, e) === generated))
    const entry = held.filter((e) => e.leanLine <= loc.line).sort((a, b) => b.leanLine - a.leanLine)[0]
    const ts = entry === undefined ? null : asTs(entry)
    return { theorem: null, ts: ts === null ? [] : [ts] }
  }
  let text: string
  try {
    text = readFileSync(join(lakeRoot, loc.file), "utf8")
  } catch {
    return { theorem: null, ts: [] }
  }
  const read = leanNames(text)
  const { code, names } = read
  const lines = code.split("\n")
  let start = Math.min(loc.line, lines.length) - 1
  while (start > 0 && !DECL_START.test(lines[start]!)) start -= 1
  let end = Math.max(start + 1, loc.line)
  while (end < lines.length && !DECL_START.test(lines[end]!) && !/^(?:open|namespace|section|end|variable|export)\b/.test(lines[end]!)) end += 1
  const offsetOf = (line: number): number => lines.slice(0, line).reduce((sum, l) => sum + l.length + 1, 0)
  const [from, until] = [offsetOf(start), offsetOf(end)]
  const head = DECL_START.exec(lines[start] ?? "")
  const nameAt = from + (head?.[0].length ?? 0)
  const own = head === null ? undefined : names.find(({ at }) => at === nameAt)
  const theorem = own?.name ?? null
  // What the file names up to there after `open` or `namespace`, in whatever scope and form: a short name can only be of these. A
  // `namespace` opens what is above it too, and so does the name of the theorem.
  const before = code.slice(0, until)
  const above = (name: string): string[] => name.split(".").map((_, i, parts) => parts.slice(0, i + 1).join("."))
  const opened = [...above(theorem ?? ""), ...[...before.matchAll(/\b(open|namespace|export)\b[^\n]*(?:\n[ \t]+[^\n]*)*/g)].flatMap((m) =>
    names.filter(({ at }) => at > m.index && at < m.index + m[0].length).flatMap(({ name }) => (m[1] === "namespace" ? above(name) : [name])))]
  const isOpened = (namespace: string): boolean => opened.some((name) => namespace === name || namespace.endsWith(`.${name}`))
  const renamed = new Map([...before.matchAll(/\brenaming\b[^\n]*(?:\n[ \t]+[^\n]*)*/g)].flatMap((line) => [...line[0].matchAll(/(\S+)\s*(?:→|->)\s*([^\s,]+)/g)]).map((m) => [m[2]!, m[1]!]))
  const modules = [...index.byModule.keys()].filter((module) => new RegExp(`^import\\s+${module.replaceAll(".", "\\.")}\\s*$`, "m").test(code) || isOpened(module))
  // Every way to write a declaration: its whole name, and what is left of it below the namespace `below`.
  const written = new Map<string, { readonly below: string | null; readonly entry: SourceMapEntry }[]>()
  for (const module of modules) {
    const parts = module.split(".")
    for (const entry of index.byModule.get(module)!.entries) {
      const rest = entry.lean.slice(module.length + 1)
      for (let i = 0; i <= parts.length; i += 1) {
        const name = [...parts.slice(i), rest].join(".")
        written.set(name, [...(written.get(name) ?? []), { below: i === 0 ? null : parts.slice(0, i).join("."), entry }])
      }
    }
  }
  // Names of the user: what the file declares, and what the proof binds. Those of another proof file are not seen.
  const declared = names.filter(({ at }) => at !== nameAt && isDeclared(code, at)).map(({ name }) => name)
  const bound = boundNames(read, own?.end ?? nameAt, until)
  const meant = (whole: string): readonly SourceMapEntry[] => {
    const rooted = whole.startsWith("_root_.")
    let name = whole.slice(rooted ? "_root_.".length : 0)
    while (!written.has(name) && name.includes(".")) name = name.slice(0, name.lastIndexOf(".")) // `f.eq_1` is about `f`
    const all = [...(written.get(name) ?? []), ...(written.get(renamed.get(name) ?? "") ?? [])]
    const full = all.filter(({ below }) => below === null)
    if (full.length > 0 || rooted) return full.map(({ entry }) => entry)
    if (bound.has(name) || declared.some((d) => d === name || d.endsWith(`.${name}`))) return []
    const may = all.filter(({ below }) => isOpened(below!)).map(({ entry }) => entry)
    return may.some(({ kind }) => kind === "type") ? [] : may
  }
  const found = new Map<string, ReportFailure["ts"][number]>()
  for (const { name, at, end } of names) {
    if (at < from || at >= until || at === nameAt || isLabel(code, at, end)) continue
    for (const entry of meant(name)) {
      const ts = entry.kind === "type" ? null : asTs(entry)
      if (ts !== null) found.set(entry.tsirId, ts)
    }
  }
  return { theorem, ts: [...found.values()].sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : 0)) }
}

/** The generated Lean module whose file is `file`, a path from the directory of the build, or `null` when the file is not one of the
 * library `root`'s. The library is in that directory, or for the corpus in its `lean`; a folder of its name anywhere else is another one's. */
export function leanModuleOf(root: string, file: string): string | null {
  const path = file.startsWith(`${CORPUS.leanDir}/`) ? file.slice(CORPUS.leanDir.length + 1) : file
  return path.startsWith(`${root}/`) && path.endsWith(".lean") ? path.slice(0, -".lean".length).split("/").join(".") : null
}

/** What `line` of a job of `lake` says when the job ended for lack of memory, or `null` (T-P6-448). Lean says so itself when the system
 * gives it no more. Where the system kills it (Linux, a container), only the code of the kill is left: that is the usual cause, not a proof
 * of it. Neither is a limit that Lean counts, so neither is ever a refusal. */
export function outOfMemory(line: string): string | null {
  if (line.includes("INTERNAL PANIC: out of memory")) return "Lean ran out of memory (INTERNAL PANIC: out of memory)"
  const killed = /^error: (.* exited with code 137)$/.exec(line)
  return killed === null ? null : `${killed[1]!}: it was killed, as the system does when the memory of the machine or of the run is used up`
}

/** What to say when a file that Lake had just made is gone (T-P6-701). Builds of `ts-lean` wait for each other where the system has `flock`. */
const WRITTEN_BY_ANOTHER = "Another program, most likely another build, wrote into that folder at the same time. This says nothing about the project: run it again when the other one has ended"

/** The targets a failed `lake build` lists as failed (after `Some required targets logged failures:`), in its order,
 * each with the errors `lake` printed for it without a source position (Lean crashed, was killed, or a file is
 * missing), and whether it ended for lack of memory. A module that was only not built because of an import is not in the list. */
export function failedTargets(run: LeanRun): { readonly target: string; readonly unlocated: readonly string[]; readonly outOfMemory: boolean }[] {
  const at = run.lines.lastIndexOf("Some required targets logged failures:")
  if (at < 0) return []
  const unlocated = new Map<string, string[]>()
  const starved = new Set<string[]>()
  let job: string[] | null = null
  for (const line of run.lines.slice(0, at)) {
    const memory = outOfMemory(line)
    const head = /^\S+ \[\d+\/\d+\] \S+ (\S+)/u.exec(line)
    if (head !== null) {
      job = unlocated.get(head[1]!) ?? []
      unlocated.set(head[1]!, job)
    } else if (memory !== null && job !== null) {
      job.push(memory)
      starved.add(job)
    } else if (line.startsWith("error: ")) job?.push(line.slice("error: ".length))
    else if (job?.at(-1)?.startsWith("no such file or directory") === true) {
      const file = /^ {2}file: (.*\/\.lake\/build\/.*)$/.exec(line)?.[1]
      if (file !== undefined) job.push(`${job.pop()!.replace("no such file or directory", "a compiled file was gone while Lake worked with it")}: ${file}. ${WRITTEN_BY_ANOTHER}`)
    }
  }
  const out: { target: string; unlocated: readonly string[]; outOfMemory: boolean }[] = []
  for (const line of run.lines.slice(at + 1)) {
    const target = /^- (\S+)$/.exec(line)?.[1]
    if (target === undefined) break
    const said = unlocated.get(target) ?? []
    out.push({ target, unlocated: said, outOfMemory: starved.has(said) })
  }
  return out
}

/** What a proof can miss because `TsLean` does not import Lean's compiler (T-P6-419): a name of it, or a rule between two kinds of
 * its syntax. Only what the error names is judged; a tactic of Lean itself, such as `simp`, never needs this import. */
const OF_THE_COMPILER = /\bUnknown (?:identifier|constant|namespace) `Lean\.|\bLean\.TSyntax\b|\bunknown (?:parser|attribute)\b[^\n]*\bLean\./i
/** Programs of the elaborator: the import alone does not help, the audit refuses them (`source-scan.ts`). */
const OF_THE_ELABORATOR = /`Lean\.(?:Elab|Meta)\b/
const IMPORTS_LEAN = /^\s*(?:public\s+)?(?:meta\s+)?import\s+(?:all\s+)?Lean\s*(?:--.*)?$/m

/** The remedy for an error of `file`, when a missing `import Lean` can be its cause; else nothing. */
function missingImport(message: string, lakeRoot: string, file: string, leanRoot: string): string {
  if (!OF_THE_COMPILER.test(message) || leanModuleOf(leanRoot, file) !== null) return ""
  try {
    if (IMPORTS_LEAN.test(readFileSync(join(lakeRoot, file), "utf8"))) return ""
  } catch {
    return ""
  }
  const refused = OF_THE_ELABORATOR.test(message) ? "; the audit accepts no elaborator and no simproc in a proof, only macros" : ""
  return ` (the proof uses a part of Lean's compiler, which \`TsLean\` does not import: add \`import Lean\` at the top of the file${refused})`
}

/** What Lean says when a declaration passes one of the limits that it counts: `maxHeartbeats`, in the elaborator, the compiler and the
 * kernel, and `maxRecDepth`. They count work and depth, so every machine says the same of the same text. The kernel's `deep recursion
 * detected` is not one of them, for it depends on the stack of the process, and neither is a build that ran out of time. */
const GAVE_UP = [
  /^\(deterministic\) timeout at .*, maximum number of heartbeats \(\d+\) has been reached/,
  /^\(kernel\) deterministic timeout/,
  /^maximum recursion depth has been reached/,
]

/** The declarations that Lean gave up on in `run`, by TSIR id, with its message (T-P6-448); `at` gives the ids at a position of a
 * file that this run generated, by its path from the workspace as Lean names it, and none for any other file: a proof can have a name of
 * the generated library in its own path. An error that is none of these, or at a place of no declaration, is not in the answer. */
export function gaveUpIn(run: LeanRun, at: (file: string, line: number) => readonly string[]): ReadonlyMap<string, string> {
  const found = new Map<string, string>()
  for (const d of run.diagnostics) {
    if (d.severity !== "error") continue
    // The line that says so can come after what Lean was at (`failed to synthesize …`).
    const said = d.message.split("\n").map((line) => line.trim()).find((line) => GAVE_UP.some((limit) => limit.test(line)))
    if (said === undefined) continue
    for (const id of at(toPosix(d.file), d.line)) if (!found.has(id)) found.set(id, said)
  }
  return found
}

/** Why `message` says that a name is unknown: a declaration of the program that has no Lean, for it was refused. `null` when it names none.
 * The name is as the proof writes it, so perhaps without its namespace. */
function refusedNamed(index: SourceIndex, message: string): { readonly why: string; readonly entry: RefusedEntry } | null {
  const name = /^Unknown (?:identifier|constant) `([^`]+)`/i.exec(message)?.[1]?.replaceAll(/[«»]/g, "")
  if (name === undefined) return null
  for (const [module, map] of index.byModule) {
    for (const entry of map.refused) {
      const declared = entry.tsirId === null ? "" : `${module}.${idName(entry.tsirId)}`
      if (declared !== name && !declared.endsWith(`.${name}`)) continue
      return { why: `${entry.tsirId} was refused (${entry.codes.join(", ")}), so it is not in Lean and nothing about it is proven${entry.message === undefined ? "" : `: ${entry.message}`}`, entry }
    }
  }
  return null
}

/** A failed `lake build`'s error diagnostics → located failures. Each message
 * is the first line of the diagnostic's (a continuation is not reported). A
 * target `lake` lists as failed with no located error is a failure too, by its
 * name: the crash of one module is never hidden by the errors of another, nor a lack of memory by the module's own. */
export function lakeFailures(run: LeanRun, lakeRoot: string, index: SourceIndex, layout: ProjectLayout): ReportFailure[] {
  const out: ReportFailure[] = []
  for (const d of run.diagnostics) {
    if (d.severity !== "error") continue
    const lean = { file: d.file, line: d.line, column: d.column }
    const { theorem, ts } = locateLean(index, lakeRoot, lean, layout)
    const message = (d.message.split("\n")[0] ?? "").trim()
    const refused = refusedNamed(index, message)
    if (refused === null) {
      out.push({ message: `${message}${missingImport(d.message, lakeRoot, d.file, layout.leanRoot)}`, lean, theorem, ts })
      continue
    }
    const { tsirId, ts: at } = refused.entry
    out.push({ message: `${message}: ${refused.why}`, lean, theorem, ts: at === null || tsirId === null ? ts : [{ decl: tsirId, file: tsPath(layout.sourceRoot, at.file), line: at.line, column: at.column }] })
  }
  const targets = failedTargets(run)
  /** The failed target whose file is `file`: of two that its end fits, the longer name (`Proofs.Root.A`, not `Root.A`). */
  const targetOf = (file: string): string | undefined =>
    targets.map((t) => t.target).filter((t) => `/${file}`.endsWith(`/${t.split(".").join("/")}.lean`)).sort((a, b) => b.length - a.length)[0]
  const located = new Set(out.map((f) => (f.lean === null ? undefined : targetOf(f.lean.file))))
  for (const { target, unlocated, outOfMemory: starved } of targets) {
    if (!starved && located.has(target)) continue
    out.push({ message: `${target} was not built: ${unlocated.length === 0 ? "lake gives no reason" : unlocated.join(" | ")}`, lean: null, theorem: null, ts: [] })
  }
  if (out.length === 0) {
    out.push({ message: run.lines.slice(-5).join(" | "), lean: null, theorem: null, ts: [] })
  }
  return out
}

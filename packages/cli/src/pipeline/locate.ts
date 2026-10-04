import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { ModuleSourceMap, SourceMapEntry } from "@ts-lean/translate"
import type { LeanRun } from "../lean/index.ts"
import type { Location, ReportFailure } from "./steps.ts"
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
  /** Lean declaration name → source-map entry. */
  readonly byLean: ReadonlyMap<string, SourceMapEntry>
  /** TSIR id → source-map entry. */
  readonly byId: ReadonlyMap<string, SourceMapEntry>
}

export function indexMaps(maps: readonly ModuleSourceMap[], leanModules: ReadonlyMap<string, string>): SourceIndex {
  const byModule = new Map<string, ModuleSourceMap>()
  const byLean = new Map<string, SourceMapEntry>()
  const byId = new Map<string, SourceMapEntry>()
  for (const m of maps) {
    byModule.set(leanModules.get(m.module)!, m)
    for (const e of m.entries) {
      byLean.set(e.lean, e)
      byId.set(e.tsirId, e)
    }
  }
  return { byModule, byLean, byId }
}

/** The source-map entry of a Lean constant, or of the declaration it belongs
 * to (`Record_X.mk` → `Record_X`). */
export function entryOf(index: SourceIndex, lean: string): SourceMapEntry | undefined {
  let name = lean
  for (;;) {
    const hit = index.byLean.get(name)
    if (hit !== undefined) return hit
    const dot = name.lastIndexOf(".")
    if (dot <= 0) return undefined
    name = name.slice(0, dot)
  }
}

const DECL_START = /^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected|noncomputable|nonrec|partial|unsafe)\s+)*(theorem|lemma|def|abbrev|instance|example|structure|inductive|class|opaque|axiom)\b\s*([^\s:({[]*)/

/** The TS declarations a failure at `file:line` is about. In a corpus Lean
 * module: the declaration whose Lean text contains the line (source map). In
 * a proof file: the corpus declarations named in the enclosing Lean
 * declaration's text, resolved in the corpus modules the file imports. */
export function locateLean(
  index: SourceIndex,
  lakeRoot: string,
  loc: Location,
  layout: ProjectLayout,
): { readonly theorem: string | null; readonly ts: ReportFailure["ts"] } {
  const root = layout.leanRoot
  const asTs = (e: SourceMapEntry): ReportFailure["ts"][number] | null =>
    e.ts === null ? null : { decl: e.tsirId, file: tsPath(layout.sourceRoot, e.ts.file), line: e.ts.line, column: e.ts.column }
  const corpusMatch = new RegExp(`(?:^|/)${root}/(.+)\\.lean$`).exec(loc.file)
  if (corpusMatch !== null) {
    const map = index.byModule.get(`${root}.${corpusMatch[1]!.split("/").join(".")}`)
    const entry = map?.entries.filter((e) => e.leanLine <= loc.line).sort((a, b) => b.leanLine - a.leanLine)[0]
    const ts = entry === undefined ? null : asTs(entry)
    return { theorem: null, ts: ts === null ? [] : [ts] }
  }
  let text: string
  try {
    text = readFileSync(join(lakeRoot, loc.file), "utf8")
  } catch {
    return { theorem: null, ts: [] }
  }
  const lines = text.split("\n")
  let start = Math.min(loc.line, lines.length) - 1
  while (start > 0 && !DECL_START.test(lines[start]!)) start -= 1
  let end = Math.max(start + 1, loc.line)
  while (end < lines.length && !DECL_START.test(lines[end]!)) end += 1
  const head = DECL_START.exec(lines[start] ?? "")
  const theorem = head?.[2] !== undefined && head[2] !== "" ? head[2] : null
  const imported = [...text.matchAll(new RegExp(`^import\\s+(${root}\\.\\S+)`, "gm"))].map((m) => m[1]!).filter((m) => index.byModule.has(m))
  const shortNames = new Map<string, SourceMapEntry>()
  for (const mod of imported) {
    for (const e of index.byModule.get(mod)!.entries) {
      shortNames.set(e.lean.slice(mod.length + 1), e)
      shortNames.set(e.lean, e)
    }
  }
  const found = new Map<string, ReportFailure["ts"][number]>()
  const body = lines.slice(start, end).join("\n").replace(/--.*$/gm, "")
  for (const token of body.match(/[A-Za-z_][A-Za-z0-9_'.]*/g) ?? []) {
    const e = shortNames.get(token)
    if (e === undefined || e.kind === "type") continue
    const ts = asTs(e)
    if (ts !== null) found.set(e.tsirId, ts)
  }
  return { theorem, ts: [...found.values()].sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : 0)) }
}

/** A failed `lake build`'s error diagnostics → located failures. Each message
 * is the first line of the diagnostic's (a continuation is not reported). */
export function lakeFailures(run: LeanRun, lakeRoot: string, index: SourceIndex, layout: ProjectLayout): ReportFailure[] {
  const out: ReportFailure[] = []
  for (const d of run.diagnostics) {
    if (d.severity !== "error") continue
    const lean = { file: d.file, line: d.line, column: d.column }
    const { theorem, ts } = locateLean(index, lakeRoot, lean, layout)
    out.push({ message: (d.message.split("\n")[0] ?? "").trim(), lean, theorem, ts })
  }
  if (out.length === 0) {
    out.push({ message: run.lines.slice(-5).join(" | "), lean: null, theorem: null, ts: [] })
  }
  return out
}

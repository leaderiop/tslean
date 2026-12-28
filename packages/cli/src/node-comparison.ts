/** Did a comparison with Node reach a declaration, and if not, why not (EL-COMP-013 §2.3, T-P6-469)? The Lean model of a function says
 * how it answers and that it does not stop; only a comparison says that the TypeScript answers so. */

import { idName, idModule } from "@ts-lean/tsir"

export interface NodeComparison {
  /** `itself`: Node ran it on cases. `through`: only `by` was run, which leads to it. `never`: neither. */
  readonly compared: "itself" | "through" | "never"
  readonly by: string | null
  /** Why it was not run itself. */
  readonly reason: string | null
}

const obj = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)

/** The comparison of each of `rows`, a function or a constant. `through`: `claims.comparedThrough`. */
export function comparisonsOf(
  rows: readonly { readonly id: string; readonly kind: string }[],
  through: ReadonlyMap<string, string>,
  drt: { readonly report: string; readonly doc: unknown } | null,
  isStale: (id: string) => boolean,
): ReadonlyMap<string, NodeComparison> {
  const doc = drt !== null && obj(drt.doc) ? drt.doc : null
  const records = (key: string): readonly Readonly<Record<string, unknown>>[] => (doc !== null && Array.isArray(doc[key]) ? (doc[key] as unknown[]).filter(obj) : [])
  const notRun = new Map(records("notRun").map((n) => [n.key, String(n.reason)]))
  const run = new Set(records("functions").map((f) => f.key))
  const reason = (id: string, kind: string): string => {
    if (drt === null) return "the project has no DRT report"
    if (doc === null) return `${drt.report} cannot be read`
    if (isStale(id)) return `${drt.report} is of another text of ${idModule(id)}`
    if (kind === "constant") return "a constant: only a function that reads it is run"
    // It ran on cases, but none counts: outside the model, or it leads to a module that has changed since.
    return notRun.get(id) ?? (run.has(id) ? `no case of it in ${drt.report} counts` : `${drt.report} does not name it`)
  }
  return new Map(rows.map(({ id, kind }): [string, NodeComparison] => {
    const by = through.get(id)
    if (by === id) return [id, { compared: "itself", by: null, reason: null }]
    return [id, { compared: by === undefined ? "never" : "through", by: by ?? null, reason: reason(id, kind) }]
  }))
}

/** The mark of a row; nothing where Node ran the declaration itself. */
export function comparisonText(c: NodeComparison): string {
  if (c.compared === "itself") return ""
  return c.compared === "through" ? ` · compared with Node only through ${idName(c.by!)}` : ` · never compared with Node: ${c.reason}`
}

/** What is wrong with the `node` of a declaration of a report. */
export function comparisonProblems(at: string, d: Readonly<Record<string, unknown>>): string[] {
  const owed = (d.kind === "function" || d.kind === "constant") && obj(d.translation) && d.translation.status === "translated"
  if (!owed) return d.node === null ? [] : [`${at}.node: only a translated function or constant can be compared`]
  const n = d.node
  if (!obj(n) || Object.keys(n).sort().join() !== "by,compared,reason") return [`${at}.node: not { compared, by, reason }`]
  const text = (v: unknown): boolean => typeof v === "string" && v !== ""
  const ok = n.compared === "itself" ? n.by === null && n.reason === null : n.compared === "through" ? text(n.by) && text(n.reason) : n.compared === "never" && n.by === null && text(n.reason)
  return ok ? [] : [`${at}.node: ${JSON.stringify(n)} is no comparison`]
}

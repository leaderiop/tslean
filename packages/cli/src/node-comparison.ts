/** Did a comparison with Node reach a declaration, and if not, why not (EL-COMP-013 §2.3, T-P6-469)? The Lean model of a function says
 * how it answers and that it does not stop; only a comparison says that the TypeScript answers so. */

import { idName, idModule } from "@ts-lean/tsir"
import type { Judgement } from "./claims.ts"

export interface NodeComparison {
  /** `itself`: Node ran it on cases and agreed. `through`: only `by` was, which leads to it. `never`: neither, or it ran and nothing can be said. `refuted`: Node
   * answered otherwise than the model, and `reason` says on what (T-P6-607). */
  readonly compared: "itself" | "through" | "never" | "refuted"
  readonly by: string | null
  /** Why it was not compared itself, or how it was refuted. */
  readonly reason: string | null
}

const obj = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)

/** The comparison of each of `rows`, a function or a constant. `through`: `claims.comparedThrough`; `fidelity`: what the DRT report says of each that ran. */
export function comparisonsOf(
  rows: readonly { readonly id: string; readonly kind: string }[],
  through: ReadonlyMap<string, string>,
  drt: { readonly report: string; readonly doc: unknown } | null,
  isStale: (id: string) => boolean,
  fidelity: ReadonlyMap<string, Judgement>,
): ReadonlyMap<string, NodeComparison> {
  const doc = drt !== null && obj(drt.doc) ? drt.doc : null
  const records = (key: string): readonly Readonly<Record<string, unknown>>[] => (doc !== null && Array.isArray(doc[key]) ? (doc[key] as unknown[]).filter(obj) : [])
  const notRun = new Map(records("notRun").map((n) => [n.key, String(n.reason)]))
  const reason = (id: string, kind: string): string => {
    if (drt === null) return "the project has no DRT report"
    if (doc === null) return `${drt.report} cannot be read`
    if (isStale(id)) return `${drt.report} is of another text of ${idModule(id)}`
    if (kind === "constant") return "a constant: only a function that reads it is run"
    const judged = fidelity.get(id)
    if (judged === undefined) return notRun.get(id) ?? `${drt.report} does not name it`
    // It ran, but no case counts: the judgement says why, or it leads to a module that has changed since.
    return judged.level === "untested" ? judged.reason : `no case of it in ${drt.report} counts`
  }
  return new Map(rows.map(({ id, kind }): [string, NodeComparison] => {
    const judged = fidelity.get(id)
    if (judged?.level === "REFUTED") return [id, { compared: "refuted", by: null, reason: refutation(judged) }]
    const by = through.get(id)
    if (by === id) return [id, { compared: "itself", by: null, reason: null }]
    return [id, { compared: by === undefined ? "never" : "through", by: by ?? null, reason: reason(id, kind) }]
  }))
}

/** A divergence as one line: which outcomes, on what, and the command that shows it again. */
function refutation(j: Extract<Judgement, { level: "REFUTED" }>): string {
  const w = j.witness
  return w.source !== "drt" ? w.source : `${w.kind} on ${shortened(JSON.stringify(w.input))} (${w.replay})`
}

const shortened = (text: string): string => (text.length <= 200 ? text : `${text.slice(0, 200)}…`)

/** The mark of a row; nothing where Node ran the declaration itself. */
export function comparisonText(c: NodeComparison): string {
  if (c.compared === "itself") return ""
  if (c.compared === "refuted") return ` · REFUTED BY NODE: ${c.reason}`
  return c.compared === "through" ? ` · compared with Node only through ${idName(c.by!)}` : ` · never compared with Node: ${c.reason}`
}

/** For the rows of a report: which declarations that Node refuted something rests on, through calls too, when it is about `about`. Sorted. */
export function refutedUnder(rows: readonly { readonly id: string; readonly deps: readonly string[]; readonly node: NodeComparison | null }[]): (about: readonly string[]) => readonly string[] {
  const rowOf = new Map(rows.map((r) => [r.id, r]))
  return (about) => {
    const seen = new Set(about)
    for (const id of seen) for (const dep of rowOf.get(id)?.deps ?? []) seen.add(dep) // what is added here is walked too
    return [...seen].filter((id) => rowOf.get(id)?.node?.compared === "refuted").sort()
  }
}

/** What is wrong with the `node` of a declaration of a report. */
export function comparisonProblems(at: string, d: Readonly<Record<string, unknown>>): string[] {
  const owed = (d.kind === "function" || d.kind === "constant") && obj(d.translation) && d.translation.status === "translated"
  if (!owed) return d.node === null ? [] : [`${at}.node: only a translated function or constant can be compared`]
  const n = d.node
  if (!obj(n) || Object.keys(n).sort().join() !== "by,compared,reason") return [`${at}.node: not { compared, by, reason }`]
  const text = (v: unknown): boolean => typeof v === "string" && v !== ""
  const ok = n.compared === "itself" ? n.by === null && n.reason === null : n.compared === "through" ? text(n.by) && text(n.reason) : (n.compared === "never" || n.compared === "refuted") && n.by === null && text(n.reason)
  return ok ? [] : [`${at}.node: ${JSON.stringify(n)} is no comparison`]
}

import type { LeanRun } from "../lean/index.ts"
import { failedTargets, leanModuleOf } from "./locate.ts"

/** Which generated Lean modules a FAILED `lake build` left built (T-P6-317).
 *
 * `lake` goes on with every module that does not need the one Lean rejected,
 * so a failed build of the library is no answer about its modules. This is
 * the one place that gets the answer per module, and it is `lake`'s own: the
 * modules reported `built` are the targets of a `lake build` that exited 0,
 * never the modules merely not named in an error, and never an `.olean` left
 * by an earlier run of the workspace. */

/** `rejected`: Lean did not accept its text. `blocked`: it imports, at any depth, a module that is rejected. */
export type ModuleBuild = "built" | "rejected" | "blocked"

/** The generated modules a program's Lean files import, by Lean module name: one entry per TypeScript module, and one
 * without imports per module the generated ones share (`<Root>.External`, `<Root>.Shapes`). */
export function generatedGraph(root: string, modules: Iterable<{ readonly lean: string; readonly imports: readonly string[] }>): ReadonlyMap<string, readonly string[]> {
  const own = (name: string): boolean => name.startsWith(`${root}.`)
  const graph = new Map<string, readonly string[]>()
  for (const m of modules) graph.set(m.lean, m.imports.filter(own))
  for (const name of [...graph.values()].flat()) if (!graph.has(name)) graph.set(name, [])
  return graph
}

/** The status of every module when Lean rejects `rejected`. */
function statuses(graph: ReadonlyMap<string, readonly string[]>, rejected: ReadonlySet<string>): Map<string, ModuleBuild> {
  const out = new Map<string, ModuleBuild>()
  const visit = (name: string): ModuleBuild => {
    const known = out.get(name)
    if (known !== undefined) return known
    const status: ModuleBuild = rejected.has(name) ? "rejected" : (graph.get(name) ?? []).some((i) => visit(i) !== "built") ? "blocked" : "built"
    out.set(name, status)
    return status
  }
  for (const name of graph.keys()) visit(name)
  return out
}

/** The status of every module of `graph` after `first`, a failed `lake build` of the library, or `null` when `lake`
 * gives no answer: it fails also without the modules it named (a broken workspace, a library outside the program).
 * `build` is `lake build` where the library is (`null`: it could not answer, so neither can this); `onFailure` gets each further run that failed. */
export async function moduleBuilds(
  graph: ReadonlyMap<string, readonly string[]>,
  root: string,
  first: LeanRun,
  build: (targets: readonly string[]) => Promise<LeanRun | null>,
  onFailure: (run: LeanRun) => void,
): Promise<ReadonlyMap<string, ModuleBuild> | null> {
  const rejected = new Set<string>()
  /** Adds the generated modules `run` names as failed; false when it names no new one. */
  const reject = (run: LeanRun): boolean => {
    const before = rejected.size
    const located = run.diagnostics.filter((d) => d.severity === "error").map((d) => leanModuleOf(root, d.file))
    for (const name of [...located, ...failedTargets(run).map((t) => t.target)]) if (name !== null && graph.has(name)) rejected.add(name)
    return rejected.size > before
  }
  reject(first)
  for (;;) {
    const status = statuses(graph, rejected)
    const rest = [...status].filter(([, s]) => s === "built").map(([name]) => name)
    if (rest.length === 0) return status
    const run = await build(rest)
    if (run === null) return null
    if (run.exit === 0) return status
    onFailure(run)
    if (!reject(run)) return null
  }
}

/** The part of the build step's detail that says which modules a failed build left built. */
export function moduleBuildsDetail(status: ReadonlyMap<string, ModuleBuild>): string {
  const named = (s: ModuleBuild): readonly string[] => [...status].filter(([, x]) => x === s).map(([name]) => name).sort()
  const [built, rejected, blocked] = [named("built"), named("rejected"), named("blocked")]
  return [
    `; ${built.length} of ${status.size} generated modules built`,
    ...(rejected.length === 0 ? [] : [`; Lean rejected ${rejected.join(", ")}`]),
    ...(blocked.length === 0 ? [] : [`; not built because of an import: ${blocked.join(", ")}`]),
  ].join("")
}

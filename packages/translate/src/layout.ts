/** Generated file layout per module (Aeneas pattern, ADR-EL-013):
 * each TSIR module produces three Lean files inside a per-module directory:
 *   `<Module>/Types.lean`                    — record/enum/union declarations
 *   `<Module>/Funs.lean`                     — function definitions
 *   `<Module>/FunsExternal_Template.lean`    — extern signatures for the proof side
 * The module namespace is `<Root>.<PascalPath>` (`TsLeanCorpus.<PascalPath>`
 * by default, {@link withLeanRoot}) derived from the module's
 * repository-relative path. */

/** Convert a module's repository-relative path to its PascalCase namespace
 * suffix. `apps/ledger-service.ts` → `AppsLedgerService`. */
export function moduleNamespace(modulePath: string): string {
  return modulePath
    .replace(/\.ts$/, "")
    .split("/")
    .map((seg) => pascalCase(seg))
    .join(".")
}

function pascalCase(s: string): string {
  return s
    .split(/[-_.]/)
    .map((w) => (w === "" ? "" : w.charAt(0).toUpperCase() + w.slice(1)))
    .join("")
}

/** The three generated file names for a module, relative to the output root. */
export function moduleFiles(modulePath: string): {
  readonly types: string
  readonly funs: string
  readonly externals: string
} {
  const dir = modulePath.replace(/\.ts$/, "")
  return {
    types: `${dir}/Types.lean`,
    funs: `${dir}/Funs.lean`,
    externals: `${dir}/FunsExternal_Template.lean`,
  }
}

/** The root namespace of the generated Lean when none is chosen: the
 * repository corpus (`lean/TsLeanCorpus/**`). */
export const DEFAULT_LEAN_ROOT = "TsLeanCorpus"

/** Root names a generated tree must not take: the TsLean library every
 * generated file imports and opens, the Lean toolchain's own roots, the
 * keywords that are capitalised, and the names the emitted Lean uses
 * unqualified (`Option`, `List`, …: a namespace of that name would change
 * what they resolve to inside the generated modules). */
const RESERVED_LEAN_ROOTS: ReadonlySet<string> = new Set([
  "TsLean", "Init", "Std", "Lean", "Lake", "Type", "Prop", "Sort",
  "Option", "List", "Bool", "Unit", "Int", "Nat", "String", "Array", "IO", "Except", "ExceptT", "Id",
])

/** Why `root` cannot be the root namespace of a generated tree, or `null`.
 * It is one Lean identifier component (the root module `<Root>.lean` and the
 * directory `<Root>/` hold the tree), capitalised like every module name the
 * translator derives. */
export function leanRootProblem(root: string): string | null {
  if (!/^[A-Z][A-Za-z0-9_]*$/.test(root)) return `the root namespace must be one capitalised Lean identifier ([A-Z][A-Za-z0-9_]*), got ${JSON.stringify(root)}`
  if (RESERVED_LEAN_ROOTS.has(root)) return `the root namespace ${root} is reserved (the TsLean library, a Lean toolchain root, a keyword, or a name the generated Lean uses unqualified)`
  return null
}

let leanRoot: string = DEFAULT_LEAN_ROOT

/** The root namespace the translator is emitting under. */
export function currentLeanRoot(): string {
  return leanRoot
}

/** Run `emit` with every generated name under `root` (`<root>.<PascalPath>`,
 * `<root>.External`, `<root>.Shapes`, `<root>.Oracle`) instead of
 * {@link DEFAULT_LEAN_ROOT}, restoring the previous root afterwards. The
 * translator is synchronous, so the root is in force for exactly the
 * translation `emit` performs (T-P2-43: a project other than the corpus is
 * generated under its own root, so a Lake workspace can require this
 * repository's `TsLean` without two packages providing `TsLeanCorpus`). */
export function withLeanRoot<T>(root: string, emit: () => T): T {
  const problem = leanRootProblem(root)
  if (problem !== null) throw new Error(problem)
  const saved = leanRoot
  leanRoot = root
  try {
    const result = emit()
    // The root is restored when `emit` returns: work it left pending (a
    // promise) would run under whatever root is in force by then.
    if (typeof (result as { readonly then?: unknown } | null)?.then === "function") throw new Error("withLeanRoot: emit must be synchronous")
    return result
  } finally {
    leanRoot = saved
  }
}

/** The Lean namespace prefix for a module: `<Root>.<PascalPath>`
 * (`TsLeanCorpus.<PascalPath>` by default). */
export function namespacePrefix(modulePath: string): string {
  return `${leanRoot}.${moduleNamespace(modulePath)}`
}

/** Two modules with the same basename produce distinct namespaces because the
 * full path is encoded (e.g. `apps/a/util.ts` and `lib/b/util.ts` have
 * different PascalPaths). This helper exposes the collision check for tests. */
export function checkModuleCollision(a: string, b: string): void {
  if (a !== b && moduleNamespace(a) === moduleNamespace(b)) {
    throw new Error(`module namespace collision: "${a}" and "${b}"`)
  }
}

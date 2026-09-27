/** Generated file layout per module (Aeneas pattern, ADR-EL-013):
 * each TSIR module produces three Lean files inside a per-module directory:
 *   `<Module>/Types.lean`                    — record/enum/union declarations
 *   `<Module>/Funs.lean`                     — function definitions
 *   `<Module>/FunsExternal_Template.lean`    — extern signatures for the proof side
 * The module namespace is `TsLeanCorpus.<PascalPath>` derived from the
 * module's repository-relative path. */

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

/** The Lean namespace prefix for a module: `TsLeanCorpus.<PascalPath>`. */
export function namespacePrefix(modulePath: string): string {
  return `TsLeanCorpus.${moduleNamespace(modulePath)}`
}

/** Two modules with the same basename produce distinct namespaces because the
 * full path is encoded (e.g. `apps/a/util.ts` and `lib/b/util.ts` have
 * different PascalPaths). This helper exposes the collision check for tests. */
export function checkModuleCollision(a: string, b: string): void {
  if (a !== b && moduleNamespace(a) === moduleNamespace(b)) {
    throw new Error(`module namespace collision: "${a}" and "${b}"`)
  }
}

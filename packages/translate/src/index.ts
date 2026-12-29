/** The translator's package interface (D-05 Decision 1).
 *
 * `translate(modules, { root })` is the one entry: every generated file, one outcome per declaration, each
 * module's Lean identity and imports, the project refusals and the oracle dispatch table. The tsl-map/1 source
 * maps are built from those outcomes (`buildSourceMap`). Nothing below this entry is imported from outside the
 * package (`scripts/check-translate-imports.mjs`). */

export { translate } from "./translation.ts"
export { withoutDefects } from "./defects.ts"
export type { Defect } from "./defects.ts"
export { declarationsAt } from "./gave-up.ts"
export type { DeclarationOutcome, ModuleOutcome, OracleEntry, ProjectRefusal, TranslateOptions, TranslatorCode, Translation } from "./translation.ts"
export { DEFAULT_LEAN_ROOT, leanRootProblem } from "./lean-names.ts"
// The words that Lean keeps for itself; as the name of a declaration they are written between marks.
export { LEAN_IDENT_TOKENS } from "./lean-tokens.ts"
export { reachedDeclarations } from "./program.ts"
export { servicesOf } from "./types.ts"
export type { SourceOperation } from "./operations.ts"
export { buildSourceMap, leanToTs, renderSourceMap, summarize, tsToLean, verifySourceMap } from "./sourcemap.ts"
export type { FrontFacts, MapTotals, ModuleSourceMap, RefusedEntry, SourceMapEntry } from "./sourcemap.ts"

export const VERSION = "0.0.0" as const

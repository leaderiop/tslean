/** The translator's package interface (D-05 Decision 1).
 *
 * `translate(modules, { root })` is the one entry: every generated file, one outcome per declaration, each
 * module's Lean identity and imports, the project refusals and the oracle dispatch table. Everything below the
 * "transitional" line is a view that a consumer outside this package still reads, each naming its consumer;
 * T-OUT-02 switches the consumer to `translate()` and deletes the view. */

export { translate } from "./translation.ts"
export type { DeclarationOutcome, ModuleOutcome, OracleEntry, ProjectRefusal, TranslateOptions, TranslatorCode, Translation } from "./translation.ts"
export { DEFAULT_LEAN_ROOT, leanRootProblem } from "./lean-names.ts"
// The tsl-map/1 types (`cli` verify/translate read them).
export type { ModuleSourceMap, RefusedEntry, SourceMapEntry } from "./sourcemap.ts"

export const VERSION = "0.0.0" as const

/* ---------------------------------------------------------------------------------------------------------- *
 * Transitional views (T-OUT-01): outside consumers until T-OUT-02
 * ---------------------------------------------------------------------------------------------------------- */

/** @deprecated transitional: T-OUT-02 switches `cli/src/commands/drt.ts` to `translate(modules).oracle` and deletes it. */
export { oracleTable } from "./oracle.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/gen-loop-examples.mjs` to `translate()` and deletes it. */
export { translateProgram } from "./emit.ts"
export type { TranslatedFile } from "./emit.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/gen-loop-examples.mjs` to `translate()` and deletes it. */
export { collectExternalSignatures } from "./externals.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/gen-loop-examples.mjs` to `translate()` and deletes it. */
export { renderExternalsFile } from "./externals.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/gen-loop-examples.mjs` to `translate()` and deletes it. */
export { collectShapes } from "./shapes.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/gen-loop-examples.mjs` to `translate()` and deletes it. */
export { renderShapesFile } from "./shapes.ts"
/** @deprecated transitional: T-OUT-02 builds source maps from outcomes (`cli/src/corpus.ts`, `scripts/check-corpus-sourcemaps.mjs`) and deletes the text-based one. */
export { buildSourceMap } from "./sourcemap.ts"
/** @deprecated transitional: T-OUT-02 switches `cli/src/corpus.ts` to outcome-built maps and deletes it. */
export { renderSourceMap } from "./sourcemap.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/check-corpus-sourcemaps.mjs` to outcomes and deletes it. */
export { verifySourceMap } from "./sourcemap.ts"
/** @deprecated transitional: T-OUT-02 switches `scripts/check-corpus-sourcemaps.mjs` to outcomes and deletes it. */
export { summarize } from "./sourcemap.ts"
/** @deprecated transitional: T-OUT-02 switches `cli/src/commands/verify.ts` and `scripts/tsl-census-e2e.mjs` to `Translation.modules` and deletes it. */
export { moduleIdentity } from "./lean-names.ts"

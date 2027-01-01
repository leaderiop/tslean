/** What `@ts-lean/translate` has besides the translation itself: who reads a source map, or asks what a type says, takes it from here
 * (`@ts-lean/translate/without-translation`). None of these modules brings the translator, so a test of such a reader runs again only when
 * one of them changes (T-P6-834). */

export { declarationsAt } from "./gave-up.ts"
export { servicesOf } from "./types.ts"
export { buildSourceMap, leanToTs, renderSourceMap, summarize, tsToLean, verifySourceMap } from "./sourcemap.ts"
export type { FrontFacts, MapTotals, ModuleSourceMap, RefusedEntry, SourceMapEntry } from "./sourcemap.ts"

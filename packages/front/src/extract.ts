/** Public extraction entry: a tsconfig path in, a validated TSIR program out.
 *
 * This is the module-level extractor (T-P0-08). The per-declaration census
 * outcomes ride alongside the program so TSL-C1-style counts and refusal
 * codes stay observable without re-parsing the diagnostics. */
export { extractProgram, type DeclarationOutcome, type ExtractResult } from "./lower/module.ts"

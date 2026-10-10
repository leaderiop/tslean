export const VERSION = "0.0.0" as const

/** Project extraction (T-P0-08): tsconfig → TSIR program + census outcomes. */
export { extractProgram, loaderRefusals, type DeclarationOutcome, type ExtractResult } from "./extract.ts"
/** Statement lowering (T-P0-07): blocks, control flow, declarations. */
export { lowerFunctionBody, lowerStmtList } from "./lower/stmt.ts"
/** Expression lowering (T-P0-06). */
export { lowerExpr, desugarCompoundAssignment } from "./lower/expr.ts"
export { makeLowerContext, bindLocal, localOf, withLocalScope, type LowerContext } from "./lower/context.ts"
export { assertWellScoped, scopeViolations, type ScopeViolation } from "./tsir-scope.ts"
/** The deepest syntactic nesting the loader reads (T-CHK-16, `TSL-E006`). */
export { MAX_SYNTAX_DEPTH } from "./nesting.ts"

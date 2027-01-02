export const VERSION = "0.0.0" as const

/** Project extraction (T-P0-08): tsconfig → TSIR program + census outcomes. */
export { extractProgram, assertTypeValid, extractTypeValid, loaderRefusals, ProjectErrors, type DeclarationOutcome, type ExtractResult } from "./extract.ts"
/** The TypeScript process was ended from outside: the run has no result (T-P6-578). */
export { CheckerEndedError } from "./tsapi.ts"
/** Every run of the compiler on a project of the user (T-P6-867). */
export { AS_COMMONJS, compilerOf, compilerRun, writtenTo, type CompilerRun, type JavaScriptForm } from "./compiler-runs.ts"
/** Effect Schema input domains (T-P5-07): the parameters declared with a schema's decoded type, read from syntax. */
export { schemaInputDomains, type SchemaInputDomain, type SchemaRef } from "./adapters/effect.ts"
/** Statement lowering (T-P0-07): blocks, control flow, declarations. */
export { lowerFunctionBody, lowerStmtList } from "./lower/stmt.ts"
/** Expression lowering (T-P0-06). */
export { lowerExpr, desugarCompoundAssignment } from "./lower/expr.ts"
export { bindLocal, localOf, withLocalScope, type LowerContext } from "./lower/context.ts"
export { makeLowerContext } from "./lower/lowerers.ts"
export { assertWellScoped, scopeViolations, type ScopeViolation } from "./tsir-scope.ts"

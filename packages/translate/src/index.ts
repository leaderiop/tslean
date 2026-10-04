export * from "./load.ts"
export * from "./leandoc.ts"
export * from "./print.ts"
export * from "./expr.ts"
export * from "./stmt.ts"
export * from "./loops.ts"
// Everything of funs.ts but the test-only single-emission log (`emissionLog`, `resetEmissionLog`).
export {
  assembleModule,
  callGraph,
  emitConstants,
  emitDeclarations,
  emitFunction,
  emitFunctionBlock,
  emitFunctions,
  emitProgram,
  errorTypeName,
  isPureBody,
  localRefusals,
  moduleContext,
  moduleRefusals,
  mutualGroups,
  programFacts,
  throwingFunctions,
  typeText,
} from "./funs.ts"
export type { DeclRefusal, FunctionEmission, ModuleEmission, ProgramEmission } from "./funs.ts"
export * from "./emit.ts"
export * from "./names.ts"
export * from "./types.ts"
export * from "./externals.ts"
export * from "./shapes.ts"
// The Lean spellings are `lean-names.ts`'s; the package exports the root check, the default root and the module identity.
export { DEFAULT_LEAN_ROOT, leanRootProblem, moduleIdentity } from "./lean-names.ts"
export type { DeclarationNames, LayoutProblem, LeanNames } from "./lean-names.ts"
export * from "./sourcemap.ts"
export const VERSION = "0.0.0" as const

/** The door of the Lean toolchain module for who judges a library Lean has built: the audit, the scan of the sources, and the
 * introspection. Each takes the toolchain to ask, so none of them is loaded to start Lean. */
export { auditLibrary, formatAuditFinding, withFindings } from "./audit.ts"
export type { LeanAudit, LeanAuditFinding } from "./audit.ts"
export { alteredLine, alteredModules, lakeHash } from "./built.ts"
export { changedFiles, misplacedModules, workspaceMarks } from "./compiled.ts"
export type { FileMarks } from "./compiled.ts"
export { JUDGE, compiledJudge, judgeBuilt, withCompiledJudge, withJudge } from "./judge-library.ts"
export { ALLOWED_AXIOMS, FORBIDDEN_EXTENSIONS, kernelAuditProgram, parseKernelAudit } from "./kernel-audit.ts"
export type { AuditFinding, AuditSummary, KernelAudit } from "./kernel-audit.ts"
export { CHAR_LITERAL, blankText, isIdFirst, isIdRest, moduleSources, scanSources, sourceFiles } from "./source-scan.ts"
export type { SourceFinding } from "./source-scan.ts"
export { introspect, introspectionProgram, parseIntrospection } from "./introspect.ts"
export type {
  Introspection,
  IntrospectionFailure,
  IntrospectionRequest,
  IntrospectedDecl,
  IntrospectedHypDef,
  IntrospectedHypothesis,
  IntrospectedKernel,
  IntrospectedStops,
  IntrospectedTheorem,
  TheoremInput,
} from "./introspect.ts"
export { mayBeMissing, saidOfNothing } from "./says-nothing.ts"
export { auditAndIntrospect, auditedLibraries, verdictProgram } from "./verdict.ts"
export type { Verdict } from "./verdict.ts"

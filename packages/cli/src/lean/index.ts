/** The Lean toolchain module: the only door (D-12 L3). A dependency-free
 * leaf (L2): it imports `node:` built-ins and its own files only. */
export { resolveLake, toolchainHint, LeanToolchainMissing } from "./discovery.ts"
export type { LakeBinary } from "./discovery.ts"
export { processToolchain, LeanToolchainError, LeanToolchainTimeout } from "./toolchain.ts"
export type { LeanToolchain, LeanProgram, LeanRun, LeanDiagnostic } from "./toolchain.ts"
export { parseLeanDiagnostics } from "./diagnostics.ts"
export { toolchainVersion, checkToolchainVersion, checkToolchainVersionAsync, LeanToolchainMismatch } from "./version.ts"
export { auditLibrary, formatAuditFinding } from "./audit.ts"
export type { LeanAudit, LeanAuditFinding } from "./audit.ts"
export { readLakefile, auditPackages } from "./lakefile.ts"
export type { Lakefile, WorkspaceFinding } from "./lakefile.ts"
export { scanSources, sourceFiles, moduleSources } from "./source-scan.ts"
export type { SourceFinding } from "./source-scan.ts"
export { ALLOWED_AXIOMS, kernelAuditProgram, parseKernelAudit } from "./kernel-audit.ts"
export type { AuditFinding, AuditSummary, KernelAudit } from "./kernel-audit.ts"
export { introspect, introspectionProgram, parseIntrospection } from "./introspect.ts"
export type {
  Introspection,
  IntrospectionFailure,
  IntrospectionRequest,
  IntrospectedDecl,
  IntrospectedHypDef,
  IntrospectedHypothesis,
  IntrospectedKernel,
  IntrospectedStops, IntrospectedTheorem,
} from "./introspect.ts"
export { SCENARIO_FORMAT, UnrecordedLeanCall, decodeScenario, encodeScenario, materializeScenario, normalizeRun, sha256 } from "./scenario.ts"
export type { LeanScenario, RecordedCall } from "./scenario.ts"
export { recordedToolchain, recordingToolchain, checkingToolchain, firstDifference } from "./recorded.ts"
export { WORKSPACE_LAKEFILE_HEADER, checkWorkspace, prepareWorkspace } from "./workspace.ts"
export type { WorkspaceProblem, WorkspaceSpec } from "./workspace.ts"

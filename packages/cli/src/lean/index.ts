/** The Lean toolchain module: the only door (D-12 L3). A dependency-free
 * leaf (L2): it imports `node:` built-ins and its own files only. */
export { resolveLake, toolchainHint, LeanToolchainMissing } from "./discovery.ts"
export type { LakeBinary } from "./discovery.ts"
export { processToolchain, LeanToolchainError } from "./toolchain.ts"
export type { LeanToolchain, LeanProgram, LeanRun, LeanDiagnostic } from "./toolchain.ts"
export { parseLeanDiagnostics } from "./diagnostics.ts"
export { toolchainVersion, checkToolchainVersion, LeanToolchainMismatch } from "./version.ts"

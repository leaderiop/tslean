/** The Lean toolchain module, a dependency-free leaf (D-12 L2): it imports `node:` built-ins and its own files only. It has
 * five doors (L3), because a test file runs again when anything it loads has changed (T-P6-415): this one runs Lean, `start.ts`
 * starts it once, `judge.ts` judges a built library, `recording.ts` replays recorded runs, `package-copy.ts` copies the
 * packages of a user. `scripts/check-lean-seam.mjs` (L6)
 * holds what each may load. */
export { resolveLake, toolchainHint, LeanToolchainMissing } from "./discovery.ts"
export type { LakeBinary } from "./discovery.ts"
export { NotCarried } from "./carry.ts"
export { ownBuilt, withoutHash } from "./own-library.ts"
export { processToolchain, LeanToolchainError, LeanToolchainTimeout } from "./toolchain.ts"
export type { NoWall, Wall } from "./wall.ts"
export type { InspectOptions, Theirs } from "./adapter.ts"
export type { LeanToolchain, LeanStarter, LeanProgram, LeanRun, LeanInspection, LeanLibrary, LeanDiagnostic } from "./toolchain.ts"
export { parseLeanDiagnostics } from "./diagnostics.ts"
export { toolchainVersion, checkToolchainVersion, checkToolchainVersionAsync, isRelease, LeanToolchainMismatch } from "./version.ts"
export { HOLDS } from "./build-lock.ts"
export { giveUpKeptLibrary, settleKeptLibrary } from "./kept-library.ts"
export type { KeptLibrary } from "./kept-library.ts"
export { alteredLine, alteredProgram } from "./built.ts"
export { FolderChanges, settled } from "./settled.ts"
export { readLakefile, auditPackages } from "./lakefile.ts"
export type { Lakefile, WorkspaceFinding } from "./lakefile.ts"
export { WORKSPACE_LAKEFILE_HEADER, checkWorkspace, emptyWorkspace, foreignEntry, isInside, prepareProofs, prepareWorkspace, proofsWorkspace } from "./workspace.ts"
export type { WorkspaceProblem, WorkspaceSpec } from "./workspace.ts"

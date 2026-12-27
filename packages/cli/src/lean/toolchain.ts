import { toolchainOver } from "./adapter.ts"
import type { CallOptions, LeanToolchain } from "./adapter.ts"
import type { LakeBinary } from "./discovery.ts"
import { helperEnded, watchedCommand } from "./helper-watch.ts"

export { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
export type { LeanDiagnostic, LeanProgram, LeanRun, LeanToolchain } from "./adapter.ts"

/** The production adapter: every call is on the list of the watchdog (T-P6-391), so lake and the `lean` processes it starts
 * end with this process at once, however it ends, or plainly where there is no watchdog. */
export const processToolchain = (lake: LakeBinary, options: CallOptions = {}): LeanToolchain => toolchainOver({ start: watchedCommand, ended: helperEnded }, lake, options)

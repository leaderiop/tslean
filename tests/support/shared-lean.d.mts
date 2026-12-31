/** See shared-lean.mjs. */
export function sharedLean(...targets: readonly string[]): Promise<void>
export function sharedLeanIfBusy(...targets: readonly string[]): Promise<void>
export function builtIn(folder: string, targets: readonly string[], limitMs: number): Promise<void>

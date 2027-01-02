export declare const STILL_MS: number
export declare function goesWithTheRun(temporary?: string): boolean
export declare function removeAtEnd(folders: () => readonly string[]): void
/** The calls of `node:fs/promises` that a removal uses. */
type Disk = { readonly [Name in "lstat" | "readdir" | "rmdir" | "unlink"]: (...args: never[]) => Promise<unknown> }
export declare function removed(places: readonly string[], options?: { readonly stillMs?: number; readonly disk?: Partial<Disk>; readonly beats?: (look: () => void) => () => void }): Promise<void>

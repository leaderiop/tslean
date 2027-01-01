// Ambient declarations for the Node builtins the Lean toolchain module uses
// beyond the shared stubs (same pattern as `packages/cli/src/node-cli.d.ts`).
// They merge with the existing `node:fs` / `node:path` / `node:child_process`
// declarations.

declare module "node:fs" {
  export const constants: { readonly X_OK: number }
  export function accessSync(path: string, mode?: number): void
  export function statSync(path: string, options: { readonly throwIfNoEntry: false }): { isFile(): boolean; isDirectory(): boolean } | undefined
}

declare module "node:crypto" {
  export function randomBytes(size: number): { toString(encoding: "hex"): string }
}

declare module "node:os" {
  export function homedir(): string
  export function arch(): string
}

declare module "node:path" {
  export const delimiter: string
}

declare module "node:child_process" {
  export interface ExecFileSyncOptions {
    readonly env?: Readonly<Record<string, string | undefined>>
  }

  export interface CliSpawnResult {
    readonly signal?: string | null
  }
}

declare module "node:fs" {
  export function mkdirSync(path: string, options?: { readonly recursive?: boolean }): unknown
  export function realpathSync(path: string): string
  export function writeFileSync(path: string, data: Uint8Array, options?: { readonly mode: number }): void
  export function renameSync(from: string, to: string): void
  export function openSync(path: string, flags: "r" | "r+"): number
  export function fsyncSync(fd: number): void
  export function closeSync(fd: number): void
  export function statSync(path: string, options: { readonly bigint: true; readonly throwIfNoEntry: false }): { readonly ino: bigint; readonly size: bigint; readonly ctimeNs: bigint } | undefined
  export function statSync(path: string, options: { readonly bigint: true }): { readonly ino: bigint; readonly size: bigint; readonly ctimeNs: bigint }
}

// T-RUN-09: the bounded and interruptible oracle build.
declare module "node:fs" {
  export function rmSync(path: string, options: { readonly recursive?: boolean; readonly force?: boolean; readonly maxRetries?: number; readonly retryDelay?: number }): void
}

declare module "node:child_process" {
  export interface CliSpawnResult {
    readonly pid?: number
  }
  export function spawnSync(
    command: string,
    args: readonly string[],
    options: { readonly cwd?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly killSignal?: string; readonly detached?: boolean },
  ): CliSpawnResult
}

// T-P6-517: the store of built packages.
declare module "node:fs" {
  export function lstatSync(path: string): { readonly mode: number; readonly uid: number; readonly mtimeMs: number; isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }
  export function mkdirSync(path: string, options: { readonly mode: number }): unknown
  export function utimesSync(path: string, atime: Date, mtime: Date): void
}

declare module "node:os" {
  export function userInfo(): { readonly homedir: string; readonly uid: number }
}

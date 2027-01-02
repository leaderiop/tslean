// Minimal ambient declarations for the Node builtins the CLI uses
// (same pattern as `packages/front/src/write-fs.d.ts` and
// `packages/drt/src/node-runtime.d.ts`: the workspace typechecks against tiny
// stubs instead of the full @types/node). These merge with the existing
// `node:fs` declarations.

declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string
  export function readdirSync(path: string): readonly string[]
  export interface CliDirent {
    readonly name: string
    isDirectory(): boolean
    isFile(): boolean
  }
  export function readdirSync(path: string, options: { readonly withFileTypes: true }): readonly CliDirent[]
  export function rmSync(path: string, options?: { readonly recursive?: boolean; readonly force?: boolean }): void
  export function unlinkSync(path: string): void
  export function rmdirSync(path: string): void
  export function lstatSync(path: string): { isFile(): boolean; isDirectory(): boolean; isSymbolicLink(): boolean }
  export function symlinkSync(target: string, path: string): void
  export function copyFileSync(from: string, to: string): void
}

declare module "node:v8" {
  export function deserialize(bytes: Uint8Array): unknown
}

declare module "node:buffer" {
  export const Buffer: { from(text: string, encoding: "base64"): Uint8Array }
}

declare module "node:url" {
  export function pathToFileURL(path: string): { readonly href: string }
}

declare module "node:os" {
  export function tmpdir(): string
}

declare module "node:child_process" {
  export interface ExecFileSyncOptions {
    readonly cwd?: string
    readonly encoding?: "utf8"
    readonly stdio?: readonly ("pipe" | "inherit" | "ignore")[]
  }

  export interface ExecFileSyncException extends Error {
    readonly status?: number
    readonly stdout?: string
    readonly stderr?: string
  }

  export interface CliSpawnResult {
    readonly status: number | null
    readonly stdout: string
    readonly stderr: string
    readonly error?: Error
  }

  export function spawnSync(
    command: string,
    args: readonly string[],
    options: { readonly cwd?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly killSignal?: string; readonly env?: Readonly<Record<string, string | undefined>> },
  ): CliSpawnResult

  export function execFileSync(
    file: string,
    args: readonly string[],
    options?: ExecFileSyncOptions,
  ): string

  export interface ExecFileException extends Error {
    readonly code?: number | string
  }

  export function execFile(
    file: string,
    args: readonly string[],
    options: { readonly cwd?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly env?: Readonly<Record<string, string | undefined>> },
    callback: (error: ExecFileException | null, stdout: string, stderr: string) => void,
  ): unknown
}

declare const process: {
  readonly execPath: string
  readonly argv: readonly string[]
  readonly env: Readonly<Record<string, string | undefined>>
  cwd(): string
  hrtime: { readonly bigint: () => bigint }
  readonly pid: number
  kill(pid: number, signal?: string | number): true
  on(signal: string, listener: () => void): unknown
  removeListener(signal: string, listener: () => void): unknown
  exit(code: number): never
  readonly stdout: { write(chunk: string, callback: () => void): boolean }
  readonly stderr: { write(chunk: string, callback: () => void): boolean }
}

interface ImportMeta {
  readonly dirname: string
}

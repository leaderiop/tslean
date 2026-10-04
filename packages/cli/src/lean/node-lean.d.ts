// Ambient declarations for the Node builtins the Lean toolchain module uses
// beyond the shared stubs (same pattern as `packages/cli/src/node-cli.d.ts`).
// They merge with the existing `node:fs` / `node:path` / `node:child_process`
// declarations.

declare module "node:fs" {
  export const constants: { readonly X_OK: number }
  export function accessSync(path: string, mode?: number): void
  export function statSync(path: string, options: { readonly throwIfNoEntry: false }): { isFile(): boolean; isDirectory(): boolean } | undefined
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
}

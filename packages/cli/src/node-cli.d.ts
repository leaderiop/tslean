// Minimal ambient declarations for the Node builtins the CLI uses
// (same pattern as `packages/front/src/write-fs.d.ts` and
// `packages/drt/src/node-runtime.d.ts`: the workspace typechecks against tiny
// stubs instead of the full @types/node). These merge with the existing
// `node:fs` declarations.

declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string
  export function readdirSync(path: string): readonly string[]
  export function rmSync(path: string, options?: { readonly recursive?: boolean; readonly force?: boolean }): void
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

  export function execFileSync(
    file: string,
    args: readonly string[],
    options?: ExecFileSyncOptions,
  ): string
}

declare const process: {
  readonly execPath: string
  readonly argv: readonly string[]
  hrtime: { readonly bigint: () => bigint }
  exit(code: number): never
}

interface ImportMeta {
  readonly dirname: string
}

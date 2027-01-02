// Minimal ambient declarations for the Node builtins that `node-reads.ts` and its child use (as in `write-fs.d.ts`: the workspace typechecks
// against tiny stubs instead of the full @types/node). These merge with the existing declarations.

declare module "node:child_process" {
  export function spawnSync(
    command: string,
    args: readonly string[],
    options: { readonly input?: string; readonly encoding: "utf8"; readonly maxBuffer?: number; readonly timeout?: number; readonly env?: Readonly<Record<string, string | undefined>> },
  ): { readonly status: number | null; readonly stdout: string; readonly stderr: string; readonly error?: Error }
}

declare module "node:fs" {
  /** From a file descriptor. */
  export function readFileSync(file: number, encoding: "utf8"): string
  export function statSync(path: string, options: { readonly bigint: true; readonly throwIfNoEntry: false }): { readonly ino: bigint; readonly size: bigint; readonly ctimeNs: bigint } | undefined
}

declare module "node:path" {
  export function parse(path: string): { readonly root: string }
}

declare module "node:module" {
  export class SourceMap {
    constructor(payload: unknown)
    /** Both count from 0. `{}` where the map has no entry. */
    findEntry(line: number, column: number): { readonly originalLine?: number; readonly originalColumn?: number }
  }
}

declare module "node:vm" {
  /** Only with `--experimental-vm-modules`. */
  export class SourceTextModule {
    constructor(text: string)
  }
  export function compileFunction(text: string, parameters: readonly string[]): unknown
}

// Beside what the types of `packages/drt` say of it.
declare module "node:worker_threads" {
  export interface WorkerOptions {
    readonly stdout?: boolean
    readonly stderr?: boolean
    readonly resourceLimits?: { readonly stackSizeMb: number }
  }
}

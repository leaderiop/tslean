// Minimal ambient declarations for the Node builtins the DRT runner uses
// (same pattern as `packages/tsir/src/node-crypto.d.ts`: the workspace
// typechecks against tiny stubs instead of the full @types/node). This file
// merges with the existing `node:fs` stub; the rest are new modules.

declare module "node:worker_threads" {
  export interface WorkerOptions {
    readonly eval?: boolean
    readonly workerData?: unknown
  }

  export class Worker {
    constructor(source: string, options?: WorkerOptions)
    on(event: string, listener: (payload: unknown) => void): this
    terminate(): Promise<number>
  }
}

declare module "node:url" {
  export function pathToFileURL(path: string): { readonly href: string }
}

declare module "node:path" {
  export function isAbsolute(path: string): boolean
  export function resolve(...segments: readonly string[]): string
  export function join(...segments: readonly string[]): string
  export function dirname(path: string): string
  export function basename(path: string): string
}

declare module "node:os" {
  export function tmpdir(): string
}

declare module "node:fs" {
  export function mkdtempSync(prefix: string): string
  export function writeFileSync(path: string | URL, data: string): void
}

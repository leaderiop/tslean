// Ambient declarations for the two Node builtins the T-P0-47 tests use beyond the
// workspace's minimal stubs (the workspace typechecks against tiny stubs instead of
// the full @types/node; these merge with the existing `node:fs` declarations).

declare module "node:fs" {
  export function statSync(path: string): { isDirectory(): boolean }
}
declare module "node:module" {
  export const builtinModules: readonly string[]
  export function createRequire(url: string): { resolve(id: string): string }
}
declare module "node:inspector" {
  export class Session {
    connect(): void
    disconnect(): void
    post(method: string, params: object, answer: (error: Error | null, result: unknown) => void): void
  }
}
declare module "node:worker_threads" {
  interface WorkerOptions {
    readonly resourceLimits?: { readonly stackSizeMb: number }
  }
  export const parentPort: { postMessage(value: unknown): void } | null
  export const workerData: unknown
}

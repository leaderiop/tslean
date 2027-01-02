// Minimal ambient declarations for the Node builtins the DRT runner uses
// (same pattern as `packages/tsir/src/node-crypto.d.ts`: the workspace
// typechecks against tiny stubs instead of the full @types/node). This file
// merges with the existing `node:fs` stub; the rest are new modules.

declare module "node:worker_threads" {
  export interface WorkerOptions {
    readonly eval?: boolean
    readonly execArgv?: readonly string[]
    readonly env?: Readonly<Record<string, string | undefined>>
    readonly workerData?: unknown
    readonly transferList?: readonly unknown[]
  }

  export interface MessagePort {
    postMessage(value: unknown): void
    on(event: "message", listener: (value: unknown) => void): unknown
    unref(): void
    close(): void
  }
  export class MessageChannel {
    readonly port1: MessagePort
    readonly port2: MessagePort
  }
  export function receiveMessageOnPort(port: MessagePort): { readonly message: unknown } | undefined

  export class Worker {
    constructor(source: string | URL, options?: WorkerOptions)
    on(event: string, listener: (payload: unknown) => void): this
    postMessage(value: unknown): void
    terminate(): Promise<number>
    unref(): void
  }

  export const isMainThread: boolean
  export const workerData: unknown
  export const parentPort: { postMessage(value: unknown): void; on(event: "message", listener: (value: never) => void): unknown } | null
}

// T-P4-05: the DRT run drives the `tsl-oracle` process through pipes. The
// run casts `spawn` to `DrtSpawn` (other stubs declare narrower overloads).
declare module "node:child_process" {
  export interface DrtReadable {
    setEncoding(encoding: "utf8"): void
    on(event: "data", listener: (chunk: string) => void): unknown
  }
  export interface DrtChild {
    readonly pid?: number
    readonly stdin: { write(data: string): boolean; end(): void; on(event: "error", listener: (error: unknown) => void): unknown }
    readonly stdout: DrtReadable
    readonly stderr: DrtReadable
    on(event: "exit" | "close", listener: (code: number | null, signal: string | null) => void): unknown
    on(event: "error", listener: (error: Error) => void): unknown
    kill(signal: "SIGKILL"): boolean
  }
  export type DrtSpawn = (
    command: string,
    args: readonly string[],
    options: { readonly cwd: string; readonly detached?: boolean; readonly stdio: readonly ["pipe", "pipe", "pipe"] },
  ) => DrtChild
  export function spawn(command: string, args: readonly string[], options: { readonly cwd: string; readonly stdio: readonly ["pipe", "pipe", "pipe"] }): unknown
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
  export function writeSync(fd: number, data: string): number
}

// Minimal ambient declarations for the Node builtins `oracle.test.ts` uses
// (the workspace pattern — the cli package's `node-cli.d.ts`,
// `packages/drt/src/node-runtime.d.ts` — tiny stubs instead of @types/node).
// These merge with the other stubs of the same modules.

declare module "node:child_process" {
  export interface SpawnSyncResult {
    readonly status: number | null
    readonly stdout: string
    readonly stderr: string
  }
  export function spawnSync(
    command: string,
    args: readonly string[],
    options: { readonly cwd: string; readonly encoding: "utf8"; readonly timeout: number },
  ): SpawnSyncResult
  export interface OracleChild {
    readonly pid?: number
    readonly stdin: { write(data: string): boolean; end(): void }
    readonly stdout: unknown
    readonly stderr: { resume(): void }
    on(event: "exit", listener: () => void): this
    kill(signal: "SIGKILL"): boolean
  }
  export function spawn(
    command: string,
    args: readonly string[],
    options: { readonly cwd: string; readonly detached?: boolean; readonly stdio: readonly ["pipe", "pipe", "pipe"] },
  ): OracleChild
}

declare module "node:readline" {
  export function createInterface(options: { readonly input: unknown }): {
    on(event: "line", listener: (line: string) => void): unknown
  }
}

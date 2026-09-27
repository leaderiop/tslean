// Minimal ambient declarations for the Node builtins the registry discovery
// uses (same pattern as `packages/tsir/src/node-crypto.d.ts`: the workspace
// typechecks against tiny stubs instead of the full @types/node). These merge
// with the existing `node:fs` declarations.

declare module "node:fs" {
  export function readdirSync(path: string): string[]
  export function mkdtempSync(prefix: string): string
  export function rmSync(path: string, options?: { readonly force?: boolean; readonly recursive?: boolean }): void
}

declare module "node:os" {
  export function tmpdir(): string
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string
  export function pathToFileURL(path: string): { readonly href: string }
}

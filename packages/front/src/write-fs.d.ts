// Minimal ambient declarations for the Node builtins the TSIR serializer's
// artifact writer uses (same merge pattern as the registry and tsir stubs:
// the workspace typechecks against tiny stubs instead of the full
// @types/node). These merge with the existing `node:fs` declarations.

declare module "node:fs" {
  export function mkdirSync(path: string, options?: { readonly recursive?: boolean }): void
  export function writeFileSync(path: string, data: string, encoding?: "utf8"): void
}

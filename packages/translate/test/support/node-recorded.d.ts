// Minimal ambient declarations for the Node builtins the recordings of `recorded-program.ts` and `recorded-tsir.ts` use
// (the pattern of `node-oracle.d.ts`: tiny stubs instead of @types/node). They merge with the other stubs of a module.

declare module "node:fs" {
  export function readFileSync(path: string): Uint8Array
  export function appendFileSync(path: string, data: string): void
  export function readlinkSync(path: string): string
  interface CliDirent {
    isSymbolicLink(): boolean
  }
}

declare module "node:util" {
  export function isDeepStrictEqual(a: unknown, b: unknown): boolean
}

declare module "node:zlib" {
  export function gzipSync(data: string, options: { readonly level: number }): Uint8Array
  export function gunzipSync(data: Uint8Array): { toString(encoding: "utf8"): string }
}

declare module "node:crypto" {
  interface Hash {
    update(data: string, inputEncoding?: "utf8"): Hash
    update(data: Uint8Array): Hash
    digest(encoding: "hex"): string
  }

  export function createHash(algorithm: "sha256"): Hash
}

declare module "node:fs" {
  export function readFileSync(path: string | URL, encoding: "utf8"): string
  export function writeFileSync(path: string | URL, data: string, encoding: "utf8"): void
}

import { createHash } from "node:crypto"

import type { TsirModule, TsirProgram } from "./schema.ts"

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson)
  if (value !== null && typeof value === "object") {
    const object = value as Readonly<Record<string, unknown>>
    return Object.fromEntries(Object.keys(object).sort().map((key) => [key, sortJson(object[key])]))
  }
  return value
}

export function toCanonicalJson(value: unknown): string {
  const json = JSON.stringify(sortJson(value), null, 2)
  if (json === undefined) throw new TypeError("ts-lean internal error: canonical JSON value is not serializable")
  return `${json}\n`
}

export function contentHash(program: TsirProgram): string {
  const { contentHash: _ignored, ...hashInput } = program
  return createHash("sha256").update(toCanonicalJson(hashInput), "utf8").digest("hex")
}

/** sha256 (hex) of a module's canonical JSON: an evidence document names the
 * modules it is about by this hash, so evidence about another TSIR is stale
 * (D-08 §7). */
export function moduleHash(module: TsirModule): string {
  return createHash("sha256").update(toCanonicalJson(module), "utf8").digest("hex")
}

export function withContentHash(program: Omit<TsirProgram, "contentHash">): TsirProgram {
  const unhashed = { ...program, contentHash: "0".repeat(64) } satisfies TsirProgram
  return { ...unhashed, contentHash: contentHash(unhashed) }
}

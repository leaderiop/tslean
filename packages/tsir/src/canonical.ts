import { createHash } from "node:crypto"

import type { TsirModule, TsirProgram } from "./schema.ts"
import { closeSharedTypes } from "./shared-types.ts"

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJson)
  if (value !== null && typeof value === "object") {
    const object = value as Readonly<Record<string, unknown>>
    return Object.fromEntries(Object.keys(object).sort().map((key) => [key, sortJson(object[key])]))
  }
  return value
}

const isModule = (value: unknown): value is TsirModule =>
  typeof value === "object" && value !== null && "path" in value && "types" in value && Array.isArray(value.types) && "functions" in value && "constants" in value

/** A module or a program with its types written once ({@link closeSharedTypes}); any other value as it is. */
export function asWritten<A>(value: A): A
export function asWritten(value: unknown): unknown {
  if (isModule(value)) return closeSharedTypes(value)
  if (typeof value !== "object" || value === null || !("modules" in value) || !Array.isArray(value.modules)) return value
  return { ...value, modules: value.modules.map((module: unknown) => asWritten(module)) }
}

export function toCanonicalJson(value: unknown): string {
  const json = JSON.stringify(sortJson(asWritten(value)), null, 2)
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

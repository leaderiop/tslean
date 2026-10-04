import { createHash } from "node:crypto"

import { describe, expect, it } from "vitest"

import { moduleHash, toCanonicalJson, type TsirModule } from "../src/index.ts"

const base: TsirModule = {
  path: "a.ts",
  types: [],
  functions: [],
  constants: [],
  externals: [],
  assumptions: [],
}

describe("moduleHash (D-08 §7)", () => {
  it("is stable across key order", () => {
    const reordered = {
      assumptions: base.assumptions,
      externals: base.externals,
      constants: base.constants,
      functions: base.functions,
      types: base.types,
      path: base.path,
    } as TsirModule
    expect(moduleHash(reordered)).toBe(moduleHash(base))
  })

  it("differs when one field differs", () => {
    expect(moduleHash({ ...base, path: "b.ts" })).not.toBe(moduleHash(base))
    expect(moduleHash({ ...base, types: [{ id: "t:a#T" } as never] })).not.toBe(moduleHash(base))
  })

  it("is the sha256 hex of the canonical JSON", () => {
    const expected = createHash("sha256").update(toCanonicalJson(base)).digest("hex")
    expect(moduleHash(base)).toBe(expected)
    expect(moduleHash(base)).toMatch(/^[0-9a-f]{64}$/)
  })
})

import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  ACCEPTED_SCHEMA_VERSIONS,
  SCHEMA_VERSION,
  TSIR_0,
  TSIR_0_1,
  decodeTsirModule,
  decodeTsirProgram,
  encodeTsirProgram,
  toCanonicalJson,
} from "../src/index.ts"
import type { TsirProgram } from "../src/index.ts"

/* EL-COMP-005 §8 (CCR-EL-161, T-P0-59; CCR-EL-163, T-P0-58): producers
 * write `tsir/0.2`; decoders accept exactly `tsir/0.2`, `tsir/0.1` and
 * `tsir/0`, and refuse unknown versions and unknown keys at any depth. */

const sample = (): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Record<string, unknown>

const GOLDEN_DIR = new URL("../../../fixtures/golden/tsir/", import.meta.url)
const goldenModules = readdirSync(fileURLToPath(GOLDEN_DIR)).filter((f) => f.endsWith(".tsir.json")).sort()
const goldenManifest = JSON.parse(readFileSync(new URL("manifest.json", GOLDEN_DIR), "utf8")) as { readonly schemaVersion: unknown }

/** The first object (depth-first) whose `k` is `kind`. */
function findNode(value: unknown, kind: string): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findNode(item, kind)
      if (hit !== undefined) return hit
    }
  } else if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>
    if (object.k === kind) return object
    for (const child of Object.values(object)) {
      const hit = findNode(child, kind)
      if (hit !== undefined) return hit
    }
  }
  return undefined
}

describe("TSIR version spelling", () => {
  it("producers write tsir/0.2; the accepted range is exactly tsir/0.2, tsir/0.1 and tsir/0", () => {
    expect(SCHEMA_VERSION).toBe("tsir/0.2")
    expect(TSIR_0_1).toBe("tsir/0.1")
    expect(TSIR_0).toBe("tsir/0")
    expect([...ACCEPTED_SCHEMA_VERSIONS]).toEqual(["tsir/0.2", "tsir/0.1", "tsir/0"])
  })

  it("the committed sample is a tsir/0.2 document with a numbered local id", () => {
    expect(sample().schemaVersion).toBe("tsir/0.2")
    expect(decodeTsirProgram(sample()).schemaVersion).toBe("tsir/0.2")
    expect(JSON.stringify(sample())).toContain('"l:x#2"')
  })

  it("the golden manifest states the version of its envelope-less modules", () => {
    expect(goldenManifest.schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe("unknown versions are refused", () => {
  it.each(["tsir/0.3", "tsir/1", "tsir/0.1.0", "tsir/00", "TSIR/0.1", "", 0, null])("refuses schemaVersion %j", (version) => {
    expect(() => decodeTsirProgram({ ...sample(), schemaVersion: version })).toThrow(/unsupported TSIR schema version/)
  })

  it("refuses a document without schemaVersion", () => {
    const { schemaVersion: _dropped, ...rest } = sample()
    expect(() => decodeTsirProgram(rest)).toThrow(/unsupported TSIR schema version undefined/)
  })

  it("refuses a module decoded under an unknown version", () => {
    const module = (sample().modules as unknown[])[0]
    expect(() => decodeTsirModule("tsir/0.3", module)).toThrow(/unsupported TSIR schema version "tsir\/0\.3"/)
    expect(() => decodeTsirModule(undefined, module)).toThrow(/unsupported TSIR schema version/)
  })
})

describe("unknown keys are refused, never dropped", () => {
  it("refuses an unknown top-level key of a tsir/0.1 document", () => {
    expect(() => decodeTsirProgram({ ...sample(), extensions: {} })).toThrow(/excess property/)
  })

  it("refuses an unknown key on a module", () => {
    const doc = sample()
    const modules = doc.modules as Array<Record<string, unknown>>
    modules[0] = { ...modules[0], groups: [] }
    expect(() => decodeTsirProgram(doc)).toThrow(/excess property/)
  })

  it("refuses an unknown key on a function", () => {
    const doc = sample()
    const fn = ((doc.modules as Array<Record<string, unknown>>)[0]!.functions as Array<Record<string, unknown>>)[0]!
    fn.purity = "pure"
    expect(() => decodeTsirProgram(doc)).toThrow(/excess property/)
  })

  it("refuses an unknown key on a nested expression (a future extCall key)", () => {
    const doc = sample()
    const extCall = findNode(doc.modules, "extCall")
    expect(extCall).toBeDefined()
    extCall!.thisArg = extCall!.receiver ?? null
    expect(() => decodeTsirProgram(doc)).toThrow(/excess property/)
  })

  it("refuses an unknown key on a type and on a span", () => {
    const typed = sample()
    findNode(typed.modules, "array")!.frozen = true
    expect(() => decodeTsirProgram(typed)).toThrow(/excess property/)
    const spanned = sample()
    const constant = ((spanned.modules as Array<Record<string, unknown>>)[0]!.constants as Array<Record<string, unknown>>)[0]!
    constant.span = { ...(constant.span as object), endLine: 1 }
    expect(() => decodeTsirProgram(spanned)).toThrow(/excess property/)
  })

  it("refuses an unknown key in a module decoded on its own", () => {
    const module = { ...((sample().modules as unknown[])[0] as object), groups: [] }
    expect(() => decodeTsirModule(SCHEMA_VERSION, module)).toThrow(/excess property/)
  })

  it("the encoder refuses an unknown key instead of stripping it", () => {
    const decoded = decodeTsirProgram(sample())
    const polluted = { ...decoded, extensions: {} } as unknown as TsirProgram
    expect(() => encodeTsirProgram(polluted)).toThrow(/excess property/)
  })

  it("open maps stay open: compiler options and dependencies take any key", () => {
    const doc = sample()
    doc.project = { ...(doc.project as object), compilerOptions: { anyOptionAtAll: true } }
    doc.dependencies = { "some-new-package": "1.0.0" }
    expect(() => decodeTsirProgram(doc)).not.toThrow()
  })
})

describe("tsir/0 and tsir/0.1 are read losslessly as tsir/0.2", () => {
  it("a tsir/0.1 document decodes and re-encodes byte-identically", () => {
    const doc = { ...sample(), schemaVersion: TSIR_0_1 }
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe("tsir/0.1")
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it("a tsir/0 document decodes and re-encodes byte-identically", () => {
    const doc = { ...sample(), schemaVersion: TSIR_0 }
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe("tsir/0")
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it("a tsir/0 document still refuses unknown keys", () => {
    expect(() => decodeTsirProgram({ ...sample(), schemaVersion: TSIR_0, extensions: {} })).toThrow(/excess property/)
  })

  it.each(goldenModules)("golden %s decodes to the same value under tsir/0, tsir/0.1 and tsir/0.2", (name) => {
    const raw: unknown = JSON.parse(readFileSync(new URL(name, GOLDEN_DIR), "utf8"))
    const asCurrent = decodeTsirModule(SCHEMA_VERSION, raw)
    expect(decodeTsirModule(TSIR_0, raw)).toEqual(asCurrent)
    expect(decodeTsirModule(TSIR_0_1, raw)).toEqual(asCurrent)
    expect(toCanonicalJson(asCurrent)).toBe(toCanonicalJson(raw))
  })
})

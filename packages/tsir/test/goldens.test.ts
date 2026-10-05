import { describe, expect, it } from "vitest"
import { GOLDEN_VERSION, GoldenError, PROGRAM_INDEX, decodeGoldens, goldenFileName, toCanonicalJson } from "../src/index.ts"
import type { GoldenSource } from "../src/index.ts"
import { SCHEMA_VERSION } from "../src/schema.ts"
import type { TsirModule } from "../src/schema.ts"

const module_ = (path: string): TsirModule => ({ path, types: [], functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule

const manifestOf = (modules: readonly string[], over: Record<string, unknown> = {}): Record<string, unknown> => ({
  goldenVersion: GOLDEN_VERSION,
  schemaVersion: SCHEMA_VERSION,
  source: "fixtures/src",
  scope: "apps/",
  modules,
  refused: [],
  typeSpans: [],
  errorDiagnostics: [],
  realmReliances: [],
  ...over,
})

const sourceOf = (files: Readonly<Record<string, string>>): GoldenSource => ({
  list: () => Object.keys(files),
  read: (name) => {
    const text = files[name]
    if (text === undefined) throw new Error(`ENOENT ${name}`)
    return text
  },
})

/** A good directory over `paths`, with `over` replacing or adding files (`undefined` removes one). */
const dir = (paths: readonly string[], over: Record<string, string | undefined> = {}, manifest: Record<string, unknown> = manifestOf(paths)): GoldenSource => {
  const files: Record<string, string> = { "manifest.json": JSON.stringify(manifest) }
  for (const p of paths) files[goldenFileName(p)] = toCanonicalJson(module_(p))
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) delete files[k]
    else files[k] = v
  }
  return sourceOf(files)
}

const refusal = (source: GoldenSource): GoldenError => {
  try {
    decodeGoldens(source)
  } catch (e) {
    expect(e).toBeInstanceOf(GoldenError)
    return e as GoldenError
  }
  throw new Error("decodeGoldens did not refuse")
}

describe("goldenFileName", () => {
  it("flattens the module path into the canonical document name", () => {
    expect(goldenFileName("apps/x.ts")).toBe("apps__x.tsir.json")
    expect(goldenFileName("apps/deep/nested/y.ts")).toBe("apps__deep__nested__y.tsir.json")
    expect(goldenFileName("top.ts")).toBe("top.tsir.json")
  })
})

describe("decodeGoldens (an in-memory golden directory)", () => {
  it("decodes the manifest and every module it names, in manifest order", () => {
    const paths = ["apps/a.ts", "apps/deep/b.ts"]
    const { manifest, modules } = decodeGoldens(dir(paths))
    expect(manifest.modules).toEqual(paths)
    expect(modules.map((m) => m.path)).toEqual(paths)
  })

  it("tolerates the program index next to the module documents", () => {
    const { modules } = decodeGoldens(dir(["apps/a.ts"], { [PROGRAM_INDEX]: "{}" }))
    expect(modules.map((m) => m.path)).toEqual(["apps/a.ts"])
  })

  it("refuses a golden version other than the supported one, naming the manifest", () => {
    const e = refusal(dir(["apps/a.ts"], {}, manifestOf(["apps/a.ts"], { goldenVersion: "tsir-goldens/0" })))
    expect(e.message).toBe(`manifest.json: golden format "tsir-goldens/0" is not ${GOLDEN_VERSION}`)
    expect(e.file).toBe("manifest.json")
  })

  it("refuses a module document the manifest does not name (an orphan)", () => {
    const e = refusal(dir(["apps/a.ts"], { "apps__orphan.tsir.json": toCanonicalJson(module_("apps/orphan.ts")) }))
    expect(e.message).toBe("apps__orphan.tsir.json: module document not named by manifest.json")
  })

  it("does not take the program index for an orphan, but does when a module is named like it", () => {
    expect(() => decodeGoldens(dir(["apps/a.ts"], { [PROGRAM_INDEX]: "{}" }))).not.toThrow()
    // a manifest that names the index file as a module reads it as one (and fails to decode it)
    expect(refusal(dir(["program.ts"], { [PROGRAM_INDEX]: "{}" })).file).toBe(PROGRAM_INDEX)
  })

  it("decodes the manifest strictly: a missing key, an undeclared key and a mistyped key are refused", () => {
    const base = manifestOf(["apps/a.ts"])
    const { typeSpans: _drop, ...missing } = base
    expect(refusal(dir(["apps/a.ts"], {}, missing)).message).toBe('manifest.json: manifest: missing key "typeSpans"')
    expect(refusal(dir(["apps/a.ts"], {}, manifestOf(["apps/a.ts"], { extra: 1 }))).message).toBe('manifest.json: manifest: undeclared key "extra"')
    expect(refusal(dir(["apps/a.ts"], {}, manifestOf(["apps/a.ts"], { scope: 3 }))).message).toBe("manifest.json: scope: not a string")
    expect(refusal(dir(["apps/a.ts"], {}, manifestOf(["apps/a.ts"], { refused: [{ decl: "v:a.ts#f", codes: [], bogus: true }] }))).message).toBe('manifest.json: refused[0]: undeclared key "bogus"')
  })

  it("refuses a module document that holds another module than the manifest names", () => {
    const e = refusal(dir(["apps/a.ts"], { [goldenFileName("apps/a.ts")]: toCanonicalJson(module_("apps/other.ts")) }))
    expect(e.file).toBe("apps__a.tsir.json")
    expect(e.detail).toBe("holds module apps/other.ts, manifest names apps/a.ts")
  })

  it("refuses a named module whose document is absent or does not decode, naming the document", () => {
    expect(refusal(dir(["apps/a.ts"], { [goldenFileName("apps/a.ts")]: undefined })).file).toBe("apps__a.tsir.json")
    expect(refusal(dir(["apps/a.ts"], { [goldenFileName("apps/a.ts")]: '{"path":"apps/a.ts","bogus":1}' })).file).toBe("apps__a.tsir.json")
  })
})

// Every check of the strict manifest decoder, one failing input each (EL-COMP-005 §8.2).
describe("the strict manifest decoder, check by check", () => {
  const span = { file: "apps/a.ts", start: 0, end: 1, line: 1, column: 1 }
  const rows: Record<string, Record<string, unknown>> = {
    refused: { decl: "v:apps/a.ts#f", codes: ["TSL-E100"], span },
    typeSpans: { decl: "t:apps/a.ts#T", span },
    errorDiagnostics: { code: "TS2322", span },
    realmReliances: { decl: "v:apps/a.ts#f", assumption: "6", id: "a:realm.6", span },
  }
  const withManifest = (over: Record<string, unknown>): GoldenSource => dir(["apps/a.ts"], {}, manifestOf(["apps/a.ts"], over))
  const message = (over: Record<string, unknown>): string => {
    const e = refusal(withManifest(over))
    expect(e.file).toBe("manifest.json")
    return e.detail
  }
  const goodRows = Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, [r]]))

  it("accepts a manifest with every row type populated, and a refused row without its optional span", () => {
    expect(() => decodeGoldens(withManifest(goodRows))).not.toThrow()
    const { span: _s, ...bare } = rows.refused!
    expect(() => decodeGoldens(withManifest({ refused: [bare] }))).not.toThrow()
  })

  it("refuses a manifest that is not an object", () => {
    for (const bad of ["[]", "null", "3", '"x"']) {
      const e = refusal(sourceOf({ "manifest.json": bad }))
      expect(e.detail).toBe("manifest: not an object")
    }
  })

  it("refuses a missing top-level key, each one", () => {
    for (const k of Object.keys(manifestOf([]))) {
      const m = manifestOf(["apps/a.ts"])
      delete m[k]
      expect(refusal(dir(["apps/a.ts"], {}, m)).detail, k).toBe(`manifest: missing key ${JSON.stringify(k)}`)
    }
  })

  it("refuses a top-level string key that is not a string, each one", () => {
    for (const k of ["goldenVersion", "schemaVersion", "source", "scope"]) expect(message({ [k]: 1 }), k).toBe(`${k}: not a string`)
  })

  it("refuses a top-level array key that is not an array, and a non-string module name", () => {
    for (const k of ["modules", "refused", "typeSpans", "errorDiagnostics", "realmReliances"]) expect(message({ [k]: {} }), k).toBe(`${k}: not an array`)
    expect(message({ modules: ["apps/a.ts", 4] })).toBe("modules[1]: not a string")
  })

  it("refuses a refused row with a bad shape: not an object, missing key, undeclared key, bad decl, codes, codes item", () => {
    expect(message({ refused: [null] })).toBe("refused[0]: not an object")
    expect(message({ refused: [[]] })).toBe("refused[0]: not an object")
    expect(message({ refused: [{ codes: [] }] })).toBe('refused[0]: missing key "decl"')
    expect(message({ refused: [{ decl: "d" }] })).toBe('refused[0]: missing key "codes"')
    expect(message({ refused: [{ decl: "d", codes: [], x: 1 }] })).toBe('refused[0]: undeclared key "x"')
    expect(message({ refused: [{ decl: 1, codes: [] }] })).toBe("refused[0].decl: not a string")
    expect(message({ refused: [{ decl: "d", codes: "c" }] })).toBe("refused[0].codes: not an array")
    expect(message({ refused: [{ decl: "d", codes: ["c", 2] }] })).toBe("refused[0].codes[1]: not a string")
  })

  it("refuses a row of each type with a missing, undeclared or mistyped field", () => {
    for (const [kind, row] of Object.entries(rows)) {
      expect(message({ [kind]: [null] }), kind).toBe(`${kind}[0]: not an object`)
      for (const k of Object.keys(row).filter((x) => !(kind === "refused" && x === "span"))) {
        const { [k]: _gone, ...rest } = row
        expect(message({ [kind]: [rest] }), `${kind}.${k}`).toBe(`${kind}[0]: missing key ${JSON.stringify(k)}`)
      }
      expect(message({ [kind]: [{ ...row, extra: 1 }] }), kind).toBe(`${kind}[0]: undeclared key "extra"`)
      for (const k of Object.keys(row).filter((x) => x !== "span" && x !== "codes")) expect(message({ [kind]: [{ ...row, [k]: 7 }] }), `${kind}.${k}`).toBe(`${kind}[0].${k}: not a string`)
    }
  })

  it("refuses a malformed span in each of the four places, field by field", () => {
    for (const [kind, row] of Object.entries(rows)) {
      const at = `${kind}[0].span`
      const bad = (s: unknown): string => message({ [kind]: [{ ...row, span: s }] })
      expect(bad(null), kind).toBe(`${at}: not an object`)
      expect(bad([]), kind).toBe(`${at}: not an object`)
      expect(bad({ ...span, file: 3 }), kind).toBe(`${at}.file: not a string`)
      expect(bad({ ...span, extra: 1 }), kind).toBe(`${at}: undeclared key "extra"`)
      for (const k of Object.keys(span)) {
        const { [k as keyof typeof span]: _gone, ...rest } = span
        expect(bad(rest), `${kind}.${k}`).toBe(`${at}: missing key ${JSON.stringify(k)}`)
      }
      for (const k of ["start", "end", "line", "column"]) {
        for (const v of [1.5, "1", null, Number.NaN]) expect(bad({ ...span, [k]: v }), `${kind}.${k}=${String(v)}`).toBe(`${at}.${k}: not an integer`)
      }
    }
  })
})

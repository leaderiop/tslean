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

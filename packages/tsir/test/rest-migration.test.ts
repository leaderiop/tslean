import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { SCHEMA_VERSION, TSIR_0, TSIR_0_1, TSIR_0_2, TSIR_0_3, TSIR_0_4, TSIR_0_5, decodeTsirModule, decodeTsirProgram, encodeTsirProgram, toCanonicalJson } from "../src/index.ts"

/* T-CHK-25 (CCR-EL-239, EL-COMP-005 §8.1): `tsir/0.6` adds the rest flag, `rest: true` on the LAST parameter of a function or
 * lambda and on a `fn` type whose last parameter is the rest list. The migration mirrors `form-migration.test.ts`:
 *  (a) the pre-bump goldens (`fixtures/tsir-0.5`) decode under `tsir/0.5` losslessly, with no rest anywhere (absent = false);
 *  (b) every current golden relabelled as an older version decodes to the same value, and re-encodes to the same bytes;
 *  (c) an older consumer refuses the new key, on a parameter and on a function type, in every older spelling;
 *  (d) a malformed flag (not last, not a list, `false`, on an empty parameter list) fails the decode in the current version;
 *  (e) a rest document round-trips byte for byte. */

const GOLDEN_DIR = new URL("../../../fixtures/golden/tsir/", import.meta.url)
const FIXTURE_DIR = new URL("fixtures/tsir-0.5/", import.meta.url)
const readJson = (url: URL): unknown => JSON.parse(readFileSync(url, "utf8"))
const modulesIn = (dir: URL): readonly string[] => readdirSync(fileURLToPath(dir)).filter((f) => f.endsWith(".tsir.json")).sort()

type Json = Record<string, unknown>

const goldenNames = modulesIn(GOLDEN_DIR)
/** A golden module without its type declaration spans (`tsir/0.10`, T-P0-27): every older spelling this file reads it
 * under refuses them, and they are a location, never part of what a migration compares (`version.test.ts` covers them). */
const withoutTypeSpans = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map(({ span: _span, ...decl }) => decl) })
/** A golden module without its instance links (`tsir/0.11`, T-P4-17): refused under every older spelling, like the spans. */
const withoutInstanceLinks = (module: unknown): unknown => ({ ...(module as Json), functions: ((module as Json)["functions"] as Json[]).map(({ instanceOf: _link, ...fn }) => fn) })
/** A golden module without the marker of an optional field that admits `undefined` (`tsir/0.19`, T-P6-277): refused under
 * every older spelling, like the spans. */
const withoutUndefinedMarkers = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map((decl) => (decl["k"] !== "record" ? decl : { ...decl, fields: (decl["fields"] as Json[]).map(({ admitsUndefined: _marker, ...field }) => field) })) })
/** A golden module without the constants of a record (`tsir/0.20`, T-P6-279) and the mark of a class that `new` gives no values (`tsir/0.21`,
 * T-P6-659): refused under every older spelling, like the spans. */
const withoutConstants = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map(({ constants: _constants, noConstruction: _mark, ...decl }) => decl) })
/** A golden without the plain-object marker of a `map` type (`tsir/0.14`, T-P2-158): refused under every older spelling,
 * like the spans; an older producer wrote a `Record<string, V>` as the unmarked `map`. */
const withoutPlainMarkers = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(withoutPlainMarkers)
    : value !== null && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).filter(([k]) => !((value as Json)["k"] === "map" && k === "plain")).map(([k, v]) => [k, withoutPlainMarkers(v)]))
      : value
/** A golden module without the seventh to ninth realm assumptions (T-P6-52, T-P6-54, T-P6-322, spec 007 §10) and without those of
 * the constants that no code outside writes (T-P6-302, spec 007 §9), of the keyed reads (T-P6-498), of the declaration files (T-P6-554), of the installed `effect` (T-P6-804), of the code that nobody read (T-P6-521) and of the writes that the source does not show (T-P6-490): the pre-bump fixtures were
 * written before they existed; they are statements of the module, not nodes a migration derives (`ownership-realm.test.ts`,
 * `reads-across-foreign-code.test.ts`, `keyed-reads-of-the-project.test.ts` and `changed-built-in.test.ts` pin them). The first has the words of
 * those fixtures (T-P6-852 has added native code to it). */
const withoutLaterAssumptions = (module: unknown): unknown => ({ ...(module as Json), assumptions: ((module as Json)["assumptions"] as Json[]).map((a) => (a["id"] === "a:realm.1" ? { ...a, note: "builtins unmodified" } : a)).filter((a) => !["a:realm.7", "a:realm.8", "a:realm.9", "a:realm.10"].includes(a["id"] as string) && !/^a:(?:(?:unwritten|keyed-reads|declared-types|installed-effect)\.|unread-code(?:\.|$)|realm\.1\.(?:.+\.)?unshown$)/.test(String(a["id"]))) })
const goldens = new Map(goldenNames.map((name) => [name, withoutLaterAssumptions(withoutPlainMarkers(withoutConstants(withoutUndefinedMarkers(withoutInstanceLinks(withoutTypeSpans(readJson(new URL(name, GOLDEN_DIR))))))))] as const))
const allTypes = [...goldens.values()].flatMap((module) => (module as { readonly types: never[] }).types)

const span = { file: "src/sample.ts", start: 0, end: 1, line: 1, column: 1 }
const num = { k: "num" }
const list = { k: "array", elem: num, readonly: false }
const restFnType = { k: "fn", params: [list], result: num, throws: null, rest: true }
const leadingRestFnType = { k: "fn", params: [num, list], result: num, throws: null, rest: true }
const effects = { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }

/** A module with one rest declaration, one rest lambda (a constant of a rest function type) and a parameter typed by a rest function type. */
function restModule(): Json {
  const restParam = { id: "l:xs", name: "xs", type: list, rest: true }
  return {
    path: "src/sample.ts",
    types: [],
    functions: [
      {
        id: "v:src/sample.ts#sum", name: "sum", exported: true, typeParams: [], params: [restParam], result: num, throws: null, effects,
        ownership: null, body: [{ k: "return", value: { k: "lit", value: 0, type: num, span } }], span, specs: null,
      },
      {
        id: "v:src/sample.ts#take", name: "take", exported: true, typeParams: [], params: [{ id: "l:f", name: "f", type: leadingRestFnType }], result: num, throws: null, effects,
        ownership: null, body: [{ k: "return", value: { k: "lit", value: 0, type: num, span } }], span, specs: null,
      },
    ],
    constants: [{
      id: "v:src/sample.ts#lam", name: "lam", exported: true, type: restFnType, span,
      value: { k: "lambda", params: [restParam], body: { k: "lit", value: 0, type: num, span }, captures: [], type: restFnType, span },
    }],
    externals: [],
    assumptions: [],
  }
}

const programOf = (version: string, modules: readonly unknown[]): Json => ({
  schemaVersion: version,
  project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
  dependencies: {},
  modules,
  diagnostics: [],
  contentHash: "0".repeat(64),
})

const OLDER = [TSIR_0_5, TSIR_0_4, TSIR_0_3, TSIR_0_2, TSIR_0_1, TSIR_0] as const

/** Every `rest` key of a JSON document, in document order. */
function restKeys(value: unknown, out: unknown[] = []): unknown[] {
  if (Array.isArray(value)) for (const item of value) restKeys(item, out)
  else if (value !== null && typeof value === "object") {
    if ("rest" in (value as Json)) out.push((value as Json)["rest"])
    for (const child of Object.values(value)) restKeys(child, out)
  }
  return out
}

describe("(a) a tsir/0.5 document reads losslessly: no parameter is rest in it", () => {
  const fixtures = modulesIn(FIXTURE_DIR)

  it("the 0.5 fixtures are the pre-bump goldens, with their original manifest version", () => {
    expect((readJson(new URL("manifest.json", FIXTURE_DIR)) as Json)["schemaVersion"]).toBe(TSIR_0_5)
    expect(fixtures.length).toBeGreaterThanOrEqual(2)
    for (const name of fixtures) expect(restKeys(readJson(new URL(name, FIXTURE_DIR))), name).toEqual([])
  })

  it.each(fixtures)("(a) fixture %s decodes under tsir/0.5 and is the current golden, node for node", (name) => {
    const decoded = decodeTsirModule(TSIR_0_5, readJson(new URL(name, FIXTURE_DIR)))
    expect(decoded).toEqual(decodeTsirModule(SCHEMA_VERSION, goldens.get(name)))
    expect(toCanonicalJson(decoded)).toBe(toCanonicalJson(readJson(new URL(name, FIXTURE_DIR))))
  })

  it("the golden manifest states the current version (SCHEMA_VERSION), the fixture manifest the previous one", () => {
    expect((readJson(new URL("manifest.json", GOLDEN_DIR)) as Json)["schemaVersion"]).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).not.toBe(TSIR_0_5)
  })
})

describe("(b) every golden decodes under every older spelling to the same value, and carries no rest", () => {
  it("no current golden module carries a rest flag (the corpus has no rest function); absent means false", () => {
    for (const [name, module] of goldens) expect(restKeys(module), name).toEqual([])
  })

  it.each([TSIR_0_5, TSIR_0_4, TSIR_0_3])("the goldens, relabelled %s, decode to the modules of the current spelling and re-encode to the same bytes", (version) => {
    const current = decodeTsirProgram(programOf(SCHEMA_VERSION, goldenNames.map((name) => goldens.get(name))))
    const older = decodeTsirProgram(programOf(version, goldenNames.map((name) => goldens.get(name))))
    expect(older.schemaVersion).toBe(version)
    expect(older.modules).toEqual(current.modules)
    expect(toCanonicalJson(encodeTsirProgram(older).modules)).toBe(toCanonicalJson(encodeTsirProgram(current).modules))
  })

  it("a module decode states its container's version and the same module reads under the current one", () => {
    for (const name of goldenNames.slice(0, 6)) {
      for (const version of [TSIR_0_5, TSIR_0_4, TSIR_0_3]) expect(decodeTsirModule(version, goldens.get(name), { types: allTypes }), `${name} ${version}`).toEqual(decodeTsirModule(SCHEMA_VERSION, goldens.get(name)))
    }
  })
})

describe("(e) a rest document round-trips", () => {
  it("a rest declaration, a rest lambda and a rest function type decode, keep the flag, and re-encode to the same bytes", () => {
    const doc = programOf(SCHEMA_VERSION, [restModule()])
    const decoded = decodeTsirProgram(doc)
    const [sum, take] = decoded.modules[0]!.functions
    expect(sum!.params[0]!.rest).toBe(true)
    expect(take!.params[0]!.type).toMatchObject({ k: "fn", rest: true })
    const lambda = decoded.modules[0]!.constants[0]!.value
    expect(lambda.k === "lambda" && lambda.params[0]!.rest).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
    expect(restKeys(doc)).toEqual([true, true, true, true, true])
  })

  it("the same module decodes as a module under the current version", () => {
    expect(decodeTsirModule(SCHEMA_VERSION, restModule()).functions).toHaveLength(2)
  })

  it("a parameter before the rest list carries no flag (leading-plus-rest): only the last parameter does", () => {
    const module = restModule()
    const fn = (module["functions"] as Json[])[0]!
    fn["params"] = [{ id: "l:a", name: "a", type: num }, { id: "l:xs", name: "xs", type: list, rest: true }]
    expect(decodeTsirModule(SCHEMA_VERSION, module).functions[0]!.params.map((p) => p.rest)).toEqual([undefined, true])
  })
})

describe("(c) an older consumer refuses the new key, on a parameter and on a function type", () => {
  const plainFn = { k: "fn", params: [list], result: num, throws: null }
  const fnDecl = (name: string, params: Json[]): Json => ({
    id: `v:src/sample.ts#${name}`, name, exported: true, typeParams: [], params, result: num, throws: null, effects,
    ownership: null, body: [{ k: "return", value: { k: "lit", value: 0, type: num, span } }], span, specs: null,
  })
  const moduleOf = (functions: Json[], constants: Json[] = []): Json => ({ path: "src/sample.ts", types: [], functions, constants, externals: [], assumptions: [] })
  /** Exactly one rest flag in the document, at the place named. */
  const withOnly = (what: "declaration" | "lambda" | "type"): Json => {
    if (what === "declaration") return moduleOf([fnDecl("sum", [{ id: "l:xs", name: "xs", type: list, rest: true }])])
    if (what === "lambda") {
      const lambda = { k: "lambda", params: [{ id: "l:xs", name: "xs", type: list, rest: true }], body: { k: "lit", value: 0, type: num, span }, captures: [], type: plainFn, span }
      return moduleOf([], [{ id: "v:src/sample.ts#lam", name: "lam", exported: true, type: plainFn, span, value: lambda }])
    }
    return moduleOf([fnDecl("take", [{ id: "l:f", name: "f", type: restFnType }])])
  }

  it.each(OLDER)("a %s document with a rest parameter of a declaration is refused, as a program and as a module", (version) => {
    const module = withOnly("declaration")
    expect(restKeys(module)).toEqual([true])
    expect(() => decodeTsirProgram(programOf(version, [module]))).toThrow(new RegExp(`${version.replace(/[./]/g, "\\$&")} document does not carry the rest flag on parameter l:xs`))
    expect(() => decodeTsirModule(version, module, { types: allTypes })).toThrow(/does not carry the rest flag/)
  })

  it.each(OLDER)("a %s document with a rest parameter of a lambda is refused", (version) => {
    const module = withOnly("lambda")
    expect(restKeys(module)).toEqual([true])
    expect(() => decodeTsirProgram(programOf(version, [module]))).toThrow(/does not carry the rest flag on parameter l:xs/)
  })

  it.each(OLDER)("a %s document with a rest function type is refused", (version) => {
    const module = withOnly("type")
    expect(restKeys(module).length).toBeGreaterThan(0)
    expect(() => decodeTsirProgram(programOf(version, [module]))).toThrow(/does not carry the rest flag on a function type/)
    expect(() => decodeTsirModule(version, module, { types: allTypes })).toThrow(/does not carry the rest flag on a function type/)
  })

  it("the same documents are accepted under the current version (the control)", () => {
    for (const what of ["declaration", "lambda", "type"] as const) expect(() => decodeTsirProgram(programOf(SCHEMA_VERSION, [withOnly(what)])), what).not.toThrow()
  })
})

describe("(d) a malformed rest flag fails the decode in the current version", () => {
  const mutate = (change: (module: Json) => void): Json => {
    const module = restModule()
    change(module)
    return programOf(SCHEMA_VERSION, [module])
  }
  const params = (module: Json, index = 0): Json[] => (module["functions"] as Json[])[index]!["params"] as Json[]

  it("a flag on a parameter that is not the last", () => {
    const doc = mutate((m) => { params(m).unshift({ id: "l:a", name: "a", type: list, rest: true }) })
    expect(() => decodeTsirProgram(doc)).toThrow(/parameter l:a carries the rest flag but is not the last parameter/)
  })

  it("a flag on a parameter that is not a list", () => {
    const doc = mutate((m) => { params(m)[0]!["type"] = num })
    expect(() => decodeTsirProgram(doc)).toThrow(/rest parameter l:xs must be array-typed/)
  })

  it("a lambda rest parameter is held to the same rule", () => {
    const doc = mutate((m) => { ;((m["constants"] as Json[])[0]!["value"] as Json)["params"] = [{ id: "l:xs", name: "xs", type: num, rest: true }] })
    expect(() => decodeTsirProgram(doc)).toThrow(/rest parameter l:xs must be array-typed/)
  })

  it("a function type with the flag whose last parameter is not a list, and one with no parameter", () => {
    expect(() => decodeTsirProgram(mutate((m) => { params(m, 1)[0]!["type"] = { ...restFnType, params: [num] } }))).toThrow(/must end in an array parameter/)
    expect(() => decodeTsirProgram(mutate((m) => { params(m, 1)[0]!["type"] = { ...restFnType, params: [] } }))).toThrow(/must end in an array parameter/)
  })

  it.each([false, null, "true", 1, {}])("rest: %j is refused (only `true` or absent), as a parameter and as a function type", (value) => {
    expect(() => decodeTsirProgram(mutate((m) => { params(m)[0]!["rest"] = value }))).toThrow()
    expect(() => decodeTsirProgram(mutate((m) => { params(m, 1)[0]!["type"] = { ...restFnType, rest: value } }))).toThrow()
  })

  it("an unknown key next to the flag is still refused (strict decode)", () => {
    expect(() => decodeTsirProgram(mutate((m) => { params(m)[0]!["variadic"] = true }))).toThrow()
  })
})

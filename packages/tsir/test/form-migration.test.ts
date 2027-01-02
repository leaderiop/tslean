import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { FORM_IDS, builtinRef, builtinRow, declResolver, deriveLibCallForm, libCallThrows } from "../src/builtins/index.ts"
import { SCHEMA_VERSION, TSIR_0_2, decodeTsirModule, decodeTsirProgram } from "../src/index.ts"
import type { TsirExpr } from "../src/index.ts"
import type { TypeResolver } from "../src/builtins/index.ts"

/** The form the checker-free derivation selects (the migration's rule), `null` for a `pkg:` model or no accepting form. */
const derivedForm = (expr: Extract<TsirExpr, { readonly k: "libCall" }>, types: TypeResolver) => {
  const derived = deriveLibCallForm(expr, types)
  return derived !== undefined && derived.k === "form" ? derived.form.id : null
}

/* T-BLT-06 (D-03 §6, EL-COMP-005 §8.2): `tsir/0.3` records the selected call form on every `libCall`; a
 * `tsir/0.2` document reads losslessly because the decoder derives each ES form with `selectForm` over the
 * TSIR types alone. The goldens are the proof that the checker-free derivation agrees with the front's
 * checker-assisted selection on every corpus call. */

const GOLDEN_DIR = new URL("../../../fixtures/golden/tsir/", import.meta.url)
const FIXTURE_DIR = new URL("fixtures/tsir-0.2/", import.meta.url)
const readJson = (url: URL): unknown => JSON.parse(readFileSync(url, "utf8"))
const modulesIn = (dir: URL): readonly string[] => readdirSync(fileURLToPath(dir)).filter((f) => f.endsWith(".tsir.json")).sort()

type Json = Record<string, unknown>

/** Every `libCall` node of a JSON document, in document order. */
function libCalls(value: unknown, out: Json[] = []): Json[] {
  if (Array.isArray(value)) for (const item of value) libCalls(item, out)
  else if (value !== null && typeof value === "object") {
    if ((value as Json)["k"] === "libCall") out.push(value as Json)
    for (const child of Object.values(value)) libCalls(child, out)
  }
  return out
}

function stripForms(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripForms)
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Json).filter(([key]) => key !== "form").map(([key, child]) => [key, stripForms(child)]))
  }
  return value
}

const goldenNames = modulesIn(GOLDEN_DIR)
/** A golden module without its type declaration spans (`tsir/0.10`, T-P0-27): every older spelling this file reads it
 * under refuses them, and they are a location, never part of what a migration compares (`version.test.ts` covers them). */
const withoutTypeSpans = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map(({ span: _span, ...decl }) => decl) })
/** A golden module without its instance links (`tsir/0.11`, T-P4-17): refused under every older spelling, like the spans. */
const withoutInstanceLinks = (module: unknown): unknown => ({ ...(module as Json), functions: ((module as Json)["functions"] as Json[]).map(({ instanceOf: _link, ...fn }) => fn) })
/** A JSON value without the plain-object marker of its `map` types (`tsir/0.14`, T-P2-158): refused under every older
 * spelling, like the spans; `version.test.ts` and `record-plain-map-codec.test.ts` pin the marker itself. */
function withoutPlainMarkers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutPlainMarkers)
  if (value !== null && typeof value === "object") {
    const isMap = (value as Json)["k"] === "map"
    return Object.fromEntries(Object.entries(value as Json).filter(([key]) => !(isMap && key === "plain")).map(([key, child]) => [key, withoutPlainMarkers(child)]))
  }
  return value
}
/** A golden module without the marker of an optional field that admits `undefined` (`tsir/0.19`, T-P6-277): refused under
 * every older spelling, like the spans; `optional-undefined-marker.test.ts` pins the marker itself. */
const withoutUndefinedMarkers = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map((decl) => (decl["k"] !== "record" ? decl : { ...decl, fields: (decl["fields"] as Json[]).map(({ admitsUndefined: _marker, ...field }) => field) })) })
/** A golden module without the constants of a record (`tsir/0.20`, T-P6-279) and the mark of a class that `new` gives no values (`tsir/0.21`,
 * T-P6-659): refused under every older spelling, like the spans. */
const withoutConstants = (module: unknown): unknown => ({ ...(module as Json), types: ((module as Json)["types"] as Json[]).map(({ constants: _constants, noConstruction: _mark, ...decl }) => decl) })
/** A golden module without the seventh to tenth realm assumptions (T-P6-52, T-P6-54, T-P6-322, T-P6-514, spec 007 §10) and without those of
 * the constants that no code outside writes (T-P6-302, spec 007 §9), of the keyed reads (T-P6-498), of the declaration files (T-P6-554), of the installed `effect` (T-P6-804), of the code that nobody read (T-P6-521) and of the writes that the source does not show (T-P6-490): the pre-bump fixtures were
 * written before they existed; they are statements of the module, not nodes a migration derives (`ownership-realm.test.ts`,
 * `reads-across-foreign-code.test.ts`, `keyed-reads-of-the-project.test.ts` and `changed-built-in.test.ts` pin them). The first assumption has the words
 * of those fixtures: T-P6-852 has added native code to it, and a migration changes no note. */
const withoutLaterAssumptions = (module: unknown): unknown => ({ ...(module as Json), assumptions: ((module as Json)["assumptions"] as Json[]).map((a) => (a["id"] === "a:realm.1" ? { ...a, note: "builtins unmodified" } : a)).filter((a) => !["a:realm.7", "a:realm.8", "a:realm.9", "a:realm.10"].includes(a["id"] as string) && !/^a:(?:(?:unwritten|keyed-reads|declared-types|installed-effect)\.|unread-code(?:\.|$)|realm\.1\.(?:.+\.)?unshown$)/.test(String(a["id"]))) })
const goldens = new Map(goldenNames.map((name) => [name, withoutLaterAssumptions(withoutPlainMarkers(withoutConstants(withoutUndefinedMarkers(withoutInstanceLinks(withoutTypeSpans(readJson(new URL(name, GOLDEN_DIR))))))))] as const))
const allTypes = [...goldens.values()].flatMap((module) => (module as { readonly types: never[] }).types)
/** The call forms that read the plain-object marker of a `map` type (`tsir/0.14`, T-P2-158): T-P6-46's `:record` forms
 * accept only a `map` marked `plain`. A `tsir/0.2` document never carries the marker (`withoutPlainMarkers`), and an
 * unmarked `map` is an ES `Map`, over which no form accepts the call, so a golden holding one (since T-P6-74:
 * `apps/field-path-project.ts`, whose `projectRec` and `project` build records with `Object.entries` and
 * `Object.fromEntries`, and `apps/unknown-questions.ts`, with an object literal at a `Record`) has no `tsir/0.2` spelling. (b) re-derives every other golden; (b') holds these to the refusal,
 * their other forms to the checker-free derivation, and their `:record` forms to it over the marked types. */
const PLAIN_MARKER_FORMS: ReadonlySet<unknown> = new Set(["Object.entries:record", "Object.fromEntries:record"])
const holdsPlainMarkerForm = (module: unknown): boolean => libCalls(module).some((call) => PLAIN_MARKER_FORMS.has(call["form"]))
const legacyNames = goldenNames.filter((name) => !holdsPlainMarkerForm(goldens.get(name)))
const plainMarkerNames = goldenNames.filter((name) => holdsPlainMarkerForm(goldens.get(name)))

/* T-BLT-18 proved the `form: null` rule over test-only adapter goldens; since T-P5-03b removed the TSL-E400 gate the
 * corpus carries every Effect row (`fixtures/apps/workflow-effect-rows.ts`, T-BLT-22), so the rule is proved over the
 * corpus goldens alone. `packages/front/test/effect-adapter-golden.test.ts` holds a fresh front extraction of the
 * corpus to the same rule and to these goldens. */
const EFFECT_ROWS_GOLDEN = "apps__workflow-effect-rows.tsir.json"
const isPkg = (call: Json): boolean => String(call["model"]).startsWith("pkg:")
const pkgCalls = (): Json[] => [...goldens.values()].flatMap((module) => libCalls(module).filter(isPkg))

const program = (version: string, modules: readonly unknown[]): unknown => ({
  schemaVersion: version,
  project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
  dependencies: {},
  modules,
  diagnostics: [],
  contentHash: "0".repeat(64),
})

describe("every golden libCall records its form (tsir/0.3 and later)", () => {
  it("the golden manifest states the current version (SCHEMA_VERSION)", () => {
    expect((readJson(new URL("manifest.json", GOLDEN_DIR)) as Json)["schemaVersion"]).toBe(SCHEMA_VERSION)
  })

  it("an ES model carries a FormId of its row, over every corpus golden module", () => {
    let es = 0
    let pkg = 0
    for (const module of goldens.values()) {
      for (const call of libCalls(module)) {
        const model = call["model"] as string
        const ref = builtinRef(model)
        // A `pkg:` call is an Effect computation (T-P5-03b): the next test holds it to `form: null`.
        if (isPkg(call)) {
          pkg += 1
          continue
        }
        expect(ref, `${model} is an ES model`).toBeDefined()
        expect(FORM_IDS as readonly unknown[], model).toContain(call["form"])
        expect(builtinRow(ref!).forms.map((f) => f.id), model).toContain(call["form"])
        es += 1
      }
    }
    expect(es).toBeGreaterThan(30)
    // the corpus Effect computations (authorize, transfer, … since T-P5-03b)
    expect(pkg).toBeGreaterThan(0)
  })

  it("a pkg: model carries null: the corpus goldens hold at least 30 pkg: libCalls over every Effect row and both port rows, and every one has form null", () => {
    const calls = pkgCalls()
    expect(calls.length).toBeGreaterThanOrEqual(30)
    const models = new Set(calls.map((call) => call["model"]))
    for (const row of ["succeed", "fail", "sync", "map", "flatMap", "catchTag", "catch", "result", "option", "all", "gen"]) expect(models, row).toContain(`pkg:effect/Effect#${row}`)
    expect(models).toContain("pkg:effect/Context#Service")
    expect(models).toContain("pkg:effect/Context#Service.op")
    for (const call of calls) {
      expect(builtinRef(call["model"] as string), String(call["model"])).toBeUndefined()
      expect("form" in call, String(call["model"])).toBe(true)
      expect(call["form"], String(call["model"])).toBeNull()
    }
    // Every golden holding a pkg: call decodes as the current version (the decoder enforces the same rule: see (e)).
    for (const [name, module] of goldens) if (libCalls(module).some(isPkg)) expect(() => decodeTsirModule(SCHEMA_VERSION, module), name).not.toThrow()
  })
})

describe("a tsir/0.2 document reads losslessly: the derived form is the recorded one", () => {
  const fixtures = modulesIn(FIXTURE_DIR)

  it("the 0.2 fixtures are the pre-bump goldens, with their original manifest version", () => {
    expect((readJson(new URL("manifest.json", FIXTURE_DIR)) as Json)["schemaVersion"]).toBe(TSIR_0_2)
    expect(fixtures.length).toBeGreaterThanOrEqual(2)
    for (const name of fixtures) {
      const old = readJson(new URL(name, FIXTURE_DIR))
      expect(libCalls(old).length, name).toBeGreaterThan(0)
      expect(libCalls(old).every((call) => !("form" in call)), name).toBe(true)
    }
  })

  it.each(modulesIn(FIXTURE_DIR))("(a) fixture %s decodes and every ES libCall gets the form its current 0.3 golden records", (name) => {
    const decoded = decodeTsirModule(TSIR_0_2, readJson(new URL(name, FIXTURE_DIR)), { types: allTypes })
    const recorded = libCalls(goldens.get(name))
    const derived = libCalls(decoded)
    expect(derived.map((call) => [call["model"], call["form"]])).toEqual(recorded.map((call) => [call["model"], call["form"]]))
    // The migrated module is the 0.3 golden, node for node.
    expect(decoded).toEqual(decodeTsirModule(SCHEMA_VERSION, goldens.get(name)))
  })

  it("(b) stripping every form from every golden and decoding as tsir/0.2 re-derives exactly the recorded forms", () => {
    const stripped = legacyNames.map((name) => stripForms(goldens.get(name)))
    const migrated = decodeTsirProgram(program(TSIR_0_2, stripped))
    const current = decodeTsirProgram(program(SCHEMA_VERSION, legacyNames.map((name) => goldens.get(name))))
    let calls = 0
    for (const [index, name] of legacyNames.entries()) {
      const derived = libCalls(migrated.modules[index])
      const recorded = libCalls(goldens.get(name))
      expect(derived.map((call) => [call["model"], call["form"]]), name).toEqual(recorded.map((call) => [call["model"], call["form"]]))
      calls += derived.length
    }
    expect(calls).toBeGreaterThan(30)
    expect(migrated.modules).toEqual(current.modules)
  })

  it("(b) the same over the pkg: calls: at least 30 corpus pkg: libCalls are re-derived as form null, never an ES form", () => {
    const stripped = legacyNames.map((name) => stripForms(goldens.get(name)))
    const migrated = decodeTsirProgram(program(TSIR_0_2, stripped))
    let pkg = 0
    for (const [index, name] of legacyNames.entries()) {
      const derived = libCalls(migrated.modules[index]).filter(isPkg)
      const recorded = libCalls(goldens.get(name)).filter(isPkg)
      expect(derived.map((call) => [call["model"], call["form"]]), name).toEqual(recorded.map((call) => [call["model"], call["form"]]))
      for (const call of derived) expect(call["form"], String(call["model"])).toBeNull()
      pkg += derived.length
    }
    expect(pkg).toBeGreaterThanOrEqual(30)
  })

  it("(b') a golden holding a `:record` form has no tsir/0.2 spelling: its stripped reading is refused at the call; its other forms re-derive over the unmarked types and its `:record` forms over the marked ones", () => {
    expect(plainMarkerNames).toContain("apps__field-path-project.tsir.json")
    const unmarked = declResolver(new Map(allTypes.map((decl: { readonly id: string }) => [decl.id, decl] as const)) as never)
    const markedTypes = goldenNames.flatMap((name) => (readJson(new URL(name, GOLDEN_DIR)) as { readonly types: never[] }).types)
    const marked = declResolver(new Map(markedTypes.map((decl: { readonly id: string }) => [decl.id, decl] as const)) as never)
    let others = 0
    let records = 0
    for (const name of plainMarkerNames) {
      expect(() => decodeTsirModule(TSIR_0_2, stripForms(goldens.get(name)), { types: allTypes }), name).toThrow(/libCall lib:es\/Object(?:Constructor)?#(?:entries|fromEntries) at [^:]+:\d+: no call form accepts this call \(an `Object\.(?:entries|fromEntries)` (?:operand|result) that is not a string-keyed plain object/)
      for (const call of libCalls(goldens.get(name))) {
        if (isPkg(call) || PLAIN_MARKER_FORMS.has(call["form"])) continue
        expect(derivedForm(call as never, unmarked), `${name}: ${String(call["model"])}`).toBe(call["form"])
        others += 1
      }
      for (const call of libCalls(readJson(new URL(name, GOLDEN_DIR)))) {
        if (!PLAIN_MARKER_FORMS.has(call["form"])) continue
        expect(derivedForm(withoutPlainMarkers(call) as never, unmarked), `${name}: ${String(call["model"])} unmarked`).toBeNull()
        expect(derivedForm(call as never, marked), `${name}: ${String(call["model"])}`).toBe(call["form"])
        records += 1
      }
    }
    expect(others).toBeGreaterThan(0)
    expect(records).toBeGreaterThan(0)
  })
})

describe("(c) a tsir/0.3 libCall that breaks the form contract fails to decode, naming the model", () => {
  const withSetHas = (): { readonly doc: Json; readonly call: Json } => {
    const doc = structuredClone(goldens.get("apps__security-label.tsir.json")) as Json
    const call = libCalls(doc).find((c) => c["model"] === "lib:es/Set#prototype.has")!
    expect(call["form"]).toBe("Set.has")
    return { doc, call }
  }

  it("a missing form", () => {
    const { doc, call } = withSetHas()
    delete call["form"]
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(new RegExp(`ts-lean/tsir: libCall lib:es/Set#prototype\\.has at apps/security-label\\.ts:\\d+: ${SCHEMA_VERSION.replace(/[./]/g, "\\$&")} requires \`form\``))
  })

  it("a foreign FormId", () => {
    const { doc, call } = withSetHas()
    call["form"] = "Set.union"
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/Expected "Array\.map".*\["form"\]/s)
  })

  it("a FormId of another row", () => {
    const { doc, call } = withSetHas()
    call["form"] = "Array.flat"
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Set#prototype\.has at apps\/security-label\.ts:\d+: form "Array\.flat" does not belong to the row \(forms: Set\.has\)/)
  })

  it("too many arguments for the form", () => {
    const { doc, call } = withSetHas()
    call["args"] = [...(call["args"] as unknown[]), ...(call["args"] as unknown[])]
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Set#prototype\.has at apps\/security-label\.ts:\d+: form Set\.has takes 1 argument\(s\), got 2/)
  })

  it("too few arguments for the form", () => {
    const { doc, call } = withSetHas()
    call["args"] = []
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Set#prototype\.has at apps\/security-label\.ts:\d+: form Set\.has takes 1 argument\(s\), got 0/)
  })

  it("an ES call with form null", () => {
    const { doc, call } = withSetHas()
    call["form"] = null
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Set#prototype\.has .*needs a call form/)
  })
})

describe("(e) a tsir/0.3 pkg: libCall that breaks the form contract fails to decode, naming the model", () => {
  const withPkgCall = (): { readonly doc: Json; readonly call: Json } => {
    const doc = structuredClone(goldens.get(EFFECT_ROWS_GOLDEN)) as Json
    const call = libCalls(doc).find((c) => c["model"] === "pkg:effect/Effect#succeed")!
    expect(call["form"]).toBeNull()
    return { doc, call }
  }

  it("a string form (an ES FormId on a pkg: call)", () => {
    const { doc, call } = withPkgCall()
    call["form"] = "Set.has"
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall pkg:effect\/Effect#succeed .*(form|null)/s)
  })

  it("a missing form", () => {
    const { doc, call } = withPkgCall()
    delete call["form"]
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall pkg:effect\/Effect#succeed .*requires `form`/)
  })

  it("an undefined form (what a front that forgot to write one would hand the encoder)", () => {
    const { doc, call } = withPkgCall()
    call["form"] = undefined
    // The schema refuses an `undefined` where a FormId or `null` is required (the path names the node).
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/Expected "Array\.map".*\| null.*\["form"\]/s)
  })
})

describe("(d) a tsir/0.2 libCall no form accepts fails to decode, naming the call", () => {
  it("`new Map(0)` (a number argument no constructor form accepts) is refused with its span", () => {
    const doc = structuredClone(goldens.get("apps__security-label.tsir.json")) as Json
    const call = libCalls(doc).find((c) => c["model"] === "lib:es/Set#constructor")!
    const mapType = { k: "map", key: { k: "str" }, value: { k: "num" } }
    Object.assign(call, { model: "lib:es/Map#constructor", receiver: null, type: mapType, args: [{ k: "lit", value: 0, type: { k: "num" }, span: call["span"] }] })
    const stripped = stripForms(doc)
    expect(() => decodeTsirModule(TSIR_0_2, stripped)).toThrow(/ts-lean\/tsir: libCall lib:es\/Map#constructor at apps\/security-label\.ts:\d+: no call form accepts this call/)
    // The same call, as a 0.3 document, is refused by the row's forms, not derived.
    call["form"] = "Map.new"
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Map#constructor .*form Map\.new takes 0 argument\(s\), got 1/)
  })
})

describe("(d') too few arguments, and the `{ types }` context of a module decode", () => {
  const span = { file: "apps/security-label.ts", start: 0, end: 1, line: 1, column: 1 }
  const RECORD = { k: "record", id: "t:other.ts#R", name: "R", fields: [], exact: true }
  const ref = { k: "ref", decl: RECORD.id }
  const numAlias = { k: "alias", id: "t:other.ts#Score", name: "Score", target: { k: "num" } }
  const aliasRef = { k: "ref", decl: numAlias.id }

  /** The golden with its first Set.has call rewritten into a comparator `sort` over `elem`, and every form stripped. */
  const withSort = (elem: unknown): Json => {
    const doc = structuredClone(goldens.get("apps__security-label.tsir.json")) as Json
    const call = libCalls(doc).find((c) => c["model"] === "lib:es/Set#prototype.has")!
    const arrayType = { k: "array", elem, readonly: false }
    const cmp = { k: "var", ref: "l:cmp", span, type: { k: "fn", params: [elem, elem], result: { k: "num" }, throws: null } }
    for (const key of Object.keys(call)) delete call[key]
    Object.assign(call, { k: "libCall", model: "lib:es/Array#prototype.sort", receiver: { k: "var", ref: "l:xs", span, type: arrayType }, args: [cmp], span, type: arrayType })
    return stripForms(doc) as Json
  }
  const formOf = (module: { readonly functions: readonly unknown[] }): unknown => libCalls(module).find((c) => c["model"] === "lib:es/Array#prototype.sort")!["form"]

  it("a tsir/0.2 call with too few arguments for every form of its row is refused, naming the call", () => {
    const doc = structuredClone(goldens.get("apps__security-label.tsir.json")) as Json
    libCalls(doc).find((c) => c["model"] === "lib:es/Set#prototype.has")!["args"] = []
    expect(() => decodeTsirModule(TSIR_0_2, stripForms(doc), { types: allTypes })).toThrow(/ts-lean\/tsir: libCall lib:es\/Set#prototype\.has at apps\/security-label\.ts:\d+: no call form accepts this call \(Set\.has expects 1 argument\(s\)\)/)
  })

  it("a module whose element type is declared by ANOTHER module derives its form only with the `{ types }` context", () => {
    const doc = withSort(ref)
    expect(() => decodeTsirModule(TSIR_0_2, doc)).toThrow(/libCall lib:es\/Array#prototype\.sort at apps\/security-label\.ts:\d+: no call form accepts this call/)
    expect(formOf(decodeTsirModule(TSIR_0_2, doc, { types: [RECORD] } as never))).toBe("Array.sort:cmp")
    // The program-level decode sees the declaration through another module of the document.
    const other = { ...(structuredClone(goldens.get("apps__security-label.tsir.json")) as Json), path: "other.ts", types: [RECORD], functions: [], constants: [] }
    expect(formOf(decodeTsirProgram(program(TSIR_0_2, [doc, other])).modules[0] as never)).toBe("Array.sort:cmp")
  })

  it("an element type that is an ALIAS of a plain type is followed to it", () => {
    const doc = withSort(aliasRef)
    const module = decodeTsirModule(TSIR_0_2, { ...doc, types: [...(doc["types"] as unknown[]), numAlias] })
    expect(formOf(module)).toBe("Array.sort:cmp")
  })
})

describe("libCallThrows reads the recorded form", () => {
  type LibCall = Extract<TsirExpr, { readonly k: "libCall" }>
  const setHas = (): LibCall => {
    const module = decodeTsirModule(SCHEMA_VERSION, goldens.get("apps__security-label.tsir.json"))
    const call = libCalls(module).find((c) => c["model"] === "lib:es/Set#prototype.has")!
    return call as unknown as LibCall
  }
  const types = declResolver(new Map(allTypes.map((decl: { readonly id: string }) => [decl.id, decl] as const)) as never)

  it("the derivation selects the form of a Set.has call, and none for a pkg: model", () => {
    const call = setHas()
    expect(derivedForm(call, types)).toBe("Set.has")
    expect(derivedForm({ ...call, model: "pkg:effect/Effect#succeed" }, types)).toBeNull()
  })

  it("libCallThrows is \"unknown\", not null, for an ES call whose recorded form is null (no form accepts it)", () => {
    // A `Set.has` whose argument is not of the element kind: the front records `form: null` for a call no form accepts.
    const refused: LibCall = { ...setHas(), form: null, args: [{ ...setHas().args[0]!, type: { k: "num" } }] }
    expect(libCallThrows(refused, types)).toBe("unknown")
    expect(libCallThrows(setHas(), types)).toBeNull()
  })

  it("libCallThrows judges the recorded form", () => {
    expect(libCallThrows(setHas(), types)).toBeNull()
    expect(libCallThrows({ ...setHas(), model: "pkg:effect/Effect#succeed", form: null }, types)).toBe("unknown")
  })
})

describe("the derivation resolves declared types like the front-end does", () => {
  it("a comparator `sort` over a declared record is Array.sort:cmp (a declared record cannot be undefined), over an unknown ref it is refused", () => {
    const record = { k: "record", id: "t:src/a.ts#R", name: "R", fields: [], exact: true }
    const ref = { k: "ref", decl: "t:src/a.ts#R" } as const
    const span = { file: "src/a.ts", start: 0, end: 1, line: 1, column: 1 }
    const cmp = { k: "var", ref: "l:cmp", span, type: { k: "fn", params: [ref, ref], result: { k: "num" } } }
    const call = (elem: unknown): never => ({ k: "libCall", model: "lib:es/Array#prototype.sort", receiver: { k: "var", ref: "l:xs", span, type: { k: "array", elem } }, args: [cmp], span, type: { k: "array", elem } }) as never
    expect(derivedForm(call(ref), declResolver(new Map([[record.id, record]]) as never))).toBe("Array.sort:cmp")
    expect(derivedForm(call(ref), declResolver(new Map() as never))).toBeNull()
  })

  it("an element type that is an alias is followed to its target: alias of a plain type, alias chain to a record, alias of undefined", () => {
    const span = { file: "src/a.ts", start: 0, end: 1, line: 1, column: 1 }
    const record = { k: "record", id: "t:src/a.ts#R", name: "R", fields: [], exact: true }
    const alias = (id: string, target: unknown) => ({ k: "alias", id, name: id, target })
    const ref = (decl: string) => ({ k: "ref", decl }) as const
    const decls = new Map<string, unknown>([
      ["t:src/a.ts#Score", alias("t:src/a.ts#Score", { k: "num" })],
      ["t:src/a.ts#Alias1", alias("t:src/a.ts#Alias1", ref("t:src/a.ts#Alias2"))],
      ["t:src/a.ts#Alias2", alias("t:src/a.ts#Alias2", ref(record.id))],
      ["t:src/a.ts#Gap", alias("t:src/a.ts#Gap", { k: "undef" })],
      [record.id, record],
    ])
    const resolver = declResolver(decls as never)
    const sortOf = (elem: unknown): never => {
      const cmp = { k: "var", ref: "l:cmp", span, type: { k: "fn", params: [elem, elem], result: { k: "num" } } }
      return { k: "libCall", model: "lib:es/Array#prototype.sort", receiver: { k: "var", ref: "l:xs", span, type: { k: "array", elem } }, args: [cmp], span, type: { k: "array", elem } } as never
    }
    expect(derivedForm(sortOf(ref("t:src/a.ts#Score")), resolver)).toBe("Array.sort:cmp")
    expect(derivedForm(sortOf(ref("t:src/a.ts#Alias1")), resolver)).toBe("Array.sort:cmp")
    expect(derivedForm(sortOf(ref("t:src/a.ts#Gap")), resolver)).toBeNull()
    expect(resolver.resolve(ref("t:src/a.ts#Alias1") as never)).toEqual(ref(record.id))
    expect(resolver.resolve(ref("t:src/a.ts#Score") as never)).toEqual({ k: "num" })
  })
})

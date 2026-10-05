import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { FORM_IDS, builtinRef, builtinRow, declResolver, libCallForm, libCallThrows } from "../src/builtins/index.ts"
import { SCHEMA_VERSION, TSIR_0_2, decodeTsirModule, decodeTsirProgram } from "../src/index.ts"
import type { TsirExpr } from "../src/index.ts"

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
const goldens = new Map(goldenNames.map((name) => [name, readJson(new URL(name, GOLDEN_DIR))] as const))
const allTypes = [...goldens.values()].flatMap((module) => (module as { readonly types: never[] }).types)

const program = (version: string, modules: readonly unknown[]): unknown => ({
  schemaVersion: version,
  project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
  dependencies: {},
  modules,
  diagnostics: [],
  contentHash: "0".repeat(64),
})

describe("every golden libCall records its form (tsir/0.3)", () => {
  it("the golden manifest is tsir/0.3", () => {
    expect((readJson(new URL("manifest.json", GOLDEN_DIR)) as Json)["schemaVersion"]).toBe(SCHEMA_VERSION)
  })

  it("an ES model carries a FormId of its row, a pkg: model carries null, over every golden module", () => {
    let es = 0
    for (const module of goldens.values()) {
      for (const call of libCalls(module)) {
        const model = call["model"] as string
        const ref = builtinRef(model)
        if (ref === undefined) {
          // No golden module builds a pkg: libCall today; the rule is the schema test's and the front's.
          expect(model.startsWith("pkg:"), `${model} is neither ES nor pkg:`).toBe(true)
          expect(call["form"], model).toBeNull()
        } else {
          expect(FORM_IDS as readonly unknown[], model).toContain(call["form"])
          expect(builtinRow(ref).forms.map((f) => f.id), model).toContain(call["form"])
          es += 1
        }
      }
    }
    expect(es).toBeGreaterThan(30)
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
    const stripped = goldenNames.map((name) => stripForms(goldens.get(name)))
    const migrated = decodeTsirProgram(program(TSIR_0_2, stripped))
    const current = decodeTsirProgram(program(SCHEMA_VERSION, goldenNames.map((name) => goldens.get(name))))
    let calls = 0
    for (const [index, name] of goldenNames.entries()) {
      const derived = libCalls(migrated.modules[index])
      const recorded = libCalls(goldens.get(name))
      expect(derived.map((call) => [call["model"], call["form"]]), name).toEqual(recorded.map((call) => [call["model"], call["form"]]))
      calls += derived.length
    }
    expect(calls).toBeGreaterThan(30)
    expect(migrated.modules).toEqual(current.modules)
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
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/ts-lean\/tsir: libCall lib:es\/Set#prototype\.has at apps\/security-label\.ts:\d+: tsir\/0\.3 requires `form`/)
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

  it("an ES call with form null", () => {
    const { doc, call } = withSetHas()
    call["form"] = null
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Set#prototype\.has .*needs a call form/)
  })
})

describe("(d) a tsir/0.2 libCall no form accepts fails to decode, naming the call", () => {
  it("`new Map(m)` (a constructor copy, T-BLT-08) is refused with its span", () => {
    const doc = structuredClone(goldens.get("apps__security-label.tsir.json")) as Json
    const call = libCalls(doc).find((c) => c["model"] === "lib:es/Set#constructor")!
    const mapType = { k: "map", key: { k: "str" }, value: { k: "num" } }
    Object.assign(call, { model: "lib:es/Map#constructor", receiver: null, type: mapType, args: [{ k: "lit", value: 0, type: mapType, span: call["span"] }] })
    const stripped = stripForms(doc)
    expect(() => decodeTsirModule(TSIR_0_2, stripped)).toThrow(/ts-lean\/tsir: libCall lib:es\/Map#constructor at apps\/security-label\.ts:\d+: no call form accepts this call/)
    // The same call, as a 0.3 document, is refused by the row's forms, not derived.
    call["form"] = "Map.new"
    expect(() => decodeTsirModule(SCHEMA_VERSION, doc)).toThrow(/libCall lib:es\/Map#constructor .*form Map\.new takes 0 argument\(s\), got 1/)
  })
})

describe("libCallForm reads the recorded form and derives only when it is absent", () => {
  const setHas = (): Extract<TsirExpr, { readonly k: "libCall" }> => {
    const module = decodeTsirModule(SCHEMA_VERSION, goldens.get("apps__security-label.tsir.json"))
    const call = libCalls(module).find((c) => c["model"] === "lib:es/Set#prototype.has")!
    return call as unknown as Extract<TsirExpr, { readonly k: "libCall" }>
  }
  const types = declResolver(new Map(allTypes.map((decl: { readonly id: string }) => [decl.id, decl] as const)) as never)

  it("returns the recorded form, even when the types would select another", () => {
    const call = { ...setHas(), form: "Set.new" as const }
    expect(libCallForm(call, types)).toBe("Set.new")
  })

  it("derives the form of a node without one, and null for a pkg: model", () => {
    const { form: _recorded, ...bare } = setHas()
    expect(libCallForm(bare, types)).toBe("Set.has")
    expect(libCallForm({ ...bare, model: "pkg:effect/Effect#succeed" }, types)).toBeNull()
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
    expect(libCallForm(call(ref), declResolver(new Map([[record.id, record]]) as never))).toBe("Array.sort:cmp")
    expect(libCallForm(call(ref), declResolver(new Map() as never))).toBeNull()
  })
})

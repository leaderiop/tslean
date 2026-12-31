import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  ACCEPTED_SCHEMA_VERSIONS,
  SCHEMA_VERSION,
  TSIR_0,
  TSIR_0_1,
  TSIR_0_2,
  TSIR_0_3,
  TSIR_0_4,
  TSIR_0_5,
  TSIR_0_6,
  TSIR_0_7,
  TSIR_0_8,
  TSIR_0_9,
  TSIR_0_10,
  TSIR_0_11,
  TSIR_0_12,
  TSIR_0_13,
  TSIR_0_14,
  TSIR_0_15,
  TSIR_0_16,
  TSIR_0_17,
  TSIR_0_18,
  TSIR_0_19,
  TSIR_0_20,
  TSIR_0_21,
  decodeTsirModule,
  decodeTsirProgram,
  encodeTsirProgram,
  exportNameOf,
  toCanonicalJson,
  versionAtLeast,
} from "../src/index.ts"
import type { AcceptedSchemaVersion } from "../src/index.ts"
import type { TsirProgram } from "../src/index.ts"

/* EL-COMP-005 §8 (CCR-EL-161, T-P0-59; CCR-EL-163, T-P0-58; CCR-EL-203, T-BLT-06): producers
 * write `tsir/0.21` (CCR-EL-648, T-P6-659: the mark `noConstruction` of a class record; before it `tsir/0.20`, CCR-EL-425, T-P6-279: the `constants` of a record; before it `tsir/0.19`, CCR-EL-406, T-P6-277: the marker `admitsUndefined` of an optional field; before it `tsir/0.18`, CCR-EL-376, T-P6-108: the record member of a `typeofUnion`; `tsir/0.17`, CCR-EL-360, T-P6-57: the `Date` member of a `typeofUnion` and the type test `instanceof`; `tsir/0.16`, CCR-EL-347, T-P6-22: the array member of a `typeofUnion`; `tsir/0.15`, CCR-EL-346, T-P6-56: the option whose `none` is `both`; `tsir/0.14`, CCR-EL-328, T-P2-158: the plain-object marker `plain` of a `map` type; `tsir/0.13`, CCR-EL-306, T-P6-20: the relational comparison node `rel`; `tsir/0.12`, CCR-EL-300, T-P4-18: the default-export mark `defaultExport`; `tsir/0.11`, CCR-EL-297, T-P4-17: the instance link `instanceOf`; `tsir/0.10`, CCR-EL-293, T-P0-27: the type declaration span; `tsir/0.9`, CCR-EL-285, T-P3-17: the external contract; `tsir/0.8`, CCR-EL-277, T-P6-14: boolean variant tags; `tsir/0.7`, CCR-EL-276, T-P6-08: the declaration
 * kind `typeofUnion`; `tsir/0.6`, CCR-EL-239, T-CHK-25: the rest flag; `tsir/0.5`, CCR-EL-230, T-OUT-16:
 * `TsirFunction.hoisted`; and `tsir/0.4`, CCR-EL-235, T-P3-13: the assumption kind `exact`); decoders accept exactly
 * `tsir/0.21`, `tsir/0.20`, `tsir/0.19`, `tsir/0.18`, `tsir/0.17`, `tsir/0.16`, `tsir/0.15`, `tsir/0.14`, `tsir/0.13`, `tsir/0.12`, `tsir/0.11`, `tsir/0.10`, `tsir/0.9`, `tsir/0.8`, `tsir/0.7`, `tsir/0.6`, `tsir/0.5`, `tsir/0.4`, `tsir/0.3`, `tsir/0.2`, `tsir/0.1` and `tsir/0`, and refuse
 * unknown versions and unknown keys at any depth. */

/** `value` without every `form` key (what a document of version <= 0.2 looks like). */
function stripForms(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripForms)
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => key !== "form").map(([key, child]) => [key, stripForms(child)]))
  }
  return value
}

const sample = (): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as Record<string, unknown>

/** `value` without `hoisted` on its functions (what a document of version <= 0.4 looks like). */
function stripHoisted<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripHoisted) as T
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([k]) => k !== "hoisted").map(([k, v]) => [k, stripHoisted(v)])) as T
  }
  return value
}

/** `module` without the marker of an optional field that admits `undefined` (what a document of version <= 0.18 looks like). */
function stripAdmitsUndefined<T extends Record<string, unknown>>(module: T): T {
  const strip = (decl: Record<string, unknown>): Record<string, unknown> =>
    decl["k"] !== "record" ? decl : { ...decl, fields: (decl["fields"] as Array<Record<string, unknown>>).map(({ admitsUndefined: _dropped, ...rest }) => rest) }
  return { ...module, types: (module["types"] as Array<Record<string, unknown>>).map(strip) }
}

/** `module` without the constants of a record (what a document of version <= 0.19 looks like). */
const stripConstants = (module: Record<string, unknown>): Record<string, unknown> => ({
  ...module, types: (module["types"] as Array<Record<string, unknown>>).map(({ constants: _dropped, ...decl }) => decl),
})

/** Without the plain-object marker of a `map` type (`tsir/0.14`, T-P2-158): every older spelling refuses it, and an older
 * producer wrote a `Record<string, V>` as the unmarked `map`. */
function stripPlainMarkers<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripPlainMarkers) as T
  if (value !== null && typeof value === "object") {
    const isMap = (value as Record<string, unknown>)["k"] === "map"
    return Object.fromEntries(Object.entries(value).filter(([k]) => !(isMap && k === "plain")).map(([k, v]) => [k, stripPlainMarkers(v)])) as T
  }
  return value
}

/** `module` without `instanceOf` on its functions (what a document of version <= 0.10 looks like). */
function stripInstanceOf<T extends Record<string, unknown>>(module: T): T {
  return { ...module, functions: (module["functions"] as Array<Record<string, unknown>>).map(({ instanceOf: _dropped, ...rest }) => rest) }
}

/** `value` without `contract` on its externals (what a document of version <= 0.8 looks like). */
function stripContracts<T extends Record<string, unknown>>(module: T): T {
  return { ...module, externals: (module["externals"] as Array<Record<string, unknown>>).map(({ contract: _dropped, ...rest }) => rest) }
}

/** `value`'s modules without the `span` of their type declarations (what a document of version <= 0.9 looks like). */
function stripTypeSpans<T extends Record<string, unknown>>(module: T): T {
  return { ...module, types: (module["types"] as Array<Record<string, unknown>>).map(({ span: _dropped, ...rest }) => rest) }
}

/** `module` without the statements whose expression is a `rel` comparison (what a document of version <= 0.12 looks like). */
function stripRel<T extends Record<string, unknown>>(module: T): T {
  const isRel = (stmt: Record<string, unknown>): boolean => stmt["k"] === "expr" && (stmt["expr"] as Record<string, unknown>)["k"] === "rel"
  return { ...module, functions: (module["functions"] as Array<Record<string, unknown>>).map((fn) => ({ ...fn, body: (fn["body"] as Array<Record<string, unknown>>).filter((stmt) => !isRel(stmt)) })) }
}

/** Whether a sample type declaration is a union with boolean variant tags (`tsir/0.8`). */
const booleanTagged = (t: Record<string, unknown>): boolean => t.k === "union" && (t.variants as Array<{ tag: unknown }>).some((v) => typeof v.tag === "boolean")

/** The committed sample (a current-version document) as a document of an older spelling: relabelled (the sample has no
 * rest parameter, so `tsir/0.6` and `tsir/0.5` differ by the spelling alone), without its `rel` comparison (before
 * `tsir/0.13`), without its instance link (before
 * `tsir/0.11`), without its type declaration spans (before `tsir/0.10`), without its external contract (before
 * `tsir/0.9`), without its boolean-tagged union (before
 * `tsir/0.8`), without its `typeofUnion` declaration (before `tsir/0.7`), without `hoisted` (before `tsir/0.5`), with the
 * kind `exact` written as the `cast` an older producer recorded (before `tsir/0.4`), and (for `tsir/0.2` and older)
 * without the forms a 0.2 document never carried. */
function sampleAs(version: AcceptedSchemaVersion): Record<string, unknown> {
  const doc = sample()
  const modules = (doc.modules as Array<Record<string, unknown>>).map((m2) => versionAtLeast(version, TSIR_0_13) ? m2 : stripRel(m2)).map((m1) => versionAtLeast(version, TSIR_0_11) ? m1 : stripInstanceOf(m1)).map((m0) => versionAtLeast(version, TSIR_0_10) ? m0 : stripTypeSpans(m0)).map((m) => ({
    ...(versionAtLeast(version, TSIR_0_5) ? (versionAtLeast(version, TSIR_0_9) ? m : stripContracts(m)) : stripHoisted(stripContracts(m))),
    types: (m.types as Array<Record<string, unknown>>).filter((t) => (versionAtLeast(version, TSIR_0_7) || t.k !== "typeofUnion") && (versionAtLeast(version, TSIR_0_8) || !booleanTagged(t))),
    assumptions: (m.assumptions as Array<Record<string, unknown>>).map((a) => (a.k === "exact" && !versionAtLeast(version, TSIR_0_4) ? { ...a, k: "cast" } : a)),
  }))
  const relabelled = { ...doc, schemaVersion: version, modules }
  return versionAtLeast(version, TSIR_0_3) ? relabelled : (stripForms(relabelled) as Record<string, unknown>)
}

const GOLDEN_DIR = new URL("../../../fixtures/golden/tsir/", import.meta.url)
const goldenModules = readdirSync(fileURLToPath(GOLDEN_DIR)).filter((f) => f.endsWith(".tsir.json")).sort()
const allGoldenTypes = goldenModules.flatMap((name) => (JSON.parse(readFileSync(new URL(name, GOLDEN_DIR), "utf8")) as { readonly types: readonly never[] }).types)
/** The call forms that read the plain-object marker of a `map` type (`tsir/0.14`, T-P2-158): T-P6-46's `:record` forms
 * accept only a `map` marked `plain`. Every older spelling refuses the marker (`stripPlainMarkers`), and an unmarked `map`
 * is an ES `Map`, over which no form accepts the call, so a golden holding one (since T-P6-74:
 * `apps/field-path-project.ts`) has no `tsir/0.2`, `tsir/0.1` or `tsir/0` spelling: its stripped reading is refused,
 * naming the call. `form-migration.test.ts` re-derives the golden's other forms and these ones over the marked types. */
const PLAIN_MARKER_FORMS: ReadonlySet<unknown> = new Set(["Object.entries:record", "Object.fromEntries:record"])
function holdsPlainMarkerForm(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(holdsPlainMarkerForm)
  if (value === null || typeof value !== "object") return false
  const object = value as Record<string, unknown>
  return (object.k === "libCall" && PLAIN_MARKER_FORMS.has(object.form)) || Object.values(object).some(holdsPlainMarkerForm)
}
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
  it("producers write tsir/0.21; the accepted range is exactly tsir/0.21, tsir/0.20, tsir/0.19, tsir/0.18, tsir/0.17, tsir/0.16, tsir/0.15, tsir/0.14, tsir/0.13, tsir/0.12, tsir/0.11, tsir/0.10, tsir/0.9, tsir/0.8, tsir/0.7, tsir/0.6, tsir/0.5, tsir/0.4, tsir/0.3, tsir/0.2, tsir/0.1 and tsir/0", () => {
    expect(SCHEMA_VERSION).toBe("tsir/0.21")
    expect(TSIR_0_21).toBe("tsir/0.21")
    expect(TSIR_0_20).toBe("tsir/0.20")
    expect(TSIR_0_19).toBe("tsir/0.19")
    expect(TSIR_0_18).toBe("tsir/0.18")
    expect(TSIR_0_17).toBe("tsir/0.17")
    expect(TSIR_0_16).toBe("tsir/0.16")
    expect(TSIR_0_15).toBe("tsir/0.15")
    expect(TSIR_0_14).toBe("tsir/0.14")
    expect(TSIR_0_13).toBe("tsir/0.13")
    expect(TSIR_0_12).toBe("tsir/0.12")
    expect(TSIR_0_11).toBe("tsir/0.11")
    expect(TSIR_0_10).toBe("tsir/0.10")
    expect(TSIR_0_9).toBe("tsir/0.9")
    expect(TSIR_0_8).toBe("tsir/0.8")
    expect(TSIR_0_7).toBe("tsir/0.7")
    expect(TSIR_0_6).toBe("tsir/0.6")
    expect(TSIR_0_5).toBe("tsir/0.5")
    expect(TSIR_0_4).toBe("tsir/0.4")
    expect(TSIR_0_3).toBe("tsir/0.3")
    expect(TSIR_0_2).toBe("tsir/0.2")
    expect(TSIR_0_1).toBe("tsir/0.1")
    expect(TSIR_0).toBe("tsir/0")
    expect([...ACCEPTED_SCHEMA_VERSIONS]).toEqual(["tsir/0.21", "tsir/0.20", "tsir/0.19", "tsir/0.18", "tsir/0.17", "tsir/0.16", "tsir/0.15", "tsir/0.14", "tsir/0.13", "tsir/0.12", "tsir/0.11", "tsir/0.10", "tsir/0.9", "tsir/0.8", "tsir/0.7", "tsir/0.6", "tsir/0.5", "tsir/0.4", "tsir/0.3", "tsir/0.2", "tsir/0.1", "tsir/0"])
  })

  it("versionAtLeast orders the spellings newest first", () => {
    expect(versionAtLeast(SCHEMA_VERSION, TSIR_0_7)).toBe(true)
    expect(versionAtLeast(TSIR_0_7, TSIR_0_7)).toBe(true)
    expect(versionAtLeast(TSIR_0_7, SCHEMA_VERSION)).toBe(false)
    expect(versionAtLeast(TSIR_0, TSIR_0_1)).toBe(false)
    // `tsir/0.10` is newer than `tsir/0.9` (list order, never string order: "0.10" < "0.9" as text).
    expect(versionAtLeast(TSIR_0_10, TSIR_0_9)).toBe(true)
    expect(versionAtLeast(TSIR_0_9, TSIR_0_10)).toBe(false)
    expect(versionAtLeast(TSIR_0_11, TSIR_0_10)).toBe(true)
    expect(versionAtLeast(TSIR_0_10, TSIR_0_11)).toBe(false)
    expect(versionAtLeast(TSIR_0_12, TSIR_0_11)).toBe(true)
    expect(versionAtLeast(TSIR_0_11, TSIR_0_12)).toBe(false)
    expect(versionAtLeast(TSIR_0_13, TSIR_0_12)).toBe(true)
    expect(versionAtLeast(TSIR_0_12, TSIR_0_13)).toBe(false)
    expect(versionAtLeast(TSIR_0_14, TSIR_0_13)).toBe(true)
    expect(versionAtLeast(TSIR_0_13, TSIR_0_14)).toBe(false)
    expect(versionAtLeast(TSIR_0_21, TSIR_0_20)).toBe(true)
    expect(versionAtLeast(TSIR_0_20, TSIR_0_21)).toBe(false)
    expect(versionAtLeast(TSIR_0_20, TSIR_0_19)).toBe(true)
    expect(versionAtLeast(TSIR_0_19, TSIR_0_20)).toBe(false)
    expect(versionAtLeast(TSIR_0_19, TSIR_0_18)).toBe(true)
    expect(versionAtLeast(TSIR_0_18, TSIR_0_19)).toBe(false)
    expect(versionAtLeast(TSIR_0_18, TSIR_0_17)).toBe(true)
    expect(versionAtLeast(TSIR_0_17, TSIR_0_18)).toBe(false)
    expect(versionAtLeast(TSIR_0_17, TSIR_0_16)).toBe(true)
    expect(versionAtLeast(TSIR_0_16, TSIR_0_17)).toBe(false)
    expect(versionAtLeast(TSIR_0_16, TSIR_0_15)).toBe(true)
    expect(versionAtLeast(TSIR_0_15, TSIR_0_16)).toBe(false)
    expect(versionAtLeast(TSIR_0_15, TSIR_0_14)).toBe(true)
    expect(versionAtLeast(TSIR_0_14, TSIR_0_15)).toBe(false)
  })

  it("the committed sample is a tsir/0.21 document with a numbered local id", () => {
    expect(sample().schemaVersion).toBe("tsir/0.21")
    expect(decodeTsirProgram(sample()).schemaVersion).toBe("tsir/0.21")
    expect(JSON.stringify(sample())).toContain('"l:x#2"')
  })

  it("the golden manifest states the version of its envelope-less modules", () => {
    expect(goldenManifest.schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe("unknown versions are refused", () => {
  it.each(["tsir/0.22", "tsir/1.0", "tsir/1", "tsir/0.1.0", "tsir/00", "TSIR/0.1", "", 0, null])("refuses schemaVersion %j", (version) => {
    expect(() => decodeTsirProgram({ ...sample(), schemaVersion: version })).toThrow(/unsupported TSIR schema version/)
  })

  it("refuses a document without schemaVersion", () => {
    const { schemaVersion: _dropped, ...rest } = sample()
    expect(() => decodeTsirProgram(rest)).toThrow(/unsupported TSIR schema version undefined/)
  })

  it("refuses a module decoded under an unknown version", () => {
    const module = (sample().modules as unknown[])[0]
    expect(() => decodeTsirModule("tsir/0.22", module)).toThrow(/unsupported TSIR schema version "tsir\/0\.22"/)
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

describe("tsir/0.2, tsir/0.1 and tsir/0 are read losslessly as tsir/0.8", () => {
  it.each([TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document decodes, gains the derived libCall.form, and re-encodes to the same document otherwise", (version) => {
    const doc = sampleAs(version)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(version)
    expect(findNode(decoded.modules, "libCall")!.form).toBe("Math.floor")
    const encoded = encodeTsirProgram(decoded)
    expect(toCanonicalJson(stripForms(encoded))).toBe(toCanonicalJson(doc))
    expect(toCanonicalJson(encoded)).not.toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document's pkg: libCall gets form null", (version) => {
    const doc: Record<string, unknown> = sampleAs(version)
    findNode(doc["modules"], "libCall")!.model = "pkg:effect/Effect#succeed"
    expect(findNode(decodeTsirProgram(doc).modules, "libCall")!.form).toBeNull()
  })

  it.each([TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document's libCalls in constants and function specs get their form too", (version) => {
    const doc: Record<string, unknown> = sampleAs(version)
    const modules = doc["modules"] as Array<Record<string, unknown>>
    const call = structuredClone(findNode(modules, "libCall")!)
    const constant = (modules[0]!["constants"] as Array<Record<string, unknown>>)[0]!
    constant["value"] = structuredClone(call)
    const fn = (modules[0]!["functions"] as Array<Record<string, unknown>>)[0]!
    fn["specs"] = { requires: [structuredClone(call)], ensures: [structuredClone(call)] }
    const decoded = decodeTsirProgram(doc).modules[0]!
    expect((decoded.constants[0]!.value as { form?: unknown }).form).toBe("Math.floor")
    const specs = decoded.functions[0]!.specs!
    expect([...specs.requires, ...specs.ensures].map((e) => (e as { form?: unknown }).form)).toEqual(["Math.floor", "Math.floor"])
  })

  it.each([TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document still refuses unknown keys, and a libCall.form it never had", (version) => {
    expect(() => decodeTsirProgram({ ...sampleAs(version), extensions: {} })).toThrow(/excess property/)
    const doc: Record<string, unknown> = sampleAs(version)
    findNode(doc["modules"], "libCall")!.form = "Math.floor"
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`libCall lib:es/Math#floor at src/sample.ts:1: a ${version} document does not carry libCall.form`))
  })

  it.each(goldenModules)("golden %s, stripped of its forms and of `hoisted`, decodes to the same value under tsir/0.2, tsir/0.1 and tsir/0 (and unstripped of the forms under tsir/0.3 and tsir/0.4)", (name) => {
    const raw: unknown = JSON.parse(readFileSync(new URL(name, GOLDEN_DIR), "utf8"))
    const asCurrent = decodeTsirModule(SCHEMA_VERSION, raw)
    expect(toCanonicalJson(asCurrent)).toBe(toCanonicalJson(raw))
    // What the older producers wrote: the same module without `hoisted`, without type declaration spans, without
    // instance links, without the plain-object marker, without the marker of a field that admits `undefined` and without the constants of a record.
    const legacy = stripPlainMarkers(stripHoisted(stripTypeSpans(stripInstanceOf(stripAdmitsUndefined(stripConstants(raw as Record<string, unknown>))))))
    const legacyAsCurrent = decodeTsirModule(SCHEMA_VERSION, legacy)
    const stripped = stripForms(legacy)
    for (const version of [TSIR_0_2, TSIR_0_1, TSIR_0]) {
      if (holdsPlainMarkerForm(raw)) expect(() => decodeTsirModule(version, stripped, { types: allGoldenTypes })).toThrow(/libCall lib:es\/Object(?:Constructor)?#(?:entries|fromEntries) at [^:]+:\d+: no call form accepts this call \(an `Object\.(?:entries|fromEntries)` (?:operand|result) that is not a string-keyed plain object/)
      else expect(decodeTsirModule(version, stripped, { types: allGoldenTypes })).toEqual(legacyAsCurrent)
    }
    for (const version of [TSIR_0_10, TSIR_0_9, TSIR_0_8, TSIR_0_7, TSIR_0_6, TSIR_0_5, TSIR_0_4, TSIR_0_3]) expect(decodeTsirModule(version, legacy)).toEqual(legacyAsCurrent)
    // Every golden type declaration carries its span (the front end writes one on each, T-P0-27), and the spans and the
    // markers alone tell the two readings apart besides `hoisted`.
    for (const decl of asCurrent.types) expect(decl.span?.file, decl.id).toBe(asCurrent.path)
    expect(stripPlainMarkers(stripAdmitsUndefined(stripConstants({ types: asCurrent.types.map(({ span: _span, ...decl }) => decl) })).types)).toEqual(legacyAsCurrent.types)
    // Only the declared functions differ between the two readings: `hoisted: true`, on every function the golden states it for.
    expect(stripPlainMarkers(asCurrent.functions.map((f) => ({ ...f, hoisted: undefined, instanceOf: undefined })))).toEqual(legacyAsCurrent.functions.map((f) => ({ ...f, hoisted: undefined, instanceOf: undefined })))
  })
})

describe("tsir/0.3 is read losslessly as tsir/0.8 (T-P3-13)", () => {
  it("a tsir/0.3 document keeps its forms, its version and its bytes, and its `cast` boundary stays a cast", () => {
    const doc = sampleAs(TSIR_0_3)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_3)
    expect(findNode(decoded.modules, "libCall")!.form).toBe("Math.floor")
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
    expect(decoded.modules[0]!.assumptions.map((a) => a.k)).not.toContain("exact")
  })

  it("a tsir/0.3 document still requires libCall.form", () => {
    const doc = sampleAs(TSIR_0_3)
    delete findNode(doc["modules"], "libCall")!["form"]
    expect(() => decodeTsirProgram(doc)).toThrow(/tsir\/0\.3 requires `form`/)
  })
})

describe("the assumption kind exact belongs to tsir/0.4 (T-P3-13)", () => {
  const withExact = (version: AcceptedSchemaVersion): Record<string, unknown> => {
    const doc = sampleAs(version)
    const m = (doc["modules"] as Array<{ assumptions: Array<Record<string, unknown>> }>)[0]!
    m.assumptions = m.assumptions.map((a) => (a["id"] === "a:cast" ? { ...a, id: "a:exact.f.x", k: "exact" } : a))
    return doc
  }

  it("a current document may carry it, and it survives the round trip as `exact`", () => {
    const doc = withExact(SCHEMA_VERSION)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.modules[0]!.assumptions.find((a) => a.id === "a:exact.f.x")?.k).toBe("exact")
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_3, TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document that carries it is refused", (version) => {
    expect(() => decodeTsirProgram(withExact(version))).toThrow(
      new RegExp(`assumption a:exact\\.f\\.x in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry the assumption kind \`exact\``),
    )
    const module = (withExact(version)["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry the assumption kind `exact`/)
  })

  it("a boundary in a later module of the program is refused too", () => {
    const doc = withExact(TSIR_0_3)
    const modules = doc["modules"] as Array<Record<string, unknown>>
    const clean = sampleAs(TSIR_0_3)["modules"] as Array<Record<string, unknown>>
    doc["modules"] = [clean[0]!, modules[0]!]
    // The first module carries no `exact`; only the second does. The program is read as the sample's single
    // module twice, so give the copy its own path.
    ;(doc["modules"] as Array<Record<string, unknown>>)[1] = { ...modules[0]!, path: "src/other.ts" }
    expect(() => decodeTsirProgram(doc)).toThrow(/assumption a:exact\.f\.x in src\/other\.ts: a tsir\/0\.3 document does not carry/)
  })

  it("a kind outside the list is still refused", () => {
    const doc = withExact(SCHEMA_VERSION)
    const m = (doc["modules"] as Array<{ assumptions: Array<Record<string, unknown>> }>)[0]!
    m.assumptions[0]!["k"] = "exactly"
    expect(() => decodeTsirProgram(doc)).toThrow()
  })
})

describe("tsir/0.4 is read losslessly as tsir/0.8, a function is not hoisted in it (T-OUT-16, CCR-EL-230)", () => {
  const withHoisted = (version: AcceptedSchemaVersion, value: unknown): Record<string, unknown> => {
    const doc = sampleAs(version)
    ;(((doc["modules"] as Array<Record<string, unknown>>)[0]!["functions"] as Array<Record<string, unknown>>)[0]!)["hoisted"] = value
    return doc
  }
  const functionOf = (decoded: ReturnType<typeof decodeTsirProgram>) => decoded.modules[0]!.functions[0]!

  it("a tsir/0.4 document keeps its version and its bytes, and its function decodes as NOT hoisted", () => {
    const doc = sampleAs(TSIR_0_4)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_4)
    expect("hoisted" in functionOf(decoded)).toBe(false)
    expect(functionOf(decoded).hoisted).toBeUndefined()
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
    expect(decoded.modules[0]!.assumptions.map((a) => a.k)).toContain("exact")
  })

  it("the committed (current) sample states `hoisted: true`, and it survives the round trip", () => {
    const decoded = decodeTsirProgram(sample())
    expect(functionOf(decoded).hoisted).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(sample()))
  })

  it("a current document may omit `hoisted` (an arrow or expression const)", () => {
    const doc = sampleAs(SCHEMA_VERSION)
    delete ((doc["modules"] as Array<Record<string, unknown>>)[0]!["functions"] as Array<Record<string, unknown>>)[0]!["hoisted"]
    expect("hoisted" in functionOf(decodeTsirProgram(doc))).toBe(false)
  })

  it.each([false, null, "true", 1, {}])("a current document with hoisted: %j is refused (only `true` or absent)", (value) => {
    expect(() => decodeTsirProgram(withHoisted(SCHEMA_VERSION, value))).toThrow()
    const module = (withHoisted(SCHEMA_VERSION, value)["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(SCHEMA_VERSION, module)).toThrow()
  })

  it.each([TSIR_0_4, TSIR_0_3, TSIR_0_2, TSIR_0_1, TSIR_0])("a %s document that carries `hoisted` is refused, as a program and as a module", (version) => {
    expect(() => decodeTsirProgram(withHoisted(version, true))).toThrow(
      new RegExp(`function v:src/sample\\.ts#sample in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry \`hoisted\``),
    )
    const module = (withHoisted(version, true)["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry `hoisted`/)
  })

  it("`hoisted: false` is refused in a tsir/0.4 document too (not a key of that spelling)", () => {
    expect(() => decodeTsirProgram(withHoisted(TSIR_0_4, false))).toThrow()
  })
})

describe("boolean variant tags belong to tsir/0.8 (T-P6-14, CCR-EL-277)", () => {
  const outcome = (doc: Record<string, unknown>): Record<string, unknown> =>
    ((doc["modules"] as Array<{ types: Array<Record<string, unknown>> }>)[0]!.types.find((t) => t["id"] === "t:src/sample.ts#Outcome"))!

  it("the current sample carries a boolean-tagged union, and it survives the round trip with boolean tags", () => {
    const decoded = decodeTsirProgram(sample())
    const union = decoded.modules[0]!.types.find((t) => t.id === "t:src/sample.ts#Outcome")
    expect(union).toMatchObject({ k: "union", tagField: "ok", variants: [{ tag: true }, { tag: false }] })
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(sample()))
  })

  it("a tsir/0.7 document reads losslessly under tsir/0.8 (its string tags are untouched)", () => {
    const doc = sampleAs(TSIR_0_7)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_7)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_7, TSIR_0_6, TSIR_0_3, TSIR_0])("a %s document with a boolean tag is refused, as a program and as a module", (version) => {
    const doc = sampleAs(version)
    const modules = doc["modules"] as Array<{ types: Array<Record<string, unknown>> }>
    modules[0]!.types.push(outcome(sample()))
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`type t:src/sample\\.ts#Outcome in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry a boolean variant tag \\(tsir/0\\.8\\)`))
    expect(() => decodeTsirModule(version, modules[0], { types: allGoldenTypes })).toThrow(/does not carry a boolean variant tag/)
  })

  it("in every version, a union's tags are of one kind and pairwise distinct", () => {
    const mixed = sample()
    outcome(mixed)["variants"] = [{ tag: true, record: "t:src/sample.ts#Done" }, { tag: "no", record: "t:src/sample.ts#Alt" }]
    expect(() => decodeTsirProgram(mixed)).toThrow(/the variant tags of a union are all strings or all booleans/)
    const repeated = sample()
    outcome(repeated)["variants"] = [{ tag: true, record: "t:src/sample.ts#Done" }, { tag: true, record: "t:src/sample.ts#Alt" }]
    expect(() => decodeTsirProgram(repeated)).toThrow(/the variant tags of a union are pairwise distinct/)
    const repeatedStrings = sampleAs(TSIR_0_7)
    const choice = (repeatedStrings["modules"] as Array<{ types: Array<Record<string, unknown>> }>)[0]!.types.find((t) => t["id"] === "t:src/sample.ts#Choice")!
    choice["variants"] = [{ tag: "alt", record: "t:src/sample.ts#Alt" }, { tag: "alt", record: "t:src/sample.ts#Rec" }]
    expect(() => decodeTsirProgram(repeatedStrings)).toThrow(/the variant tags of a union are pairwise distinct/)
  })

  it("a tag of another kind (a number) fails the structural decode", () => {
    const doc = sample()
    outcome(doc)["variants"] = [{ tag: 1, record: "t:src/sample.ts#Done" }]
    expect(() => decodeTsirProgram(doc)).toThrow()
  })
})

describe("the external contract belongs to tsir/0.9 (T-P3-17, CCR-EL-285)", () => {
  type Ext = Record<string, unknown>
  const externalsOf = (doc: Record<string, unknown>): Ext[] => (doc["modules"] as Array<{ externals: Ext[] }>)[0]!.externals
  const contracted = (doc: Record<string, unknown>): Ext => externalsOf(doc).find((e) => e["id"] === "x:contracted")!
  const withContract = (version: AcceptedSchemaVersion, contract: unknown): Record<string, unknown> => {
    const doc = sampleAs(version)
    contracted(doc)["contract"] = contract
    return doc
  }

  it("the current sample carries a contracted external, and it survives the round trip", () => {
    const decoded = decodeTsirProgram(sample())
    expect(decoded.modules[0]!.externals.find((e) => e.id === "x:contracted")!.contract).toEqual({ modifies: ["receiver", 0], captures: [1] })
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(sample()))
  })

  it("an external without `contract` decodes without the key (uncontracted)", () => {
    const external = decodeTsirProgram(sample()).modules[0]!.externals.find((e) => e.id === "x:package")!
    expect("contract" in external).toBe(false)
  })

  it("a tsir/0.8 document reads losslessly under tsir/0.9 (no external in it is contracted)", () => {
    const doc = sampleAs(TSIR_0_8)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_8)
    expect(decoded.modules[0]!.externals.every((e) => e.contract === undefined)).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_8, TSIR_0_7, TSIR_0_4, TSIR_0])("a %s document that carries a contract is refused, as a program and as a module", (version) => {
    const doc = withContract(version, { modifies: [], captures: [] })
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`external x:contracted in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry an external contract \\(tsir/0\\.9\\)`))
    const module = (doc["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry an external contract/)
  })

  it("an empty contract (reads only) is valid in the current version", () => {
    expect(decodeTsirProgram(withContract(SCHEMA_VERSION, { modifies: [], captures: [] })).modules[0]!.externals.find((e) => e.id === "x:contracted")!.contract).toEqual({ modifies: [], captures: [] })
  })

  it.each([
    [{ modifies: [1, 0], captures: [] }, "modifies"],
    [{ modifies: [0, 0], captures: [] }, "modifies"],
    [{ modifies: [0, "receiver"], captures: [] }, "modifies"],
    [{ modifies: [], captures: ["receiver", "receiver"] }, "captures"],
    [{ modifies: [], captures: [2, 1] }, "captures"],
  ])("a contract out of its one spelling (%j) is refused, naming the list", (contract, list) => {
    expect(() => decodeTsirProgram(withContract(SCHEMA_VERSION, contract))).toThrow(new RegExp(`external x:contracted in src/sample\\.ts: the contract's \`${list}\` places must be distinct and in place order`))
  })

  it.each([
    { modifies: [-1], captures: [] },
    { modifies: [0.5], captures: [] },
    { modifies: ["this"], captures: [] },
    { modifies: [] },
    { modifies: [], captures: [], retains: [] },
    null,
  ])("a malformed contract (%j) fails the structural decode", (contract) => {
    expect(() => decodeTsirProgram(withContract(SCHEMA_VERSION, contract))).toThrow()
  })
})

describe("the type declaration span belongs to tsir/0.10 (T-P0-27, CCR-EL-293)", () => {
  type Decl = Record<string, unknown>
  const typesOf = (doc: Record<string, unknown>): Decl[] => (doc["modules"] as Array<{ types: Decl[] }>)[0]!.types
  const declOf = (doc: Record<string, unknown>, id: string): Decl => typesOf(doc).find((t) => t["id"] === `t:src/sample.ts#${id}`)!
  const SPAN = { file: "src/sample.ts", start: 3, end: 9, line: 1, column: 4 }

  it("the current sample carries spans on a record and a union and none on another record; they survive the round trip", () => {
    const decoded = decodeTsirProgram(sample())
    const types = decoded.modules[0]!.types
    expect(types.find((t) => t.id === "t:src/sample.ts#Rec")!.span).toEqual({ file: "src/sample.ts", start: 0, end: 1, line: 1, column: 1 })
    expect(types.find((t) => t.id === "t:src/sample.ts#Choice")!.span).toBeDefined()
    expect("span" in types.find((t) => t.id === "t:src/sample.ts#Alt")!).toBe(false)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(sample()))
  })

  it.each(["enum", "typeofUnion", "alias"])("a span on a declaration of kind %s decodes too", (kind) => {
    const doc = sample()
    const decl = typesOf(doc).find((t) => t["k"] === kind)!
    decl["span"] = SPAN
    expect(decodeTsirProgram(doc).modules[0]!.types.find((t) => t.id === decl["id"])!.span).toEqual(SPAN)
  })

  it("a tsir/0.9 document reads losslessly under tsir/0.10 (no type declaration in it is spanned)", () => {
    const doc = sampleAs(TSIR_0_9)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_9)
    expect(decoded.modules[0]!.types.every((t) => t.span === undefined)).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_9, TSIR_0_8, TSIR_0_4, TSIR_0])("a %s document that carries one is refused, as a program and as a module", (version) => {
    const doc = sampleAs(version)
    declOf(doc, "Rec")["span"] = SPAN
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`type t:src/sample\\.ts#Rec in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry a type declaration span \\(tsir/0\\.10\\)`))
    const module = (doc["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry a type declaration span/)
  })

  it("in every version, a span lies in the declaration's own module file and is not empty", () => {
    const elsewhere = sample()
    declOf(elsewhere, "Rec")["span"] = { ...SPAN, file: "src/other.ts" }
    expect(() => decodeTsirProgram(elsewhere)).toThrow(/type t:src\/sample\.ts#Rec in src\/sample\.ts: its span is in src\/other\.ts, not in its module's file/)
    expect(() => decodeTsirModule(SCHEMA_VERSION, (elsewhere["modules"] as unknown[])[0])).toThrow(/not in its module's file/)
    const empty = sample()
    declOf(empty, "Choice")["span"] = { ...SPAN, end: SPAN.start }
    expect(() => decodeTsirProgram(empty)).toThrow(/type t:src\/sample\.ts#Choice in src\/sample\.ts: its span \[3, 3\) is empty/)
    const inverted = sample()
    declOf(inverted, "Choice")["span"] = { ...SPAN, end: SPAN.start - 1 }
    expect(() => decodeTsirProgram(inverted)).toThrow(/its span \[3, 2\) is empty/)
    // One unit long is the shortest span.
    const short = sample()
    declOf(short, "Choice")["span"] = { ...SPAN, end: SPAN.start + 1 }
    expect(() => decodeTsirProgram(short)).not.toThrow()
  })

  it("a malformed span fails the structural decode (an unknown key, a missing field, a negative offset)", () => {
    for (const span of [{ ...SPAN, endLine: 1 }, { file: "src/sample.ts", start: 0, end: 1, line: 1 }, { ...SPAN, start: -1 }, null]) {
      const doc = sample()
      declOf(doc, "Rec")["span"] = span
      expect(() => decodeTsirProgram(doc), JSON.stringify(span)).toThrow()
    }
  })
})

describe("the instance link belongs to tsir/0.11 (T-P4-17, CCR-EL-297)", () => {
  type Fn = Record<string, unknown>
  const fnOf = (doc: Record<string, unknown>, name: string): Fn => (doc["modules"] as Array<{ functions: Fn[] }>)[0]!.functions.find((f) => f["name"] === name)!

  it("the current sample carries a link on its instance `pick__num` and none on `sample`; it survives the round trip", () => {
    const decoded = decodeTsirProgram(sample())
    const functions = decoded.modules[0]!.functions
    expect(functions.find((f) => f.name === "pick__num")!.instanceOf).toEqual({ name: "pick" })
    expect("instanceOf" in functions.find((f) => f.name === "sample")!).toBe(false)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(sample()))
  })

  it("`default: true` marks a default-exported generic; `default: false` and an unknown key fail the structural decode", () => {
    const doc = sample()
    fnOf(doc, "pick__num")["instanceOf"] = { name: "pick", default: true }
    expect(decodeTsirProgram(doc).modules[0]!.functions.find((f) => f.name === "pick__num")!.instanceOf).toEqual({ name: "pick", default: true })
    for (const link of [{ name: "pick", default: false }, { name: "pick", generic: "pick" }, {}, "pick", null]) {
      const bad = sample()
      fnOf(bad, "pick__num")["instanceOf"] = link
      expect(() => decodeTsirProgram(bad), JSON.stringify(link)).toThrow()
    }
  })

  it("a tsir/0.10 document reads losslessly under tsir/0.11 (no function in it carries a link)", () => {
    const doc = sampleAs(TSIR_0_10)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_10)
    expect(decoded.modules[0]!.functions.every((f) => f.instanceOf === undefined)).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_10, TSIR_0_9, TSIR_0_4, TSIR_0])("a %s document that carries one is refused, as a program and as a module", (version) => {
    const doc = sampleAs(version)
    fnOf(doc, "pick__num")["instanceOf"] = { name: "pick" }
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`function v:src/sample\\.ts#pick__num in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry \`instanceOf\` \\(tsir/0\\.11\\)`))
    const module = (doc["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry `instanceOf`/)
  })

  it("in every version, the generic's name is an identifier and the instance is named `<generic>__<key>` with a key", () => {
    const withLink = (link: unknown, name = "pick__num"): Record<string, unknown> => {
      const doc = sample()
      const fn = fnOf(doc, "pick__num")
      fn["instanceOf"] = link
      fn["name"] = name
      return doc
    }
    expect(() => decodeTsirProgram(withLink({ name: "pi ck" }))).toThrow(/function v:src\/sample\.ts#pick__num in src\/sample\.ts: its generic's name "pi ck" is not an identifier/)
    expect(() => decodeTsirProgram(withLink({ name: "" }))).toThrow(/its generic's name "" is not an identifier/)
    expect(() => decodeTsirModule(SCHEMA_VERSION, (withLink({ name: "1pick" })["modules"] as unknown[])[0])).toThrow(/is not an identifier/)
    for (const [generic, name] of [["sample", "pick__num"], ["pick", "pick"], ["pick", "pick__"], ["pick", "pick_num"], ["pic", "pick__num"]] as const) {
      expect(() => decodeTsirProgram(withLink({ name: generic }, name)), `${generic} / ${name}`).toThrow(new RegExp(`it is not named as an instance of \`${generic}\` \\(\`${generic}__<key>\`\\)`))
    }
    // `$` and `_` are identifier characters, and a generic's name may itself hold `__`.
    expect(() => decodeTsirProgram(withLink({ name: "$a__b" }, "$a__b__num"))).not.toThrow()
  })

  it("exportNameOf: an instance's generic (`default` for a default-exported one), else the function's own name", () => {
    expect(exportNameOf({ name: "pick__num", instanceOf: { name: "pick" } })).toBe("pick")
    expect(exportNameOf({ name: "pick__num", instanceOf: { name: "pick", default: true } })).toBe("default")
    expect(exportNameOf({ name: "a__b" })).toBe("a__b")
  })
})

describe("the default-export mark of a plain function belongs to tsir/0.12 (T-P4-18, CCR-EL-300)", () => {
  type Fn = Record<string, unknown>
  const fnOf = (doc: Record<string, unknown>, name: string): Fn => (doc["modules"] as Array<{ functions: Fn[] }>)[0]!.functions.find((f) => f["name"] === name)!

  it("`defaultExport: true` on an exported plain function decodes and survives the round trip; `false`, a string and null fail the structural decode", () => {
    const doc = sample()
    expect(fnOf(doc, "sample")["exported"]).toBe(true)
    fnOf(doc, "sample")["defaultExport"] = true
    const decoded = decodeTsirProgram(doc)
    expect(decoded.modules[0]!.functions.find((f) => f.name === "sample")!.defaultExport).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
    expect("defaultExport" in decodeTsirProgram(sample()).modules[0]!.functions.find((f) => f.name === "sample")!).toBe(false)
    for (const mark of [false, "default", null, 1]) {
      const bad = sample()
      fnOf(bad, "sample")["defaultExport"] = mark
      expect(() => decodeTsirProgram(bad), JSON.stringify(mark)).toThrow()
    }
  })

  it("a tsir/0.11 document reads losslessly under tsir/0.12 (no function in it carries the mark)", () => {
    const doc = sampleAs(TSIR_0_11)
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_11)
    expect(decoded.modules[0]!.functions.every((f) => f.defaultExport === undefined)).toBe(true)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_11, TSIR_0_10, TSIR_0_4, TSIR_0])("a %s document that carries one is refused, as a program and as a module", (version) => {
    const doc = sampleAs(version)
    fnOf(doc, "sample")["defaultExport"] = true
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`function v:src/sample\\.ts#sample in src/sample\\.ts: a ${version.replace(/[./]/g, "\\$&")} document does not carry \`defaultExport\` \\(tsir/0\\.12\\)`))
    const module = (doc["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry `defaultExport`/)
  })

  it("in every version, the mark sits only on an exported function that is not an instance", () => {
    const notExported = sample()
    fnOf(notExported, "sample")["defaultExport"] = true
    fnOf(notExported, "sample")["exported"] = false
    expect(() => decodeTsirProgram(notExported)).toThrow(/function v:src\/sample\.ts#sample in src\/sample\.ts: `defaultExport` on a function that is not `exported`/)
    expect(() => decodeTsirModule(SCHEMA_VERSION, (notExported["modules"] as unknown[])[0])).toThrow(/that is not `exported`/)
    const onInstance = sample()
    expect(fnOf(onInstance, "pick__num")["instanceOf"]).toEqual({ name: "pick" })
    fnOf(onInstance, "pick__num")["exported"] = true
    fnOf(onInstance, "pick__num")["defaultExport"] = true
    expect(() => decodeTsirProgram(onInstance)).toThrow(/function v:src\/sample\.ts#pick__num in src\/sample\.ts: `defaultExport` on an instance \(its generic's default export is `instanceOf\.default`\)/)
    expect(() => decodeTsirModule(SCHEMA_VERSION, (onInstance["modules"] as unknown[])[0])).toThrow(/on an instance/)
  })

  it("exportNameOf: `default` for a marked plain function; an instance's link wins over a stray mark", () => {
    expect(exportNameOf({ name: "quadruple", defaultExport: true })).toBe("default")
    // A member of a class that is the default export (T-P6-643).
    expect(exportNameOf({ name: "C.constructor", defaultExport: true })).toBe("default.constructor")
    expect(exportNameOf({ name: "C.m" })).toBe("C.m")
    expect(exportNameOf({ name: "quadruple" })).toBe("quadruple")
    expect(exportNameOf({ name: "pick__num", instanceOf: { name: "pick" }, defaultExport: true })).toBe("pick")
  })
})

describe("the relational comparison node `rel` belongs to tsir/0.13 (T-P6-20, CCR-EL-306)", () => {
  type Node = Record<string, unknown>
  const relOf = (doc: Record<string, unknown>): Node => findNode(doc["modules"], "rel")!
  const num = { k: "num" }
  const numLit = (value: number): Node => ({ k: "lit", value, type: num, span: relOf(sample())["span"] })

  it("the sample's `rel` decodes with its operator and operands and survives the round trip; an unknown operator fails the structural decode", () => {
    const doc = sample()
    const rel = relOf(doc)
    expect(rel["op"]).toBe("lt")
    expect(toCanonicalJson(encodeTsirProgram(decodeTsirProgram(doc)))).toBe(toCanonicalJson(doc))
    for (const op of ["le", "gt", "ge"]) {
      const other = sample()
      relOf(other)["op"] = op
      expect(findNode(decodeTsirProgram(other).modules, "rel")!["op"]).toBe(op)
    }
    for (const op of ["eq", "ne", "lte", null]) {
      const bad = sample()
      relOf(bad)["op"] = op
      expect(() => decodeTsirProgram(bad), JSON.stringify(op)).toThrow()
    }
  })

  it("a tsir/0.12 document reads losslessly under tsir/0.13 (it carries no `rel`)", () => {
    const doc = sampleAs(TSIR_0_12)
    expect(findNode(doc["modules"], "rel")).toBeUndefined()
    const decoded = decodeTsirProgram(doc)
    expect(decoded.schemaVersion).toBe(TSIR_0_12)
    expect(toCanonicalJson(encodeTsirProgram(decoded))).toBe(toCanonicalJson(doc))
  })

  it.each([TSIR_0_12, TSIR_0_7, TSIR_0])("a %s document that carries one is refused, as a program and as a module", (version) => {
    const doc = sampleAs(version)
    const fn = (doc["modules"] as Array<{ functions: Array<{ body: unknown[] }> }>)[0]!.functions[0]!
    fn.body.push({ k: "expr", expr: relOf(sample()) })
    expect(() => decodeTsirProgram(doc)).toThrow(new RegExp(`src/sample\\.ts: the \`rel\` comparison at src/sample\\.ts:1:1: a ${version.replace(/[./]/g, "\\$&")} document does not carry the \`rel\` node \\(tsir/0\\.13\\)`))
    const module = (doc["modules"] as unknown[])[0]
    expect(() => decodeTsirModule(version, module, { types: allGoldenTypes })).toThrow(/does not carry the `rel` node/)
  })

  it("a `rel` nested in a constant or a spec is found too", () => {
    const inConstant = sampleAs(TSIR_0_12)
    const constant = (inConstant["modules"] as Array<{ constants: Node[] }>)[0]!.constants[0]!
    constant["value"] = { k: "not", arg: relOf(sample()), type: { k: "bool" }, span: constant["span"] }
    expect(() => decodeTsirProgram(inConstant)).toThrow(/does not carry the `rel` node/)
    const inSpec = sampleAs(TSIR_0_12)
    const fn = (inSpec["modules"] as Array<{ functions: Array<{ specs: { ensures: Node[] } | null }> }>)[0]!.functions[0]!
    fn.specs!.ensures.push(relOf(sample()))
    expect(() => decodeTsirProgram(inSpec)).toThrow(/does not carry the `rel` node/)
  })

  it("in every version, a `rel` whose operands are both numbers is malformed (two numbers compare with `num`); one number is admitted", () => {
    for (const [l, r] of [[numLit(1), numLit(2)], [numLit(1), { ...numLit(2), type: { k: "lit", value: 2 } }], [{ ...numLit(1), type: { k: "lit", value: 1 } }, numLit(2)]] as const) {
      const doc = sample()
      Object.assign(relOf(doc), { l, r })
      expect(() => decodeTsirProgram(doc)).toThrow(/the `rel` comparison at src\/sample\.ts:1:1: both operands are numbers/)
      expect(() => decodeTsirModule(SCHEMA_VERSION, (doc["modules"] as unknown[])[0])).toThrow(/both operands are numbers/)
    }
    const mixedLeft = sample()
    relOf(mixedLeft)["l"] = numLit(1)
    expect(() => decodeTsirProgram(mixedLeft)).not.toThrow()
    const mixedRight = sample()
    relOf(mixedRight)["r"] = numLit(1)
    expect(() => decodeTsirProgram(mixedRight)).not.toThrow()
  })
})

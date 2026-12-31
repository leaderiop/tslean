import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome, Translation } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"
import { lean } from "./support/lean-probe.ts"
import { defectsOf } from "./support/no-defects.ts"
import { inside, throwingIn } from "./support/planted.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-P6-772: an error of ts-lean in a type, in its codec, in its shape or in the signature of a call refuses everything that depends on it; in the
 * layout, in the link and in what a whole file is made of it ends the run by name. No program is known that shows one, so each is planted: a part of
 * the program, or a table, throws when a function of the translator with a given name reads it. */

/** `value` with a `key` that throws inside the function `at` of the translator. */
function broken<T extends object>(value: T, key: keyof T, at: string): T {
  const own = value[key]
  return Object.defineProperty({ ...value }, key, { enumerable: true, get: () => { if (inside(at)) throw new Error(`planted in ${at}`); return own } })
}

const said = (outcome: DeclarationOutcome | undefined): string => (outcome === undefined ? "absent" : outcome.status === "refused" ? outcome.code : outcome.status)
const thrownBy = (run: () => unknown): Error => {
  try {
    run()
  } catch (error) {
    return error as Error
  }
  throw new Error("nothing was thrown")
}

/** Every file of a program as one text for Lean. */
function programText({ root, files, modules }: Translation): string {
  const own = [...modules.values()].map((m) => m.file)
  const first = [`${root}/External.lean`, `${root}/Shapes.lean`, ...own]
  const last = [`${root}/Oracle.lean`]
  const order = [...first, ...Object.keys(files).filter((path) => ![...first, ...last, `${root}.lean`].includes(path)), ...last]
  return ["import TsLean", "import TsLean.Value", "import TsLean.Oracle", "import TsLean.Lib.Effect", ...order.map((path) => `section\n${files[path]!.split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\nend`)].join("\n")
}

describe("a type of the corpus", () => {
  const GOLDENS = join(import.meta.dirname, "../../../fixtures/golden/tsir")
  const corpus = (): readonly TsirModule[] => {
    const { modules } = readTsirGoldens(GOLDENS)
    const wanted = new Set<string>(["apps/matcher-union.ts", "apps/matcher-refs.ts", "apps/matcher.ts"])
    for (const module of modules) if (wanted.has(module.path)) for (const used of modules) if (JSON.stringify(module).includes(`:${used.path}#`)) wanted.add(used.path)
    return modules.filter((m) => wanted.has(m.path))
  }
  const modules = corpus()
  const every = modules.flatMap((m) => [...m.types, ...m.constants, ...m.functions].map((decl) => ({ id: decl.id as string, text: JSON.stringify({ ...decl, specs: null }) })))
  /** `id` and all that names it, itself or through others: read from the text of the TSIR, not by the walk of the translator. */
  const dependents = (id: string): ReadonlySet<string> => {
    const found = new Set([id])
    for (let before = 0; before < found.size;) {
      before = found.size
      for (const { id: other, text } of every) if ([...found].some((one) => text.includes(`"${one}"`))) found.add(other)
    }
    return found
  }
  const PART = { record: "fields", union: "variants", typeofUnion: "members", alias: "target", enum: "members" } as const
  const clean = translate(modules)
  const types = modules.flatMap((m) => m.types)
  const STAGES = [["shapes", "formOf", (d: TsirTypeDecl) => d.k === "record" || d.k === "union" || d.k === "typeofUnion"], ["codecs", "declCodec", (d: TsirTypeDecl) => d.k === "record" || d.k === "union"], ["types", "emitGroupOf", () => true]] as const

  it.each(STAGES)("an error in its %s refuses it, all that depends on it and nothing else", { timeout: 300_000 }, (_, at, has) => {
    const shown: string[] = []
    let least = every.length
    for (const decl of types.filter(has)) {
      const program = modules.map((m) => ({ ...m, types: m.types.map((d) => (d.id === decl.id ? broken(d, PART[d.k] as never, at) : d)) }))
      const { result, defects } = defectsOf(() => translate(program))
      if (defects.length === 0) continue
      shown.push(decl.id)
      expect(result.defects).toEqual(defects)
      // The members of a recursive group are written together, and the codec of a union and those of its members read each other: these meet the error too.
      const met = new Set(defects.map((d) => d.id))
      const refused = new Set([decl.id as string, ...met].flatMap((id) => [...dependents(id)]))
      expect(new Set(defects.map((d) => d.detail))).toEqual(new Set([`a defect of ts-lean, not of the program: planted in ${at}`]))
      least = Math.min(least, refused.size)
      for (const { id } of every) {
        const was = said(clean.declarations.get(id))
        expect(said(result.declarations.get(id)), `${id} for ${decl.id}`).toEqual(met.has(id) ? "TSL-E599" : !refused.has(id) ? was : was === "emitted" ? "TSL-E507" : expect.stringMatching(/^TSL-E5/))
      }
      // None of them counts as judged.
      for (const entry of result.oracle) if (refused.has(entry.key)) expect(entry.refused, entry.key).toMatch(/^the translator refused it \(TSL-E5/)
    }
    expect(shown.length).toBeGreaterThan(2)
    expect(least).toBeLessThan(every.length / 2)
  })
})

const PATH = "a.ts"
const SPAN = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as TsirType
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${PATH}#${name}` }) as TsirType
const record = (name: string, fields: Readonly<Record<string, TsirType>>): TsirTypeDecl =>
  ({ k: "record", id: `t:${PATH}#${name}`, name, exact: false, fields: Object.entries(fields).map(([field, type]) => ({ name: field, type, optional: false })) }) as unknown as TsirTypeDecl
const one = { k: "lit", value: 1, type: NUM, span: SPAN }
const returns = (value: unknown): never => [{ k: "return", value, span: SPAN }] as never
const call = (name: string, args: readonly unknown[] = []): unknown => ({ k: "call", callee: `v:${PATH}#${name}`, args, type: NUM, span: SPAN })
const local = (name: string, type: TsirType): unknown => ({ k: "var", ref: `l:${name}`, type, span: SPAN })
const ext = (type: TsirType): unknown => ({ k: "extCall", ext: "x:pkg:lib#f", args: [{ k: "lit", value: 1, type, span: SPAN }], type: NUM, span: SPAN })
const fn = (name: string, body: unknown, params: Readonly<Record<string, TsirType>> = {}, path = PATH) => functionOf(path, name, { params, result: NUM, body: returns(body) })
const statuses = (t: Translation): Readonly<Record<string, string>> => Object.fromEntries([...t.declarations].map(([id, d]) => [id.slice(id.indexOf("#") + 1), said(d)]))

describe("the program that is left", () => {
  const program = (at: string): readonly TsirModule[] => [
    moduleOf(PATH, {
      types: [broken(record("Bad", { n: NUM }) as never, "fields" as never, at), record("Holds", { bad: ref("Bad"), list: { k: "array", elem: ref("Bad"), readonly: true } as TsirType }), record("Fine", { s: { k: "str" } as TsirType })],
      functions: [fn("takes", one, { b: ref("Bad") }), fn("far", one, { h: ref("Holds") }), fn("calls", call("far", [local("h", ref("Holds"))]), { h: ref("Holds") }), fn("fine", one, { f: ref("Fine") }), fn("none", one), fn("list", one, { bs: { k: "option", some: ref("Bad"), none: "null" } as TsirType })],
    }),
    moduleOf("b.ts", { functions: [fn("other", one, { b: ref("Bad") }, "b.ts"), fn("free", call("none"), {}, "b.ts")] }),
  ]
  it.each(["formOf", "declCodec", "recordForm", "#own"])("is Lean, and names the refused type nowhere (%s)", { timeout: 900_000 }, async (at) => {
    const { result } = defectsOf(() => translate(program(at)))
    expect(statuses(result)).toEqual({ Bad: "TSL-E599", Holds: "TSL-E507", Fine: "emitted", takes: "TSL-E507", far: "TSL-E507", calls: "TSL-E507", list: "TSL-E507", other: "TSL-E507", fine: "emitted", none: "emitted", free: "emitted" })
    expect(result.declarations.get(`t:${PATH}#Holds`)).toMatchObject({ because: `t:${PATH}#Bad`, detail: "type Holds holds `Bad`, which the translator refused (TSL-E599)" })
    expect(result.declarations.get("v:b.ts#other")).toMatchObject({ because: `t:${PATH}#Bad`, detail: "uses the type Bad of a.ts, which the translator refused (TSL-E599)" })
    // Its name stands where it is refused and where it is declared as a type nothing is known of.
    const naming = Object.values(result.files).flatMap((text) => text.split("\n")).filter((line) => /Record_(?:Bad|Holds)\b/.test(line))
    expect(naming).toEqual(["opaque Record_Bad : Type", "opaque Record_Holds : Type"])
    const run = await lean(programText(result))
    expect(run.output).not.toContain("error")
    expect(run.status).toBe(0)
  })
  it("a type that has nothing to do with it is emitted, whichever asks for the shapes first", () => {
    const types = [record("First", { s: NUM }), broken(record("Bad", { n: NUM }) as never, "fields" as never, "formOf"), record("Last", { t: NUM })]
    expect(statuses(defectsOf(() => translate([moduleOf(PATH, { types })])).result)).toEqual({ First: "emitted", Bad: "TSL-E599", Last: "emitted" })
  })
  it("an error in what the oracle of a function imports refuses that function", () => {
    const type = Object.defineProperty({}, "k", { enumerable: true, get: () => { if (inside("foreignCodecOwners")) throw new Error("planted"); return "num" } }) as TsirType
    const { result } = defectsOf(() => translate([moduleOf(PATH, { functions: [fn("f", one, { n: type }), fn("g", one)] })]))
    expect(statuses(result)).toEqual({ f: "TSL-E599", g: "emitted" })
  })
  it("a type with the same structure meets the same error and is refused too", () => {
    const { result } = defectsOf(() => translate([moduleOf(PATH, { types: [broken(record("A", { n: NUM }) as never, "fields" as never, "formOf"), record("Twin", { n: NUM })], functions: [fn("f", one, { t: ref("Twin") })] })]))
    expect(statuses(result)).toEqual({ A: "TSL-E599", Twin: "emitted", f: "emitted" })
    const shared = Object.defineProperty({}, "k", { enumerable: true, get: () => { if (inside("formOf")) throw new Error("planted"); return "num" } }) as TsirType
    const both = defectsOf(() => translate([moduleOf(PATH, { types: [record("A", { n: shared }), record("Twin", { n: shared })], functions: [fn("f", one, { t: ref("Twin") }), fn("g", one)] })]))
    expect(statuses(both.result)).toEqual({ A: "TSL-E599", Twin: "TSL-E599", f: "TSL-E507", g: "emitted" })
  })
})

describe("the externals", () => {
  it("an error in the signature of a call refuses each function with that call, and its users", () => {
    const type = Object.defineProperty({}, "k", { enumerable: true, get: () => { if (inside("collectExternalSignatures")) throw new Error("planted"); return "num" } }) as TsirType
    const { result, defects } = defectsOf(() => translate([moduleOf(PATH, { functions: [fn("a", ext(type)), fn("b", ext(type)), fn("c", ext(NUM)), fn("d", call("a"))] })]))
    expect(statuses(result)).toEqual({ a: "TSL-E599", b: "TSL-E599", c: "emitted", d: "TSL-E507" })
    expect(result.defects).toEqual(defects)
    expect(result.files[`${result.root}/External.lean`]!.match(/^opaque /gm)).toHaveLength(1)
  })
})

describe("the link", () => {
  const program = (): readonly TsirModule[] => [moduleOf(PATH, { functions: [fn("a", one), fn("b", call("a")), fn("c", one)] })]
  const A = `v:${PATH}#a`
  it("an error where the text of a function is placed refuses it and its users", () => {
    const { result } = defectsOf(() => throwingIn("assembleFunctions", "set", (key, line) => key === A && typeof line === "number", () => translate(program()), 1))
    expect(statuses(result)).toEqual({ a: "TSL-E599", b: "TSL-E507", c: "emitted" })
  })
  it("one that comes again for the refused function ends the run with its name", () => {
    const { result } = defectsOf(() => thrownBy(() => throwingIn("assembleFunctions", "set", (key, line) => key === A && typeof line === "number", () => translate(program()))))
    expect(result.message).toBe(`ts-lean internal error: ${A} is refused and meets an error of ts-lean again: a defect of ts-lean, not of the program: planted in assembleFunctions`)
  })
  it("an error in what a recursive function is used for refuses that function, also where it comes each time", () => {
    const loops = moduleOf(PATH, { functions: [fn("a", call("a")), fn("b", call("a")), fn("c", one)] })
    const { result } = defectsOf(() => throwingIn("usesIn", "get", (key) => key === A, () => translate([loops])))
    expect(statuses(result)).toEqual({ a: "TSL-E599", b: "TSL-E507", c: "emitted" })
  })
})

describe("where nobody knows what depends on it the run ends by name", () => {
  it("a type whose parts cannot be read, so that nobody knows what holds what", () => {
    const { result } = defectsOf(() => thrownBy(() => translate([moduleOf(PATH, { types: [broken(record("R", { n: NUM }) as never, "fields" as never, "declEdges")] })])))
    expect(result.message).toMatch(/^ts-lean internal error: the .* of the program: planted in declEdges$/)
  })
  const program = (): readonly TsirModule[] => [moduleOf(PATH, { types: [record("R", { n: NUM })], functions: [fn("a", one), fn("b", call("a")), fn("r", one, { r: ref("R") })] }), moduleOf("dir/c.ts", { functions: [fn("c", one, {}, "dir/c.ts")] })]
  const anything = (): boolean => true
  it.each([
    ["layout", "layoutProblems", "get", (key: unknown) => key === "dir.c", "the layout of the module dir/c.ts"],
    ["link", "linkProgram", "set", (key: unknown, value: unknown) => key === `v:${PATH}#b` && Array.isArray(value), "the link of the program, whose modules import one another"],
    ["shapes", "collectShapes", "get", anything, "the file TsLeanCorpus/Shapes.lean, which has the types of every module"],
  ] as const)("%s", (_, at, method, picks, place) => {
    const { result, defects } = defectsOf(() => thrownBy(() => throwingIn(at, method, picks, () => translate(program()))))
    expect(result.message).toBe(`ts-lean internal error: ${place}: planted in ${at}`)
    expect(result.cause).toMatchObject({ message: `planted in ${at}` })
    expect(defects).toEqual([])
  })
  it("a declaration of the link", () => {
    const { result } = defectsOf(() => thrownBy(() => throwingIn("closeOverUses", "get", (key) => key === `v:${PATH}#b`, () => translate(program()))))
    expect(result.message).toBe(`ts-lean internal error: the link of v:${PATH}#b: planted in closeOverUses`)
  })
  it("the oracle of a module, outside of its entries", () => {
    const [first, second] = program()
    const { result } = defectsOf(() => thrownBy(() => translate([first!, broken(second!, "path", "renderModule")])))
    expect(result.message).toBe("ts-lean internal error: the oracle of the module dir/c.ts: planted in renderModule")
  })
  it("the file of a module", () => {
    const paths = program().map((m) => m.path)
    const { result } = defectsOf(() => thrownBy(() => throwingIn("translateHeld", "set", (key, value) => key === paths[1] && typeof value === "object" && value !== null && "imports" in value, () => translate(program()))))
    expect(result.message).toBe("ts-lean internal error: the file of the module dir/c.ts: planted in translateHeld")
  })
})

import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { TranslatorRefusal } from "../src/refusal.ts"
import { isWellFormedUtf16, shownLiteral, shownText } from "../src/print.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { lean } from "./support/lean-probe.ts"
import { defectsOf } from "./support/no-defects.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-P6-770: a name of the program can be a text that no file and no Lean `String` can carry. A reason that quotes one shows its escape, a table
 * that Lean compares with it has no entry, and an error of ours in the entry of one declaration refuses that declaration alone. */

const DIR = "packages/translate/test/fixtures/a-name-that-is-no-text"
const recorded = recordings(import.meta.url)
let result: Translation
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  result = translate(program.modules)
}, 300_000)

const LONE = "contains a lone surrogate"
/** Why each declaration has no oracle, and the code of those that are refused. */
const ROWS: Readonly<Record<string, readonly [reason: string, code?: string]>> = {
  fieldWithoutForm: ["field \\u{D800}: `bigint` has no tsl-value/0 encoding"],
  chainToNull: ["`?.\\u{D800}` whose value is", "TSL-E500"],
  throwsFunction: ["field \\u{D800}: a function value cannot cross the oracle boundary"],
  beforeTheTag: ["`.\\u{D800}` of a value of the union", "TSL-E500"],
  byTagName: [LONE],
  byTagValue: [LONE],
  table: ["field \\u{D800}: a function value"],
  "Named.\ud800": [LONE],
  "Named.\udc00": [LONE],
}
const nameOf = (key: string): string => key.slice(key.indexOf("#") + 1)

describe("a name with a lone surrogate (T-P6-770)", () => {
  it("each declaration has its own result, and its reason shows the name", () => {
    expect(result.projectRefusals).toEqual([])
    const without = result.oracle.filter((e) => e.refused !== null)
    expect(new Set(without.map((e) => e.name))).toEqual(new Set(Object.keys(ROWS)))
    for (const { key, name, refused } of without) {
      const [reason, code] = ROWS[name]!
      expect(refused, name).toContain(reason)
      expect(isWellFormedUtf16(refused!), name).toBe(true)
      const outcome = result.declarations.get(key)
      if (outcome === undefined) continue
      expect(outcome.status === "refused" ? outcome.code : undefined, name).toBe(code)
      if (outcome.status === "refused") expect(outcome.detail, name).toContain(reason)
    }
    for (const name of ["ok", "Spelled.\\u{D800}"]) expect(result.oracle.find((e) => nameOf(e.key) === name)!.refused, name).toBeNull()
  })
  it("no file has a raw one, and the table has no key for a name that no request can carry", () => {
    expect(Object.entries(result.files).filter(([, text]) => !isWellFormedUtf16(text)).map(([path]) => path)).toEqual([])
    const oracle = Object.entries(result.files).find(([path]) => path.endsWith("/Input/Oracle.lean"))![1]
    const keys = [...oracle.matchAll(/^ {2}\("(.*)", entry_\d+\),?$/gm)].map((m) => nameOf(m[1]!))
    // The one key of this look is that of the name that is spelled so.
    expect(keys.filter((key) => key.includes("D800"))).toEqual(["Spelled.\\\\u{D800}"])
    expect(keys).toContain("ok")
  })
  it("the real Lean compiler takes every file", { timeout: 900_000 }, async () => {
    const { root, files, modules } = result
    const module = [...modules.values()][0]!.file
    const last = [`${root}/Oracle.lean`, `${root}.lean`]
    const order = [`${root}/External.lean`, `${root}/Shapes.lean`, module]
    const bodies = [...order, ...Object.keys(files).filter((path) => ![...order, ...last].includes(path)), last[0]!].map((path) => `section\n${files[path]!.split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\nend`)
    const run = await lean(["import TsLean", "import TsLean.Value", "import TsLean.Oracle", ...bodies].join("\n"))
    expect(run.output).not.toContain("error")
    expect(run.status).toBe(0)
  })

  const PATH = "apps/ports.ts"
  const NUM = { k: "num" } as TsirType
  const NEVER = { k: "lib", model: NEVER_MODEL, args: [] } as unknown as TsirType
  const effect = (R: TsirType): TsirType => ({ k: "lib", model: EFFECT_MODEL, args: [NUM, NEVER, R] }) as unknown as TsirType
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${PATH}#${name}` }) as TsirType
  const record = (name: string, field: string, type: TsirType) => ({ k: "record", id: `t:${PATH}#${name}`, name, exact: false, fields: [{ name: field, type, optional: false }] })
  const get = { k: "fn", params: [NUM], result: effect(NEVER), throws: null } as unknown as TsirType
  it.each([["a port", "\ud800", "get", get], ["an operation", "P", "\ud800", get], ["a data field", "P", "\ud800", NUM]] as const)("an Effect function with the name on %s has no oracle", (_, port, member, type) => {
    const types = [record("Svc", port, ref("Port")), record("Port", member, type)] as never
    const { oracle, files } = translate([moduleOf(PATH, { types, functions: [functionOf(PATH, "run", { result: effect(ref("Svc")), body: [] }), functionOf(PATH, "ok", { result: NUM, body: [] })] })])
    expect(oracle.map((e) => [e.name, e.refused])).toEqual([["ok", null], ["run", `the name "\\ud800" ${LONE}`]])
    expect(Object.values(files).every(isWellFormedUtf16)).toBe(true)
  })

  it("the text of a refusal, of a comment and of a Lean literal shows it one way, and leaves every other text alone", () => {
    expect(new TranslatorRefusal("TSL-E500", "a \udc00")).toMatchObject({ detail: "a \\u{DC00}", message: "TSL-E500: a \\u{DC00}" })
    expect(shownText("a\ud800\udc00b\udfff\ud800")).toBe("a\ud800\udc00b\\u{DFFF}\\u{D800}")
    expect(shownText("$& \n \\u{D800} \ufffd")).toBe("$& \n \\u{D800} \ufffd")
    expect(shownLiteral('"\ud800\n')).toBe('"\\"\\\\u{D800}\\n"')
  })
})

describe("an error of ours in the entry of one declaration (T-P6-770)", () => {
  const PATH = "input.ts"
  const span = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
  const NUM = { k: "num" } as TsirType
  /** Whether the function `name` of the translator is at work. */
  const inside = (name: string): boolean => {
    const traced = Error as ErrorConstructor & { stackTraceLimit: number }
    const { stackTraceLimit } = traced
    traced.stackTraceLimit = 100
    const { stack } = new Error()
    traced.stackTraceLimit = stackTraceLimit
    return stack!.includes(`at ${name} `)
  }
  let planted = false
  // The type itself throws when the oracle asks for its codec. No module is replaced: the files of this test project share them.
  const STR = Object.defineProperty({}, "k", {
    enumerable: true,
    get: () => { if (planted && inside("codecOf")) throw new Error("planted \ud800"); return "str" },
  }) as TsirType
  const one = { k: "lit", value: 1, type: NUM, span }
  const text = { k: "lit", value: "a", type: STR, span }
  const returns = (value: unknown): never => [{ k: "return", value, span }] as never
  const callback = { k: "fn", params: [STR], result: NUM, throws: null } as unknown as TsirType
  const self = { k: "ref", decl: `t:${PATH}#C` } as TsirType
  const program = (): TsirModule => moduleOf(PATH, {
    // The oracle has an entry of its own for the member, on an object that `new` makes.
    types: [{ k: "record", id: `t:${PATH}#C`, name: "C", exact: false, fields: [{ name: "n", type: NUM, optional: false }], noConstruction: true }] as never,
    functions: [
      functionOf(PATH, "C.m", { params: { self, g: callback }, result: NUM, body: returns(one) }),
      functionOf(PATH, "fine", { result: NUM, body: returns(one) }),
      functionOf(PATH, "given", { params: { g: callback }, result: NUM, body: returns(one) }),
      functionOf(PATH, "says", { result: STR, body: returns(text) }),
      functionOf(PATH, "uses", { result: STR, body: returns({ k: "call", callee: `v:${PATH}#says`, args: [], type: STR, span }) }),
    ],
    constants: [{ id: `v:${PATH}#word`, name: "word", exported: true, type: STR, value: text, span }] as never,
  })
  const during = <T>(run: () => T): T => {
    planted = true
    try {
      return run()
    } finally {
      planted = false
    }
  }

  it("refuses it TSL-E599 and its users TSL-E507, says so, and leaves the others as they are", () => {
    const clean = translate([program()])
    expect(clean.defects).toEqual([])
    const { result, defects } = defectsOf(() => during(() => translate([program()])))
    const codes = Object.fromEntries([...result.declarations].map(([id, d]) => [nameOf(id), d.status === "refused" ? d.code : d.status]))
    // `given` and `C.m` meet it each time their inputs are asked: a declaration that met one is not asked again.
    expect(codes).toEqual({ C: "emitted", "C.m": "TSL-E599", fine: "emitted", given: "TSL-E599", says: "TSL-E599", uses: "TSL-E507", word: "TSL-E599" })
    expect(defects.map((d) => nameOf(d.id)).sort()).toEqual(["C.m", "given", "says", "word"])
    expect(result.defects).toEqual(defects)
    expect(defects[0]!.detail).toBe("a defect of ts-lean, not of the program: planted \\u{D800}")
    // None of them counts as judged: each has no oracle, and the reason is the refusal.
    const refused = new Map(result.oracle.map((e) => [e.name, e.refused]))
    for (const name of ["C.m", "given", "says", "word"]) expect(refused.get(name), name).toBe(`the translator refused it (TSL-E599: ${defects[0]!.detail})`)
    expect(refused.get("fine")).toBeNull()
    expect(result.declarations.get(`v:${PATH}#fine`)).toMatchObject({ status: "emitted", lean: (clean.declarations.get(`v:${PATH}#fine`) as { readonly lean: string }).lean })
  })
  it("ends the run where the error comes again though the declaration is refused", () => {
    let calls = 0
    const bad = Object.defineProperty(functionOf(PATH, "bad", { result: NUM, body: returns(one) }), "exported", {
      enumerable: true,
      get: () => { if (inside("renderEntries") || inside("render")) throw new Error(`planted ${++calls}`); return true },
    })
    const { result: thrown, defects } = defectsOf(() => {
      try {
        return translate([moduleOf(PATH, { functions: [bad] })])
      } catch (error) {
        return error
      }
    })
    expect(thrown).toMatchObject({ message: `ts-lean internal error: v:${PATH}#bad is refused and meets an error of ts-lean again: a defect of ts-lean, not of the program: planted 2` })
    expect(defects).toHaveLength(2)
  })
})

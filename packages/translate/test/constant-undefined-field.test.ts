import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { AT, NUM, STR, arrayOf, at, constOf, fails, field, global, index, libCall, lit, objectOf, option, outcome, undef } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { stringTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-220: the reference run of a constant tells a place that holds `undefined` from one that is not there. `undefined` is a value of
 * `unknown`, so a field, a cast or an own key at that type has it. Every constant of the fixture is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/constant-undefined-field"

async function moduleAt(file: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused").map((o) => [o.decl, ...o.codes])).toEqual([])
  return program.modules.find((m) => m.path === `${DIR}/${file}`)!
}

const load = async (file: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, DIR, file)).href)) as Record<string, unknown>
const refusals = (mod: TsirModule): Record<string, string> =>
  Object.fromEntries([...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))
const textOf = (mod: TsirModule, guards: readonly string[] = []): string => [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a constant that reads a place holding `undefined` (T-P6-220)", () => {
  it("is Node's value in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await moduleAt("input.ts")
    expect(refusals(mod)).toEqual({})
    const node = await load("input.ts")
    expect(["field", "fieldNull", "fieldTested", "fieldText", "deep", "deepMay", "castUndefined", "castNil"].map((name) => node[name])).toEqual(["undefined", "null", "absent", "no text", "undefined", "undefined", "undefined", "null"])
    expect(mod.constants.map((c) => c.name).sort()).toEqual(Object.keys(node).sort())
    const outcome = await lean(textOf(mod, mod.constants.map((c) => `#guard decide (${c.name} = ${stringTerm(node[c.name] as string)})`)), { name: "ConstantUndefinedField" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("read at a type without `undefined`, or not there, is refused, and Lean does not compute it", { timeout: 600000 }, async () => {
    const mod = await moduleAt("refused.ts")
    const left = (what: string): string => `TSL-E502: has an initialiser that leaves the verified model when the module loads: ${what} leaves the verified model: an operation the model does not support`
    expect(refusals(mod)).toEqual({
      kindOfUndefined: left("reading `.v` at 11:56 (an `unknown` value narrowed to a kind it does not hold)"),
      valueOfUndefined: left("reading `.v` at 12:57 (an absent value narrowed to its value type)"),
      recordOfUndefined: left("reading `.v` at 13:57 (an absent value narrowed to its value type)"),
      bothOfUndefined: left("reading `.v` at 14:57 (an absent value narrowed to its value type)"),
      optionalAbsent: left("reading the absent field `.v` at 15:60"),
      assertedUndefined: left("the assumed cast at 16:44 (`a:nonNull.1`) is violated: the value is absent"),
    })
    reference.enabled = false
    try {
      const outcome = await lean(textOf(mod), { name: "ConstantUndefinedFieldUnchecked" })
      expect(outcome.output.match(/: error/g)).toHaveLength(mod.constants.length)
    } finally {
      reference.enabled = true
    }
  })

  it("a field that is not there has no `undefined` for `unknown` to hold; one that is there has", () => {
    const holds = objectOf({ v: undef() })
    expect(outcome(field(holds, "v", UNKNOWN_TYPE))).toBe("undefined")
    expect(outcome(field(holds, "w", UNKNOWN_TYPE))).toBe(fails(`reading the absent field \`.w\` at ${AT}`, "unsupported", false))
    expect(outcome(field(holds, "w", option(UNKNOWN_TYPE)))).toBe("undefined")
  })

  it.each([
    ["by index", (o: TsirExpr, key: string, type: TsirType) => index(o, lit(key), type)],
    ["by name", (o: TsirExpr, key: string, type: TsirType) => field(o, key, type)],
  ] as const)("an own key of a plain object, %s: a nil it holds is a value of `unknown`, a key it does not own is none", (_name, read) => {
    const alias = { k: "alias", id: "t:input.ts#Any", name: "Any", target: UNKNOWN_TYPE } as unknown as TsirTypeDecl
    const type = (value: TsirType): TsirType => ({ k: "map", key: STR, value, plain: true }) as TsirType
    const holder = (value: TsirType) => constOf("K", { ...libCall("Object.fromEntries:record", null, arrayOf(arrayOf(lit("u"), undef()), arrayOf(lit("n"), lit(null)))), type: type(value) } as TsirExpr)
    const run = (key: string, value: TsirType): string => outcome(read(global("K", type(value)), key, value), { constants: [holder(value)], types: [alias] }).replace(/^/, "")
    const absent = (key: string): string => fails(`reading the absent property \`${key}\` at ${AT}, where its type has no \`undefined\``, "unsupported", false)
    expect(["u", "n", "z"].map((key) => run(key, UNKNOWN_TYPE))).toEqual(["undefined", "null", absent("z")])
    expect(run("u", { k: "ref", decl: alias.id })).toBe("undefined")
    expect(["u", "n"].map((key) => run(key, NUM))).toEqual([absent("u"), absent("n")])
  })

  it("a cast of a nil is violated at a type without one, and at no other", () => {
    const cast = (value: TsirExpr, to: TsirType): string => outcome(at({ k: "assumeCast", arg: value, to, assumption: "A1" } as never, to))
    const violated = fails(`the assumed cast at ${AT} (\`A1\`) is violated: the value is absent`, "unsupported", false)
    expect([undef(), lit(null)].map((v) => cast(v, UNKNOWN_TYPE))).toEqual(["undefined", "null"])
    expect([undef(), lit(null)].map((v) => cast(v, NUM))).toEqual([violated, violated])
  })
})

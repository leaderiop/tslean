import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { isMonadic } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-175: a nil test and a `typeof` of an `unknown` element, tuple member or property read the carrier, where an earlier test of
 * the same read left a type that is no kind of it (`{}`, `{} | null`, `{} | undefined`). Every constant of the fixture is judged
 * against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unknown-element-nil-test"
const REL = `${DIR}/input.ts`

async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  // A comparison with a value that is no nil reads the union of kinds the predicate names: no value of the carrier (T-P6-215).
  expect(outcomes.filter((o) => o.status === "refused").map((o) => [String(o.decl).split("/").pop(), ...o.codes])).toEqual([["refused.ts#compared", "TSL-E101"], ["refused.ts#comparedLeft", "TSL-E101"]])
  return program.modules.find((m) => m.path === rel) as TsirModule
}

/** The constants that hold where a written predicate falsely claims a nil: a read at a nil is at a kind, so it is still checked. */
const FAILING = ["CLAIMED_NULL_FALSE", "CLAIMED_NULL_TESTED_FALSE"]

/** The emitted text of the function `name`. */
const body = (mod: TsirModule, name: string): string => {
  const lines = moduleText(mod)
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `))
  const end = lines.findIndex((l, i) => i > start && l !== "" && !l.startsWith(" "))
  return lines.slice(start, end).join("\n").trim()
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
const term = (v: unknown): string => (typeof v === "number" ? `TsLean.JsNum.int (${v})` : str(v as string))

describe("a nil test and a `typeof` of an `unknown` element or member after an earlier test of it (T-P6-175)", () => {
  it("has an emission everywhere, and the read binds nothing", async () => {
    const mod = await fixture()
    const { declarations } = translate([mod])
    const names = new Map(mod.constants.map(({ id, name }) => [id as string, name]))
    const refused = [...declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id), o.code, o.detail] as const] : []))
    expect(refused.map(([name, code]) => [name, code])).toEqual(FAILING.map((name) => [name, "TSL-E502"]))
    for (const [name, , detail] of refused) expect(detail, name).toMatch(/an `unknown` value narrowed to a kind it does not hold/)
    for (const name of ["member", "element", "tagged", "onlyNull"]) {
      expect(body(mod, name), name).toContain("TsLean.Unknown.")
      expect(body(mod, name), name).not.toMatch(/←|getDM/)
    }
    // A read at a kind is extracted from the carrier: the nil's answer is not given to a value falsely claimed to be one.
    for (const name of ["claimedNull", "claimedNullTested"]) expect(body(mod, name), name).toMatch(/\(TsLean\.Unknown\.asNull .*\)\.getDM/)
  })

  it("the `isNull` / `isUndef` forms of TSIR read the carrier as `===` does", async () => {
    const mod = await fixture()
    const tested = {
      ...mod,
      functions: mod.functions.map((fn) =>
        JSON.parse(JSON.stringify(fn), (_, node: unknown) => {
          const e = node as TsirExpr | null
          if (e?.k !== "eq" || e.l.k !== "index" || !(e.r.type.k === "null" || e.r.type.k === "undef")) return node
          const test = { k: "typeTest", op: e.r.type.k === "null" ? "isNull" : "isUndef", arg: e.l, value: null, type: e.type, span: e.span }
          return e.negate ? { k: "not", arg: test, type: e.type, span: e.span } : test
        }) as TsirFunction),
    }
    expect(JSON.stringify(tested)).toMatch(/"op":"isNull"[^]*"op":"isUndef"/)
    for (const name of ["member", "memberSwapped", "element", "elementSwapped", "onlyNull"]) expect(body(tested, name), name).toBe(body(mod, name))
  })

  it("every constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect([node["MEMBER"], node["MEMBER_NUL"], node["MEMBER_UND"], node["ELEMENT"], node["ELEMENT_ABSENT"]]).toEqual(["some", "nil", "nil", "some", "nil"])
    expect([node["TAGGED"], node["TAGGED_NUL"], node["ELEMENT_TAGGED"], node["COUNTED"], node["CLAIMED_NUL"]]).toEqual(["num", "no", 5, 2, "no"])
    const guards = mod.constants.filter(({ name }) => !FAILING.includes(name)).map(({ name }) => `#guard decide (${name} = ${term(node[name])})`)
    expect(guards.length).toBe(61)
    // The two functions of a property, called with an object: no constant of the model builds one.
    const call = node as Record<string, (v: unknown, k: string) => string>
    const object = { n: 1, s: "a", z: null, u: undefined }
    const carried = `(.obj [(${str("n")}, .num (.int 1)), (${str("s")}, .str ${str("a")}), (${str("z")}, .null), (${str("u")}, .undef)])`
    for (const fn of ["property", "propertyTagged"]) {
      for (const k of Object.keys(object)) guards.push(`#guard (match (${fn} ${carried} ${str(k)} : TsLean.JsResult Empty TsLean.JsString).run with | some (.ok s) => s == ${str(call[fn]!(object, k))} | _ => false)`)
    }
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "UnknownElementNilTest" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("only the narrowing to a kind binds", () => {
    const span = { file: "m", start: 0, end: 0, line: 1, column: 1 }
    const object: TsirType = { k: "ref", decl: "t:m#Object" } as TsirType
    const read = (arr: TsirType, type: TsirType) =>
      ({ k: "index", arr: { k: "var", ref: "l:t", type: arr, span }, index: { k: "lit", value: 0, type: { k: "num" }, span }, type, span }) as unknown as TsirExpr
    for (const receiver of [{ k: "tuple", elems: [UNKNOWN_TYPE], readonly: false }, { k: "array", elem: UNKNOWN_TYPE, readonly: false }] as TsirType[]) {
      for (const type of [UNKNOWN_TYPE, object, { k: "option", some: object, none: "null" } as TsirType]) expect(isMonadic(read(receiver, type))).toBe(false)
      for (const type of [{ k: "str" }, { k: "null" }] as TsirType[]) expect(isMonadic(read(receiver, type))).toBe(true)
    }
  })

  it("any other use of the read keeps its refusal", async () => {
    const mod = await fixture(`${DIR}/refused.ts`)
    const { declarations } = translate([mod])
    const refused = mod.functions.filter(({ name }) => !["isKey", "isWhen"].includes(name))
    expect(refused.map(({ name }) => name).sort()).toEqual(["dated"])
    for (const { id, name } of refused) {
      expect(declarations.get(id as string), name).toMatchObject({
        status: "refused",
        code: "TSL-E500",
        detail: expect.stringMatching(/`instanceof Date` on a `opaque` value that holds no `Date` has no emission/),
      })
    }
  })
})

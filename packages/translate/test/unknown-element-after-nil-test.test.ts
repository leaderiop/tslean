import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-198: an `unknown` element, tuple member or property read where an earlier test of the same read left a type that is no kind of
 * the carrier (`{}`, `{} | null`, `{} | undefined`) is the carrier where it lands at an `unknown` place, where `Array.isArray` asks
 * it, and in a `const` bound to it. Every constant of the fixture is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unknown-element-after-nil-test"
const REL = `${DIR}/input.ts`

/** What the front end refuses in `refused.ts` (T-P6-215): the name holds the carrier, whose uses are inspections, no value of the
 * narrowed type. */
const FRONT_REFUSED: Readonly<Record<string, string>> = {
  argument: "TSL-E305", assigned: "TSL-E101", compared: "TSL-E101", defaulted: "TSL-E101", defaultedInPlace: "TSL-E101", field: "TSL-E101", switched: "TSL-E101", truthy: "TSL-E101",
}

async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(Object.fromEntries(outcomes.filter((o) => o.status === "refused").map((o) => [String(o.decl).split("/").pop(), o.codes.join()]))).toEqual(
    Object.fromEntries(Object.entries(FRONT_REFUSED).map(([name, code]) => [`refused.ts#${name}`, code])),
  )
  return program.modules.find((m) => m.path === rel) as TsirModule
}

/** The constants where a written predicate falsely claims a string: the read of the name at that kind is checked. */
const FAILING = ["CLAIMED_FALSE", "CLAIMED_PASSED_FALSE"]

/** The emitted text of the function `name`. */
const body = (mod: TsirModule, name: string): string => {
  const lines = moduleText(mod)
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `))
  const end = lines.findIndex((l, i) => i > start && l !== "" && !l.startsWith(" "))
  return lines.slice(start, end).join("\n").trim()
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
const term = (v: unknown): string => (typeof v === "number" ? `TsLean.JsNum.int (${v})` : str(v as string))

describe("an `unknown` element or member passed, bound or given to `Array.isArray` after an earlier test of it (T-P6-198)", () => {
  it("has an emission everywhere, and the name holds the carrier", async () => {
    const mod = await fixture()
    const { declarations } = translate([mod])
    const names = new Map([...mod.functions, ...mod.constants].map(({ id, name }) => [id as string, name]))
    const refused = [...declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id), o.code, o.detail] as const] : []))
    expect(refused.map(([name, code]) => [name, code])).toEqual(FAILING.map((name) => [name, "TSL-E502"]))
    for (const [name, , detail] of refused) expect(detail, name).toMatch(/an `unknown` value narrowed to a kind it does not hold/)
    expect(body(mod, "bound")).toMatch(/let x := \(\(TsLean\.Array\.getIndex xs \(TsLean\.JsNum\.int 0\)\)\.getD TsLean\.Unknown\.undef\)\n.*match x with \| \.str x_kind_\d+ => x_kind_\d+/)
    expect(body(mod, "claimedPassed")).toContain("(TsLean.Unknown.asStr x).getDM")
    expect(body(mod, "passedNil")).toMatch(/«show» t\.1\n/)
    expect(body(mod, "listMember")).toContain("(TsLean.Unknown.isArray t.1)")
  })

  it("every constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect([node["PASSED"], node["PASSED_NUM"], node["PASSED_NIL_UND"], node["BOUND"], node["BOUND_NUM"], node["LIST"], node["LIST_STR"]]).toEqual(["a", "number", "undefined", "a", "other", "list", "no"])
    const guards = mod.constants.filter(({ name }) => !FAILING.includes(name)).map(({ name }) => `#guard decide (${name} = ${term(node[name])})`)
    expect(guards.length).toBe(58)
    // The functions of a property, called with an object: no constant of the model builds one.
    const call = node as Record<string, (v: unknown, k: string) => string>
    const object = { n: 1, s: "a", z: null, u: undefined, l: ["b"] }
    const carried = `(.obj [(${str("n")}, .num (.int 1)), (${str("s")}, .str ${str("a")}), (${str("z")}, .null), (${str("u")}, .undef), (${str("l")}, .arr [.str ${str("b")}])])`
    for (const fn of ["propertyPassed", "propertyBound", "propertyList"]) {
      for (const k of Object.keys(object)) guards.push(`#guard (match (${fn} ${carried} ${str(k)} : TsLean.JsResult Empty TsLean.JsString).run with | some (.ok s) => s == ${str(call[fn]!(object, k))} | _ => false)`)
    }
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "UnknownElementAfterNilTest" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a use at the narrowed type keeps its refusal", async () => {
    const mod = await fixture(`${DIR}/refused.ts`)
    const { declarations } = translate([mod])
    // What the translator refuses: the front end has no judgement of the use.
    const refusals: Readonly<Record<string, readonly [string, RegExp]>> = {
      called: ["TSL-E500", /a call of `x`, which holds an `unknown` value, has no emission/],
      dated: ["TSL-E500", /`instanceof Date` on a `opaque` value that holds no `Date` has no emission/],
      returned: ["TSL-E512", /an opaque type → .* has no conversion/],
    }
    const exported = Object.keys(refusals)
    expect(mod.functions.map(({ name }) => name).filter((name) => !/^(is[A-Z]|nameOf|show)/.test(name)).sort()).toEqual(exported)
    for (const { id, name } of mod.functions.filter((f) => exported.includes(f.name))) {
      expect(declarations.get(id as string), name).toMatchObject({
        status: "refused",
        code: refusals[name]![0],
        detail: expect.stringMatching(refusals[name]![1]),
      })
    }
  })

  it("the left operand of `??` is unwrapped at its own type, also where the result is `unknown`", async () => {
    // The front end refuses `xs[0] ?? null` of an `unknown` element (TSL-E101): the module is `returned`, with the body
    // `return xs[0] ?? null` over the element read at `string | undefined`.
    const mod = await fixture(`${DIR}/refused.ts`)
    const returned = mod.functions.find(({ name }) => name === "returned")!
    const { id, span } = returned
    const read = { k: "index", arr: { k: "var", ref: returned.params[0]!.id, type: returned.params[0]!.type, span }, index: { k: "lit", value: 0, type: { k: "lit", value: 0 }, span }, type: { k: "option", some: { k: "str" }, none: "undef" }, span }
    const value = { k: "logic", op: "nullish", l: read, r: { k: "lit", value: null, type: { k: "null" }, span }, type: UNKNOWN_TYPE, span } as unknown as TsirExpr
    const retyped = { ...mod, functions: [{ ...returned, result: UNKNOWN_TYPE, body: [{ k: "return", value }] } as unknown as TsirFunction] }
    expect(translate([retyped]).declarations.get(id as string)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/an `unknown` element read at `option`/) })
  })
})

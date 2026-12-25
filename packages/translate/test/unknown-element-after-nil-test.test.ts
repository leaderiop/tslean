import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-198: an `unknown` element, tuple member or property read where an earlier test of the same read left a type that is no kind of
 * the carrier (`{}`, `{} | null`, `{} | undefined`) is the carrier where it lands at an `unknown` place, where `Array.isArray` asks
 * it, and in a `const` bound to it. Every constant of the fixture is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unknown-element-after-nil-test"
const REL = `${DIR}/input.ts`

async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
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
    expect(guards.length).toBe(55)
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
    const exported = ["argument", "assigned", "called", "compared", "dated", "defaulted", "defaultedInPlace", "field", "listed", "rebound", "returned", "switched", "truthy"]
    expect(mod.functions.map(({ name }) => name).filter((name) => !/^(is[A-Z]|nameOf|show)/.test(name)).sort()).toEqual(exported)
    for (const { id, name } of mod.functions.filter((f) => exported.includes(f.name))) {
      expect(declarations.get(id as string), name).toMatchObject({
        status: "refused",
        code: "TSL-E500",
        detail: expect.stringMatching(name === "called" ? /a call of `x`, which holds an `unknown` value, has no emission/ : /an `unknown` (element|value) read at `\w+` has no narrowing of the carrier/),
      })
    }
  })

  it("the left operand of `??` is unwrapped at its own type, also where the result is `unknown`", async () => {
    // The front end refuses `xs[0] ?? v` with a `v: unknown` (TSL-E305): `defaultedInPlace` with its `??` typed `unknown`.
    const mod = await fixture(`${DIR}/refused.ts`)
    const retyped = {
      ...mod,
      functions: mod.functions.map((fn) =>
        JSON.parse(JSON.stringify(fn), (_, node: unknown) => {
          const e = node as TsirExpr | null
          return e?.k === "logic" && e.op === "nullish" ? { ...e, type: UNKNOWN_TYPE } : node
        }) as TsirFunction),
    }
    const { id } = mod.functions.find(({ name }) => name === "defaultedInPlace")!
    expect(translate([retyped]).declarations.get(id as string)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/an `unknown` element read at `option`/) })
  })
})

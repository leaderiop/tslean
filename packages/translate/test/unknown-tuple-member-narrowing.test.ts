import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isMonadic } from "../src/expr.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-149: a member of type `unknown` of a tuple, read in place where the checker narrowed it (`typeof t[0] === "string" ?
 * t[0].length : 0`), extracts the kind from the carrier, as an element of `unknown[]` does; a member that does not hold the kind
 * is a model failure. T-P6-173: so does a read narrowed by `Array.isArray`, of a member and of an element of `unknown[]`. Every constant of the fixture is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/unknown-tuple-member-narrowing"
const REL = `${DIR}/input.ts`

/** The constants whose value is a model failure: the reference run refuses them, and Lean rejects them without it. */
const FAILING = ["LIE_STR_NUM", "LIE_STR_UND", "LIE_NUM_STR", "LIE_NUL_UND", "LIE_ARR_STR", "LIE_ELEMENT_ABSENT"]

const always = (test: TsirExpr): TsirExpr => ({ k: "lit", value: true, type: test.type, span: test.span })

/** The module, with the condition of each `?:` and `if` of the `lie…` functions replaced by `true` (see the fixture). */
async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  // A member read as a value of a union of kinds: no one constructor of the carrier holds it (T-P6-215).
  expect(outcomes.filter((o) => o.status === "refused").map((o) => [String(o.decl).split("/").pop(), ...o.codes])).toEqual([["refused.ts#either", "TSL-E101"]])
  const mod = program.modules.find((m) => m.path === rel) as TsirModule
  const lying = (fn: TsirFunction): TsirFunction =>
    JSON.parse(JSON.stringify(fn), (_, node: unknown) => {
      const e = node as TsirExpr | TsirStmt | null
      if (e?.k === "cond") return { ...e, test: always(e.test) }
      return e?.k === "if" ? { ...e, cond: always(e.cond) } : node
    }) as TsirFunction
  return { ...mod, functions: mod.functions.map((fn) => (fn.name.startsWith("lie") ? lying(fn) : fn)) }
}

const nodeValues = async (): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>

function term(v: unknown): string {
  if (typeof v === "string") return `TsLean.JsString.ofUtf16 ${JSON.stringify(v)}`
  if (typeof v === "number" && Number.isInteger(v)) return `TsLean.JsNum.int (${v})`
  if (typeof v === "boolean") return String(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}
const probe = (mod: TsirModule, text: readonly string[], guards: readonly string[]): string =>
  `${HEADER([mod])}\n${text.join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

/** The module's emission without the reference run. */
function unchecked(mod: TsirModule): string[] {
  reference.enabled = false
  try {
    return moduleText(mod)
  } finally {
    reference.enabled = true
  }
}

describe("a tuple member of type `unknown` narrowed where it is read (T-P6-149)", () => {
  it("has an emission, and only a member that does not hold the kind refuses its constant", async () => {
    const mod = await fixture()
    const { declarations } = translate([mod])
    const names = new Map<string, string>([...mod.functions, ...mod.constants].map((d) => [d.id as string, d.name]))
    const refused = [...declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id), o.code, o.detail] as const] : []))
    expect(refused.map(([name, code]) => [name, code])).toEqual(FAILING.map((name) => [name, "TSL-E502"]))
    for (const [name, , detail] of refused) expect(detail, name).toMatch(/an `unknown` value narrowed to a kind it does not hold/)
  })

  it("every constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const exports = await nodeValues()
    expect([exports["STR"], exports["STR_UND"], exports["NUL"], exports["LAMBDA"], exports["WHOLE_ALIAS"]]).toEqual([3, -1, true, ["a", "c"], ["null", "other"]])
    expect([exports["ARR_MEMBER"], exports["ARR_MEMBER_STR"], exports["ARR_ELEMENT"], exports["ARR_LOOP"], exports["ARR_SOME"]]).toEqual([3, -1, 2, 3, true])
    const guards = mod.constants.filter(({ name }) => !FAILING.includes(name)).map(({ name }) => `#guard decide (${name} = ${term(exports[name])})`)
    expect(guards.length).toBe(61)
    const outcome = await lean(probe(mod, moduleText(mod), guards), { name: "UnknownTupleMember" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("Lean rejects the unchecked emission of every constant whose member does not hold the kind, and of no other", { timeout: 900000 }, async () => {
    const text = probe(await fixture(), unchecked(await fixture()), [])
    const outcome = await lean(text, { name: "UnknownTupleMemberControl" })
    const lines = text.split("\n")
    const failing = new Set<string>()
    for (const [, line] of outcome.output.matchAll(/:(\d+):\d+: error/g)) {
      const def = lines.slice(0, Number(line)).reverse().find((l) => l.startsWith("def "))
      failing.add(/^def (\w+)/.exec(def ?? "")?.[1] ?? `line ${line}`)
    }
    expect([...failing].sort()).toEqual([...FAILING].sort())
  })

  it("binds only at a kind, through aliases of the tuple and of the member", () => {
    const span = { file: "m", start: 0, end: 0, line: 1, column: 1 }
    const unknownType = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
    const str: TsirType = { k: "str" }
    const ref = (name: string) => ({ k: "ref", decl: `t:m#${name}` }) as TsirType
    const alias = (name: string, target: TsirType) => ({ k: "alias", id: `t:m#${name}`, name, target, span }) as TsirTypeDecl
    const pair = (member: TsirType): TsirType => ({ k: "tuple", elems: [str, member], readonly: false })
    const decls = new Map([alias("Any", unknownType), alias("Pair", pair(ref("Any")))].map((d) => [d.id as string, d]))
    const read = (arr: TsirType, k: number, type: TsirType) =>
      ({ k: "index", arr: { k: "var", ref: "l:t", type: arr, span }, index: { k: "lit", value: k, type: { k: "num" }, span }, type, span }) as unknown as TsirExpr
    for (const tuple of [pair(unknownType), pair(ref("Any")), ref("Pair")]) {
      expect(isMonadic(read(tuple, 1, str), decls)).toBe(true)
      expect(isMonadic(read(tuple, 1, { k: "undef" }), decls)).toBe(true)
      expect(isMonadic(read(tuple, 1, unknownType), decls)).toBe(false)
      expect(isMonadic(read(tuple, 0, str), decls)).toBe(false)
    }
  })

  it("is refused at a type the carrier has no extraction for", async () => {
    // The front end refuses such a read (`either`), so the module is `text`, given the tuple and a body that reads its member.
    const mod = await fixture(`${DIR}/refused.ts`)
    const text = mod.functions.find(({ name }) => name === "text")!
    const span = text.span
    const tuple: TsirType = { k: "tuple", elems: [UNKNOWN_TYPE, { k: "str" }], readonly: false }
    const value = { k: "index", arr: { k: "var", ref: text.params[0]!.id, type: tuple, span }, index: { k: "lit", value: 0, type: { k: "lit", value: 0 }, span }, type: text.params[0]!.type, span }
    const read = { ...text, params: [{ ...text.params[0]!, type: tuple }], result: text.params[0]!.type, body: [{ k: "return", value }] } as unknown as TsirFunction
    expect(translate([{ ...mod, functions: [read] }]).declarations.get(text.id as string)).toMatchObject({
      status: "refused",
      code: "TSL-E500",
      detail: expect.stringMatching(/an `unknown` element read at `\w+` has no narrowing of the carrier/),
    })
  })
})

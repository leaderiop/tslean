import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference, runConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-111: the reference run of a module constant (`model-run.ts`) computes the tag of `typeof x` read as a value, and reads a
 * member of a tuple as the emission does: a member always exists, so one of type `unknown` is the carrier, `null` and `undefined`
 * included, and only a member that is an option is narrowed. Every constant of the fixture is judged against real Lean and
 * Node, in both directions: an emitted one holds Node's value, and one the run refuses is one whose unchecked emission
 * (`reference.enabled = false`) Lean rejects. */

const DIR = "packages/translate/test/fixtures/typeof-value-in-constants"
const REL = `${DIR}/input.ts`

const ABSENT = /the index read at .* \(an absent value narrowed to its value type\)/
/** The constants the run refuses, with the reason, in source order. */
const REFUSED: Readonly<Record<string, RegExp>> = {
  BROKEN: /a division by zero/,
  NEEDLESS_NUM: /a division by zero/,
  LIE_UND: ABSENT,
  LIE_NUL: ABSENT,
  LIE_LET: ABSENT,
  LIE_SECOND: ABSENT,
}

const always = (test: TsirExpr): TsirExpr => ({ k: "lit", value: true, type: test.type, span: test.span })

/** The module, with the condition of each `?:` and `if` of the `lie…` functions replaced by `true` (see the fixture). */
async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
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

function term(v: unknown, type: TsirType): string {
  if (type.k === "option") return v === undefined || v === null ? "none" : `some (${term(v, type.some)})`
  if (typeof v === "string") return `TsLean.JsString.ofUtf16 ${JSON.stringify(v)}`
  if (typeof v === "number" && Number.isInteger(v)) return `TsLean.JsNum.int (${v})`
  if (typeof v === "boolean") return String(v)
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

describe("a constant whose initialiser reads `typeof x` as a value or a member of a tuple (T-P6-111)", () => {
  it("is refused only where its computation leaves the model", async () => {
    const mod = await fixture()
    const { declarations } = translate([mod])
    const refused = mod.constants.flatMap((c) => {
      const o = declarations.get(c.id as string)!
      return o.status === "refused" ? [[c.name, o.code, o.detail] as const] : []
    })
    expect(refused.map(([name, code]) => [name, code])).toEqual(Object.keys(REFUSED).map((name) => [name, "TSL-E502"]))
    for (const [name, , detail] of refused) expect(detail, name).toMatch(REFUSED[name]!)
  })

  it("the run computes Node's value", async () => {
    const mod = await fixture()
    const program = indexProgram([mod])
    const exports = await nodeValues()
    expect(mod.constants.length).toBeGreaterThan(40)
    for (const c of mod.constants.filter(({ name }) => !(name in REFUSED))) {
      const { verdict, value } = runConstant(c, program)
      expect(verdict.k, c.name).toBe("completes")
      const node = exports[c.name]
      expect(value, c.name).toEqual(typeof node === "number" ? { k: "int", v: BigInt(node) } : node)
    }
  })

  it("the run narrows a member of type `unknown` where it is read", async () => {
    const mod = await fixture(`${DIR}/narrowed.ts`)
    const program = indexProgram([mod])
    const runs = Object.fromEntries(mod.constants.map((c) => [c.name, runConstant(c, program)]))
    expect(runs["DIRECT_STR"]).toMatchObject({ verdict: { k: "completes" }, value: { k: "int", v: 3n } })
    expect(runs["DIRECT_UND"]).toMatchObject({ verdict: { k: "completes" }, value: { k: "int", v: -1n } })
    expect(runs["LIE_KIND"]).toMatchObject({ verdict: { k: "fails", why: expect.stringMatching(/an `unknown` value narrowed to a kind it does not hold/) } })
  })

  it("every emitted constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const exports = await nodeValues()
    expect([exports["NEEDLESS"], exports["TAG_NUL"], exports["TUPLE_NUL"], exports["DIRECT_UND"]]).toEqual([1, "object", true, true])
    const guards = mod.constants.filter(({ name }) => !(name in REFUSED)).map(({ name, type }) => `#guard decide (${name} = ${term(exports[name], type)})`)
    const outcome = await lean(probe(mod, moduleText(mod), guards), { name: "TypeofValueInConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("Lean rejects the unchecked emission of every constant the run refuses, and of no other", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const text = probe(mod, unchecked(mod), [])
    const outcome = await lean(text, { name: "TypeofValueInConstantsControl" })
    const lines = text.split("\n")
    const failing = new Set<string>()
    for (const [, line] of outcome.output.matchAll(/:(\d+):\d+: error/g)) {
      const def = lines.slice(0, Number(line)).reverse().find((l) => l.startsWith("def "))
      failing.add(/^def (\w+)/.exec(def ?? "")?.[1] ?? `line ${line}`)
    }
    expect([...failing].sort()).toEqual(Object.keys(REFUSED).sort())
  })
})

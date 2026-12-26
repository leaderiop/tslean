import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference, runConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-107: the reference run of a module constant (`model-run.ts`) reads an element of `unknown[]` as the emission does since
 * T-P6-100: `null`, `undefined` and an element that is not there are values of the carrier. Every constant of the fixture is
 * judged against real Lean and Node, in both directions: an emitted one holds Node's value, and one the run refuses is one
 * whose unchecked emission (`reference.enabled = false`) Lean rejects. */

const DIR = "packages/translate/test/fixtures/unknown-elements-in-constants"
const REL = `${DIR}/input.ts`

const VIOLATION = /an `unknown` value narrowed to a kind it does not hold/
/** The constants the run refuses, with the reason, in source order. */
const REFUSED: Readonly<Record<string, RegExp>> = {
  NUMBER_MISS: /the assumed cast at .* is violated: the value is absent/,
  LIE_STR_MISS: VIOLATION,
  LIE_STR_NUL: VIOLATION,
  LIE_NUM_NUL: VIOLATION,
  LIE_BOOL_UND: VIOLATION,
  LIE_LIST_STR: VIOLATION,
  LIE_NUL_MISS: VIOLATION,
  LIE_UND_NUL: VIOLATION,
  LIE_RECORD_ARR: VIOLATION,
  LIE_DIRECT_NUL: VIOLATION,
  LIE_DIRECT_MISS: VIOLATION,
  LIE_ARGUMENT_NUL: VIOLATION,
  LIE_ALIAS_NUL: VIOLATION,
  LIE_ENTRY: /a property read of an `unknown` value/,
  LIE_NUMBER_MISS: /is out of range, where its type has no `undefined`/,
  LIE_NUMBER_NAME_MISS: /reading `x` at .* \(an absent value narrowed to its value type\)/,
}

const always = (test: TsirExpr): TsirExpr => ({ k: "lit", value: true, type: test.type, span: test.span })

/** The module, with the condition of each `?:` and `if` of the `lie…` functions replaced by `true` (see the fixture). */
async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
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

describe("a constant whose initialiser reads elements of `unknown[]` (T-P6-107)", () => {
  it("is refused only where the value does not hold the kind it is read at", async () => {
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

  it("the run reads a record held by a name, though no conversion emits one as the carrier", async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === `${DIR}/objects.ts`) as TsirModule
    const [object, named] = ["OBJECT", "NAMED"].map((constant) => mod.constants.find(({ name }) => name === constant)!)
    const outcomes = translate([mod]).declarations
    expect(outcomes.get(mod.functions.find(({ name }) => name === "named")!.id as string)).toMatchObject({ status: "refused", detail: expect.stringMatching(/has no conversion/) })
    expect(runConstant(named!, indexProgram([mod]))).toMatchObject({ verdict: { k: "completes" }, value: { k: "int", v: 3n } })
    // A literal at the place is a plain object of `unknown` values (T-P6-218), which the run does not extract from the carrier yet (T-P6-284).
    expect(outcomes.get(object!.id as string)).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringMatching(VIOLATION) })
  })

  it("every emitted constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const exports = await nodeValues()
    expect([exports["NUL"], exports["UND"], exports["MISS"], exports["PATTERN"]]).toEqual(["null", "undefined", "undefined", "both"])
    const guards = mod.constants.filter(({ name }) => !(name in REFUSED)).map(({ name, type }) => `#guard decide (${name} = ${term(exports[name], type)})`)
    const outcome = await lean(probe(mod, moduleText(mod), guards), { name: "UnknownElementsInConstants" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("Lean rejects the unchecked emission of every constant the run refuses, and of no other", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const text = probe(mod, unchecked(mod), [])
    const outcome = await lean(text, { name: "UnknownElementsInConstantsControl" })
    const lines = text.split("\n")
    const failing = new Set<string>()
    for (const [, line] of outcome.output.matchAll(/:(\d+):\d+: error/g)) {
      const def = lines.slice(0, Number(line)).reverse().find((l) => l.startsWith("def "))
      failing.add(/^def (\w+)/.exec(def ?? "")?.[1] ?? `line ${line}`)
    }
    expect([...failing].sort()).toEqual(Object.keys(REFUSED).sort())
  })
})

import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-232: a module constant whose initialiser takes a record to a type that says another tag than the record has is refused where
 * it does (`TSL-E502`), and no other one is. What is checked, and where, is one answer of the emission (`expr.ts#landingClaims`): it
 * emits the check, and the reference run judges the value by it. The real compiler holds both sides: the constants the run lets
 * through elaborate with Node's values, and with the run switched off Lean rejects exactly the ones named `lied…`. */

const DIR = "packages/translate/test/fixtures/constant-false-tag-cast"
const REL = `${DIR}/input.ts`
const DROPPED = `${DIR}/dropped.ts`

/** The refusal of each kind of form, by the end of the constant's name. */
const REASONS: readonly (readonly [end: RegExp, reason: RegExp])[] = [
  [/Cast$/, /the assumed cast at \d+:\d+ \(`a:cast\.\d+`\) is violated: the value is not of the type asserted/],
  [/(Filter|Find)Claim$/, /an element kept by the type predicate of `Array\.(filter|find)` at \d+:\d+ \(narrowed to a type it does not have\)/],
  [/(Spread|Merged|Joined)Claim$/, /the spread at \d+:\d+ \(a record without the tag its type says\)/],
  [/ConstantResultClaim$/, /calling `held[QA]` at \d+:\d+ \(a result of a type it does not have\)/],
  [/ResultClaim$/, /calling `f` at \d+:\d+ \(a result of a type it does not have\)/],
  [/(Conditional|Returned)Claim$/, /the value at \d+:\d+ \(a value narrowed to a type it does not have\)/],
  [/Claim$/, /reading `[^`]+` at \d+:\d+ \(a value narrowed to a type it does not have\)/],
]

const fixture = async (path = REL): Promise<TsirModule> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === path) as TsirModule
}

const nodeValues = async (path = REL): Promise<Readonly<Record<string, unknown>>> => (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, unknown>

const declarationsOf = (mod: TsirModule): ReadonlyMap<string, DeclarationOutcome> => translate([mod]).declarations

const term = (v: unknown): string => (typeof v === "string" ? `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})` : `(TsLean.JsNum.int (${v as number}))`)

/** The lines of the module as emitted, with a guard per constant of `guarded`: it is Node's value. */
const linesOf = (mod: TsirModule, node: Readonly<Record<string, unknown>>, guarded: readonly string[]): readonly string[] =>
  [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guarded.map((n) => `#guard ${n} == ${term(node[n])}`)].join("\n").split("\n")

describe("a constant that takes a record to a type that says a tag (T-P6-232)", () => {
  afterEach(() => {
    reference.enabled = true
  })

  it("is refused where the record has another tag and the emission checks it, and is Node's value in Lean everywhere else", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = await nodeValues()
    const names = Object.keys(node)
    const lied = names.filter((n) => n.startsWith("lied"))
    expect([lied.length, names.filter((n) => n.startsWith("true")).length, names.filter((n) => n.startsWith("kept")).length, names.length]).toEqual([47, 65, 18, 130])
    const declarations = declarationsOf(mod)
    for (const n of lied) {
      const reason = REASONS.find(([end]) => end.test(n))![1]
      expect(declarations.get(`v:${REL}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringMatching(reason) })
    }
    for (const [id, d] of declarations) if (!lied.includes(id.split("#")[1]!)) expect(d, id).toMatchObject({ status: "emitted" })
    // Node takes the tag the record has, whatever is claimed.
    expect(["liedVariantCast", "liedBooleanCast", "liedPassedClaim", "keptClaimNamed", "keptClaimTagGiven", "keptCastNoUnionReads"].map((n) => node[n])).toEqual(["Q", "no", "Q.", "Q.", "A.", "Q."])
    const outcome = await lean(linesOf(mod, node, names.filter((n) => !lied.includes(n))).join("\n") + "\n", { name: "ConstantFalseTagCast" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: without the reference run Lean rejects exactly the refused constants", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = await nodeValues()
    reference.enabled = false
    expect([...declarationsOf(mod).values()].filter((d) => d.status !== "emitted")).toEqual([])
    const lines = linesOf(mod, node, [])
    const outcome = await lean(lines.join("\n") + "\n", { name: "ConstantFalseTagCastControl" })
    // The `def` each error is in.
    const rejected = new Set([...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => {
      const def = lines.slice(0, Number(m[1])).findLast((l) => l.startsWith("def "))
      return def?.split(" ")[1]
    }))
    expect([...rejected].sort()).toEqual(Object.keys(node).filter((n) => n.startsWith("lied")).sort())
  })

  it("judges no result that nothing claims: a function that gives a value at `() => void` is refused for that, not for its result", { timeout: 900000 }, async () => {
    const mod = await fixture(DROPPED)
    const node = await nodeValues(DROPPED)
    const names = Object.keys(node)
    const none = names.filter((n) => n.startsWith("void"))
    expect([names.length, none.length]).toEqual([10, 2])
    const declarations = declarationsOf(mod)
    for (const n of names.filter((name) => !none.includes(name))) {
      const user = n.replace(/^[a-z]+/, "of")
      const code = n.startsWith("unread") ? "TSL-E500" : "TSL-E512"
      expect(declarations.get(`v:${DROPPED}#${user}`), user).toMatchObject({ status: "refused", code })
      expect(declarations.get(`v:${DROPPED}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E507", detail: expect.stringMatching(new RegExp(`\\b${user}\\b.*${code}`)) })
    }
    for (const n of none) expect(declarations.get(`v:${DROPPED}#${n}`), n).toMatchObject({ status: "emitted" })
    const outcome = await lean(linesOf(mod, node, none).join("\n") + "\n", { name: "ConstantDroppedResult" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})

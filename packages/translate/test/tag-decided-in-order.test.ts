import { describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { answersInNode, guardedAnswers } from "./support/answers-as-node.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { ENDS, endGuard } from "./support/value-printer.ts"

/** T-P6-346: an object literal at a tagged union whose tag a conditional spread decides is one merge where a source beside that conditional
 * may fail. Each source is evaluated once and in the order of JavaScript, and each way through the conditionals makes the variant its
 * tag names. */

const DIR = "packages/translate/test/fixtures/tag-decided-in-order"
const FILE = `${DIR}/input.ts`
const CASES = [0, 1, 2, 3, 4, 5, 6, 7]
/** `claimed` says that the tag is "a", and at 1 and 5 it is "b". */
const isFalse = (fn: string, k: number): boolean => fn === "claimed" && k % 4 === 1
const recorded = recordings(import.meta.url)

describe("a tag that a conditional spread decides beside sources that may fail (T-P6-346)", () => {
  it("gives Node's value and Node's first error in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "extracted")).toEqual([])
    const answers = await answersInNode(FILE, CASES)
    const functions = [...new Set(answers.map((a) => a.fn))]
    expect(functions).toHaveLength(37)
    // Each function tells the two sides of its conditional apart.
    expect(functions.filter((fn) => new Set(answers.filter((a) => a.fn === fn).map((a) => a.text)).size < 3)).toEqual([])
    // The rows in which one of two errors is thrown first.
    const errors = (fn: string): readonly string[] => [...new Set(answers.filter((a) => a.fn === fn && a.threw).map((a) => a.text))]
    expect([errors("testFirst"), errors("testLast"), errors("twoErrors")]).toEqual([["no test tag", "no n"], ["no n"], ["no n", "no side"]])
    const text = guardedAnswers(program.modules, FILE, answers.filter((a) => !isFalse(a.fn, a.k)))
    const claimed = translate(program.modules).declarations.get(`v:${FILE}#claimed`) as { readonly lean: string }
    const failed = CASES.filter((k) => isFalse("claimed", k)).map((k) => endGuard(`(${claimed.lean} ${scalarTerm(k)})`, ENDS.modelFails("unsupported")))
    expect(failed).toHaveLength(2)
    const outcome = await lean(`${text}${failed.join("\n")}\n`, { name: "TagDecidedInOrder" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: the tag of the other side, and the error that is thrown second.
    const wrong = answers.filter((a) => (a.fn === "property" && a.k === 4) || (a.fn === "testFirst" && a.k === 0)).map((a) => ({ ...a, text: a.threw ? "no n" : "a4" }))
    const control = await lean(guardedAnswers(program.modules, FILE, wrong), { name: "TagDecidedInOrderControl" })
    expect(control.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("is one merge at the union, which writes a source before the conditional once", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === FILE)!
    const merges: TsirExpr[] = []
    const unions = new Set<string>(mod.types.filter((t) => t.k === "union").map((t) => t.id))
    const expr = (node: TsirExpr): void => { if (node.k === "spreadMerge" && node.type.k === "ref" && unions.has(node.type.decl)) merges.push(node) }
    for (const fn of mod.functions) walkStmts(fn.body, { expr })
    expect(merges.length).toBeGreaterThan(20)
    const property = translate(program.modules).declarations.get(`v:${FILE}#property`)!
    const lines = moduleText(mod).join("\n")
    const body = lines.slice(lines.indexOf("def property"), lines.indexOf("\ndef ", lines.indexOf("def property") + 1))
    expect(property.status).toBe("emitted")
    expect(body.match(/\bpositive\b/g)).toHaveLength(1)
  })

  it("in a module constant is judged by the reference run as by Lean", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === FILE)!
    const refused = (): readonly string[] => [...translate([mod]).declarations].flatMap(([id, d]) => (d.status === "refused" ? [`${id.split("#")[1]} ${d.code}`] : []))
    expect(refused()).toEqual(["falseConstant TSL-E502"])
    reference.enabled = false
    try {
      expect(refused()).toEqual([])
      const lines = [HEADER([mod]), ...moduleText(mod)].join("\n").split("\n")
      const outcome = await lean(lines.join("\n") + "\n", { name: "TagDecidedInOrderUnjudged" })
      const rejected = [...outcome.output.matchAll(/^[^\n]*?:(\d+):\d+: error/gm)].map((m) => lines.slice(0, Number(m[1])).findLast((l) => l.startsWith("def "))?.split(" ")[1])
      expect([...new Set(rejected)]).toEqual(["falseConstant"])
    } finally {
      reference.enabled = true
    }
  })

  it("is refused with more than 64 ways, where a key has two types in the variants, and where a value it spreads may have another key", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    expect(program.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ["TSL-E214", expect.stringContaining("write the conditional outside")],
      ["TSL-E214", expect.stringContaining("write the conditional outside")],
      ["TSL-E103", expect.stringContaining("The union is not discriminated")],
      ["TSL-E305", expect.stringContaining("the result field `m` is neither declared by")],
      ["TSL-E305", expect.stringContaining("widening of l:v to V reads `m`")],
      ["TSL-E305", expect.stringContaining("widening of l:v to V reads `m`")],
    ])
    const claimed = translate(program.modules).declarations.get(`v:${DIR}/refused.ts#claimedLater`)!
    expect(claimed).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("that record declares no `m`") })
  })
})

import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it, vi } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { BUILD_DEPTH, BYTE_COST, DEPTH_BUDGET, ELEMENT_COST, reference, runConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { PATH, call, constOf, fnOf, forOf, lit, ret } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { moduleOf } from "./support/translate-one.ts"

const recorded = recordings(import.meta.url)

/** T-P6-230: the run of a module constant goes through a text by its code points, as the emission does. Each constant of `input.ts` is
 * Node's value in Lean; each of `refused.ts` is a located refusal, and Lean rejects it when it is emitted unchecked. */

const DIR = "packages/translate/test/fixtures/constant-loops-over-a-text"
const file = (name: string): string => `${DIR}/${name}.ts`

async function extracted(name: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === file(name))!
}
const text = (mod: TsirModule, guards: readonly string[] = []): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a constant whose run loops over a text", () => {
  it("is Node's value in Lean", { timeout: 600000 }, async () => {
    const mod = await extracted("input")
    expect([...translate([mod]).declarations.values()].filter((o) => o.status !== "emitted")).toEqual([])
    const exports = (await import(pathToFileURL(join(REPO, file("input"))).href)) as Record<string, unknown>
    // Facts of Node: a pair is one element of two units, a half without its other one an element of its own.
    expect(["shapeOfPairs", "shapeOfHalves", "shapeOfLow", "shapeOfTwoHighs", "shapeOfSwapped", "shapeAtTheBounds", "shapeJoined"].map((n) => exports[n])).toEqual(["12122", "1", "11", "12", "11", "221111", "121"])
    const outcome = await lean(text(mod, mod.constants.filter((c) => c.name in exports).map((c) => `#guard ${c.name} == ${scalarTerm(exports[c.name])}`)), { name: "ConstantLoopsOverAText", runTimeoutMs: 500000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("is refused where the kernel does not finish, and where a labelled jump leaves the loop", async () => {
    const { declarations } = translate([await extracted("refused")])
    const model = "TSL-E502: has an initialiser that leaves the verified model when the module loads: "
    expect(Object.fromEntries([...declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))).toEqual({
      tooDeep: `${model}its evaluation nests more than ${DEPTH_BUDGET} steps deep, the most the translator leaves to Lean's kernel`,
      manyParts: `${model}its evaluation nests more than ${DEPTH_BUDGET} steps deep, the most the translator leaves to Lean's kernel`,
      labelled: `${model}a \`for…of\` left by a labelled \`break\`/\`continue\` of a nested loop is a \`TsLean.Loop.run\`, which Lean's evaluator does not reduce`,
      fraction: `${model}\`<a non-integral number> + <a non-integral number>\` leaves the verified model: a non-integral number, with which the model does not compute (at 23:9)`,
    })
  })

  it.each([["tooDeep", "turns"], ["manyParts", "firstOfMany"]])("control: Lean rejects `%s` when it is emitted unchecked", { timeout: 600000 }, async (constant, called) => {
    const mod = await extracted("refused")
    reference.enabled = false
    try {
      const only = { ...mod, constants: mod.constants.filter((c) => c.name === constant), functions: mod.functions.filter((f) => f.name === called) }
      expectRejected(await lean(text(only), { name: "ConstantLoopsOverATextUnchecked", limit: true, runTimeoutMs: 500000 }), "(kernel) deep recursion detected")
    } finally {
      reference.enabled = true
    }
  })
})

describe("what the run counts for it", () => {
  const STR: TsirType = { k: "str" }
  const run = (iterable: TsirExpr, constants: readonly TsirConst[] = []) => {
    const target = constOf("C", call("f"))
    return runConstant(target, indexProgram([moduleOf(PATH, { constants: [...constants, target], functions: [fnOf("f", [forOf("c", iterable, []), ret(lit(0))], {}, { k: "num" })] })])).verdict
  }
  const counted = (iterable: TsirExpr): { readonly work: number; readonly text: number; readonly depth: number } => {
    const verdict = run(iterable)
    if (verdict.k !== "completes") throw new Error(verdict.why)
    return verdict
  }

  it("its bytes, a step of a list for each unit, and the depth of a list for each unit", () => {
    const [none, ascii, astral] = [counted(lit("")), counted(lit("abcd")), counted(lit("😀😁"))]
    expect([none.text, ascii.text, astral.text]).toEqual([0, 4 * BYTE_COST, 8 * BYTE_COST])
    // Four elements against two: the units are the same.
    const turn = (ascii.work - none.work - 4 * BYTE_COST - 4 * ELEMENT_COST) / 4
    expect(turn).toBeGreaterThan(0)
    expect(astral.work - none.work).toBe(8 * BYTE_COST + 4 * ELEMENT_COST + 2 * turn)
    const long = (n: number): number => counted(lit("x".repeat(n))).depth
    expect(long(1000) - long(500)).toBe(500 * BUILD_DEPTH)
    expect(counted(lit("😀".repeat(500))).depth).toBe(long(1000))
  })

  it("a text that is too long is counted before its elements are made", () => {
    // A text that doubles in each turn of a loop has more units than the memory has room for elements.
    const spread = vi.spyOn(String.prototype, Symbol.iterator)
    try {
      const verdict = run(lit("x".repeat(10001)))
      expect(verdict.k === "fails" ? verdict.why : verdict).toContain("goes through more text")
      expect(spread).not.toHaveBeenCalled()
    } finally {
      spread.mockRestore()
    }
  })

  it("what is put off on the text nests below its units", () => {
    const joined = { k: "strConcat", parts: [lit("x".repeat(500)), lit("")], type: STR, span: lit("").span } as unknown as TsirExpr
    expect(counted(joined).depth).toBeGreaterThan(counted(lit("x".repeat(500))).depth)
  })
})

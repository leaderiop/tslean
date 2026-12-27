import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { DEPTH_BUDGET, FRAME_DEPTH } from "../src/model-run.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { add, arrayOf, arrayT, call, cond, constOf, field, fnOf, lambda, libCall, lit, local, NUM, num, PATH, ret } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { translatedOnOneMegabyte } from "./support/translate-worker.ts"
import { moduleOf } from "./support/translate-one.ts"
import { numberTerm } from "./support/value-printer.ts"

/** T-P6-435: the value of a constant that goes through many calls. Only the budget of the kernel's depth (`DEPTH_BUDGET`) says how many, never the
 * stack of the translator: the last constant below the budget is emitted and Lean proves it, and the first one past it is refused at its name. */

/** `C`, whose value goes through `calls` functions, each of which has the call of the next one in `use`; `D`, which has nothing to do with it. */
const chain = (calls: number, use: (next: TsirExpr) => TsirExpr): TsirModule =>
  moduleOf(PATH, {
    types: [],
    functions: Array.from({ length: calls }, (_, i) => fnOf(`f${i}`, [ret(i === calls - 1 ? add(local("n"), lit(1)) : use(call(`f${i + 1}`, local("n"))))], { n: NUM })),
    constants: [constOf("C", call("f0", lit(1))), constOf("D", add(lit(1), lit(1)))],
  })
/** The programs, with the longest chain that is emitted and the value of `C` there. */
const SHAPES: readonly { readonly what: string; readonly use: (next: TsirExpr) => TsirExpr; readonly longest: number; readonly value: (calls: number) => number }[] = [
  { what: "answers the call", use: (next) => next, longest: DEPTH_BUDGET / FRAME_DEPTH, value: () => 2 },
  { what: "adds to the call", use: (next) => add(next, lit(1)), longest: DEPTH_BUDGET / FRAME_DEPTH, value: (calls) => calls + 1 },
  { what: "calls in a branch", use: (next) => cond(num("gt", local("n"), lit(0)), next, lit(0)), longest: 373, value: () => 2 },
  { what: "calls in the callback of a `map`", use: (next) => field({ ...libCall("Array.map", arrayOf(lit(1)), lambda(["x"], next)), type: arrayT() } as TsirExpr, "length"), longest: 255, value: () => 1 },
]

const statusOf = async (m: TsirModule): Promise<Readonly<Record<string, string>>> => {
  const declarations = await translatedOnOneMegabyte([m])
  const refused = declarations.flatMap((d) => (d.status === "refused" ? [[d.id, `${d.code} ${d.detail}`]] : []))
  return Object.fromEntries([["emitted", String(declarations.length - refused.length)], ...refused])
}

describe("a constant whose value goes through many calls", () => {
  it.each(SHAPES)("each function $what: the budget alone decides", async ({ use, longest }) => {
    expect(await statusOf(chain(longest, use))).toEqual({ emitted: String(longest + 2) })
    const refusal = { emitted: expect.any(String), [`v:${PATH}#C`]: expect.stringMatching(/^TSL-E502 .*nests more than 5600 steps deep/) }
    expect(await statusOf(chain(longest + 1, use))).toEqual({ ...refusal, emitted: String(longest + 2) })
    expect(await statusOf(chain(4000, use))).toEqual({ ...refusal, emitted: "4001" })
  }, 60_000)

  it("Lean proves the longest of each", async () => {
    for (const { what, use, longest, value } of SHAPES) {
      const m = chain(longest, use)
      const outcome = await lean([HEADER([m]), ...moduleText(m), `open ${namespacePrefix(PATH, DEFAULT_LEAN_ROOT)}`, `#guard C == ${numberTerm(value(longest))}`].join("\n"), { name: "ConstantDepth" })
      expect({ what, status: outcome.status, errors: outcome.output.split("\n").filter((line) => line.includes("error")) }).toEqual({ what, status: 0, errors: [] })
    }
  }, 900_000)
})

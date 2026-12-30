import { expect, it } from "vitest"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-492: a function that reads the field of an intersection gives what Node gives, whichever order the members have.
 * `packages/front/test/intersection-in-every-order.test.ts` holds the outcomes of the orders. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/intersection-in-every-order"
const RUNS = [
  ["", ["records", "two", "texts", "there", "held", "absentOrNull", "optionalRecord", "list", "called", "four"]],
  ["/exact", ["compared", "defaulted", "orders", "text", "number", "argument"]],
] as const

it.each(RUNS)("every function%s agrees with Node in the real Lean compiler, and a wrong answer is rejected (T-P6-492)", { timeout: 600000 }, async (of, functions) => {
  const { program } = await recorded(`${DIR}${of}/tsconfig.json`)
  const { ran, agrees, wrong } = await runsAsNode(program.modules, `${DIR}${of}`, ["input"], { input: functions })
  expect(ran).toHaveLength(functions.length)
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expect(wrong.output.match(/error/g)).toHaveLength(1)
})

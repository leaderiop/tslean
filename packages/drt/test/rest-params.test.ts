import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall } from "../src/tsrunner.ts"

/* T-CHK-21 (C09.20): the DRT call convention. The runner calls the real export as `target(...args)`: ONE argument per
 * declared parameter, a sampled list is ONE argument. A source function `sum(...xs: number[])` would therefore receive
 * `xs = [[1, 2, 3]]` for a sampled list `[1, 2, 3]` (not `[1, 2, 3]`), while the same-program call `sum(1, 2, 3)` spreads
 * its arguments and TSIR records no rest flag (packages/front/test/rest-params.test.ts). The front end refuses every
 * array-rest declaration, so none reaches the oracle; this pins the convention that makes that refusal necessary, and that
 * a non-rest function over the same list agrees with the spread call on the same sample. */

const dir = mkdtempSync(path.join(tmpdir(), "tsl-rest-params-"))
const source = path.join(dir, "rest.ts")
writeFileSync(
  source,
  `export function sum(...xs: number[]): number {
  let total = 0
  for (const x of xs) total = total + x
  return total
}
export function sumList(xs: number[]): number {
  let total = 0
  for (const x of xs) total = total + x
  return total
}
export function restLength(...xs: number[]): number { return xs.length }
export function viaSpread(xs: number[]): number { return sum(...xs) }
`,
)

const call = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args })
const runner = openTsRunner(source, { timeoutMs: 5000, isolation: "per-module" })
afterAll(() => runner.close())

describe("the DRT runner passes one argument per parameter (T-CHK-21)", () => {
  it("a sampled list reaches a rest parameter as ONE element, so a rest function cannot agree with its Lean list parameter", async () => {
    const [length, rest] = await runner.run([call("restLength", [1, 2, 3]), call("sum", [1, 2, 3])])
    expect(length).toMatchObject({ k: "returned", value: 1 })
    // `0 + [1, 2, 3]` is the string "01,2,3": the spread-call result 6 is not what the runner observes.
    expect(rest).toMatchObject({ k: "returned", value: "01,2,3" })
  })

  it("the same list through a non-rest parameter agrees with the spread call of the same elements", async () => {
    const [list, spread, viaSpread] = await runner.run([call("sumList", [1, 2, 3]), call("sum", 1, 2, 3), call("viaSpread", [1, 2, 3])])
    expect(list).toMatchObject({ k: "returned", value: 6 })
    expect(spread).toMatchObject({ k: "returned", value: 6 })
    expect(viaSpread).toMatchObject({ k: "returned", value: 6 })
  })
})

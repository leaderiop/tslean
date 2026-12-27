import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { nodeCall } from "../src/run.ts"
import type { DrtCase, DrtFunction } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall } from "../src/tsrunner.ts"

/* T-CHK-21 (C09.20), T-CHK-25: the DRT call convention. Without a rest flag the runner calls the real export as `target(...args)`: ONE
 * argument per declared parameter, a sampled list is ONE argument, so a source function `sum(...xs: number[])` would receive `xs = [[1, 2, 3]]`
 * for a sampled list `[1, 2, 3]` while the same-program call `sum(1, 2, 3)` spreads. T-CHK-25 adds the `rest` flag to the call (`TsCall.rest`,
 * set from the last parameter of a `tsir/0.6` function): the runner then calls `target(...fixed, ...list)`, the way the source's own callers do. */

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
const restCall = (exportName: string, ...args: unknown[]): TsCall => ({ exportName, kind: "function", async: false, args, rest: true })
const runner = openTsRunner(source, { timeoutMs: 5000, isolation: "per-module" })
afterAll(() => runner.close())

describe("the DRT runner passes one argument per parameter, and spreads a rest list (T-CHK-21, T-CHK-25)", () => {
  it("without the rest flag a sampled list reaches a rest parameter as ONE element (the convention the flag replaces)", async () => {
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

  it("with the rest flag the list is SPREAD, so the rest function sees the elements and agrees with its Lean list parameter", async () => {
    const [sum, length, empty, viaSpread] = await runner.run([restCall("sum", [1, 2, 3]), restCall("restLength", [1, 2, 3]), restCall("restLength", []), restCall("viaSpread", [[1, 2, 3]])])
    expect(sum).toMatchObject({ k: "returned", value: 6 })
    expect(length).toMatchObject({ k: "returned", value: 3 })
    expect(empty).toMatchObject({ k: "returned", value: 0 })
    // `viaSpread(xs)` takes ONE list parameter (not a rest): its list is the single trailing argument; the rest flag is per call, from the callee's last parameter.
    expect(viaSpread).toMatchObject({ k: "returned", value: 6 })
  })

  it("fixed parameters before the rest list stay one argument each", async () => {
    const lead = path.join(dir, "lead.ts")
    writeFileSync(lead, "export function lead(a: number, ...xs: number[]): number { return a * 100 + xs.length }\n")
    const r = openTsRunner(lead, { timeoutMs: 5000, isolation: "per-module" })
    try {
      const [spread, plain] = await r.run([restCall("lead", 7, [1, 2, 3]), call("lead", 7, [1, 2, 3])])
      expect(spread).toMatchObject({ k: "returned", value: 703 })
      expect(plain).toMatchObject({ k: "returned", value: 701 })
    } finally {
      await r.close()
    }
  })
})

describe("the Node call of a case carries the rest flag of its function (T-CHK-25)", () => {
  const codec = { decode: (a: unknown) => a, form: (ty: unknown) => ({ form: ty }) } as unknown as Parameters<typeof nodeCall>[2]
  const numList = { k: "array", elem: { k: "num" }, readonly: false } as const
  const fn = (rest: boolean): DrtFunction => ({ key: "k", name: "sum", kind: "function", async: false, exported: true, params: [numList], result: { k: "num" }, throws: null, refused: null, ...(rest ? { rest: true } : {}) }) as unknown as DrtFunction
  const c = { index: 0, args: [[1, 2, 3]], request: "", illTyped: false, illTypedReason: null, outside: null } as unknown as DrtCase

  it("a function whose last parameter is a rest list is called with the list spread", () => {
    expect(nodeCall(fn(true), c, codec)).toMatchObject({ exportName: "sum", rest: true, args: [[1, 2, 3]] })
  })

  it("any other function is called with one argument per parameter, no flag", () => {
    expect(nodeCall(fn(false), c, codec)).not.toHaveProperty("rest")
  })
})

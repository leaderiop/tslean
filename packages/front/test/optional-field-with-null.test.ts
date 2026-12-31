import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-766: `k?: T | null` is the option with both nils, and `x == null` the strict comparison with each nil that the type of `x` has. What the Lean
 * gives is in `packages/translate/test/optional-field-with-null.test.ts`; its program is recorded, so the front end is asked here. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

const SOURCE = `export interface P { readonly n?: number | null; readonly s?: "a" | "b" | null; readonly r?: P | null; readonly u?: number | null | undefined; readonly plain?: number }
export const field = (p: P): boolean => p.n == null
export const mirrored = (p: P): boolean => null == p.n
export const negated = (p: P): boolean => p.n != undefined
export const deep = (p: { readonly in: P }): boolean => p.in.n == null
export const local = (n: number | null | undefined): boolean => n == null
export const onlyNull = (n: number | null): boolean => n == undefined
export const onlyUndefined = (n: number | undefined): boolean => n != null
export const element = (ns: readonly (number | null)[]): boolean => ns[0] == null
export const call = (f: () => number | null | undefined): boolean => f() == null
export const onceIsEnough = (f: () => number | null): boolean => f() == null
export const never = (n: number): boolean => n == null
export const value = (n: number | null, m: number): boolean => n == m
export const under = (p: P): P => ({ u: 5, ...p })
export function made(k: boolean, x: string | null): string | null { const { v = "d" } = k ? { v: x } : {}; return v }
export const local2 = (k: boolean): P => { const p: P = k ? { u: undefined } : {}; return { u: 5, ...p } }
`
async function extracted(exact: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "optional-null-"))
  scratch.push(dir)
  writeFileSync(join(dir, "input.ts"), SOURCE)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ files: ["input.ts"], compilerOptions: { strict: true, module: "nodenext", target: "es2022", types: [], noEmit: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: exact } }))
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  const [module] = program.modules
  return { module: module!, codes: (name: string) => outcomes.find((o) => o.decl.endsWith(`#${name}`))!.codes }
}

/** A nil test as text: `n === null || n === undefined`. */
function said(expr: TsirExpr): string {
  if (expr.k === "logic") return `${said(expr.l)} ${expr.op} ${said(expr.r)}`
  if (expr.k === "eq") return `${said(expr.l)} ${expr.negate ? "isnt" : "is"} ${said(expr.r)}`
  if (expr.k === "field") return `${said(expr.obj)}.${expr.name}`
  if (expr.k === "var") return expr.ref.replace("l:", "")
  if (expr.k === "libConst") return "undefined"
  return expr.k === "lit" ? String(expr.value) : `<${expr.k}>`
}

describe("an optional field that also admits null, in the TSIR (T-P6-766)", () => {
  it.each([true, false])("is the option of its value with both nils (exactOptionalPropertyTypes %s)", async (exact) => {
    const { module, codes } = await extracted(exact)
    expect(codes("P")).toEqual([])
    const record = module.types.find((t) => t.name === "P")
    if (record?.k !== "record") throw new Error("no record P")
    const fields = new Map(record.fields.map((f) => [f.name, f]))
    expect(fields.get("n")).toMatchObject({ optional: true, type: { k: "option", some: { k: "num" }, none: "both" } })
    expect(fields.get("s")).toMatchObject({ optional: true, type: { k: "option", some: { k: "ref" }, none: "both" } })
    expect(fields.get("r")).toMatchObject({ optional: true, type: { k: "option", some: { k: "ref", decl: record.id }, none: "both" } })
    expect(fields.get("u")).toMatchObject({ optional: true, admitsUndefined: true, type: { k: "option", some: { k: "num" }, none: "both" } })
    expect(fields.get("plain")).toMatchObject({ optional: true, type: { k: "num" } })
    expect("admitsUndefined" in fields.get("n")!).toBe(!exact)
  })

  it.each([true, false])("has both nils in the type that the checker makes for `k ? { v: x } : {}`, which has no `undefined` (exactOptionalPropertyTypes %s)", async (exact) => {
    const { module } = await extracted(exact)
    const fields = module.types.flatMap((t) => (t.k === "record" ? t.fields : [])).filter((f) => f.name === "v" && f.optional && f.type.k === "option")
    expect(fields.map((f) => f.type)).toEqual([{ k: "option", some: { k: "str" }, none: "both" }])
  })

  it("`== null` asks for each nil of the type, once where there is one", async () => {
    const { module, codes } = await extracted(true)
    const text = (name: string): string => {
      expect(codes(name), name).toEqual([])
      const last = module.functions.find((f) => f.name === name)!.body.at(-1)!
      if (last.k !== "return" || last.value === null) throw new Error(name)
      return said(last.value)
    }
    expect(Object.fromEntries(["field", "mirrored", "negated", "deep", "local", "onlyNull", "onlyUndefined", "onceIsEnough"].map((name) => [name, text(name)]))).toEqual({
      field: "p.n is null or p.n is undefined",
      mirrored: "p.n is null or p.n is undefined",
      negated: "p.n isnt null and p.n isnt undefined",
      deep: "p.in.n is null or p.in.n is undefined",
      local: "n is null or n is undefined",
      onlyNull: "n is null",
      onlyUndefined: "n isnt undefined",
      onceIsEnough: "<call> is null",
    })
  })

  it("stays refused where the value would be read twice, where its type has no nil, and against a value", async () => {
    const { codes } = await extracted(true)
    for (const name of ["element", "call", "never", "value"]) expect([name, codes(name)]).toEqual([name, ["TSL-E200"]])
  })

  it.each([true, false])("a spread whose key can hold `undefined` or be missing is refused over an earlier value (exactOptionalPropertyTypes %s)", async (exact) => {
    const { codes } = await extracted(exact)
    expect([codes("under"), codes("local2")]).toEqual(exact ? [["TSL-E216"], ["TSL-E216"]] : [["TSL-E246"], ["TSL-E246"]])
  })
})

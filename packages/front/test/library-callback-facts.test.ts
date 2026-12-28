import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { walkStmts, type TsirExpr, type TsirProgram, type TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** C03.4 (T-BLT-02): the callback parameters a library call passes are the catalogue row's
 * `callbacks` fact, per OWNER. The T-P3-15 rules were keyed by the member name alone, so a `Map#forEach`
 * callback was related as if it were `Array#forEach` (element, index, array). The fixture below is
 * written to a temp project and extracted, so the calls are the lowering's, not hand-built. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const SOURCE = [
  "export interface Rec { readonly n: number }",
  "export const arrayMap = (xs: ReadonlyArray<Rec>): ReadonlyArray<number> => xs.map((x: Rec, i: number) => x.n + i)",
  "export const arrayEach = (xs: ReadonlyArray<Rec>): void => xs.forEach((x: Rec, i: number) => x.n + i)",
  "export const arrayFold = (xs: ReadonlyArray<Rec>, seed: Rec): Rec => xs.reduce((acc: Rec, x: Rec) => (x.n > acc.n ? x : acc), seed)",
  "export const arrayFlatMap = (xs: ReadonlyArray<Rec>): ReadonlyArray<Rec> => xs.flatMap((x: Rec): ReadonlyArray<Rec> => [x])",
  "export const mapEach = (m: ReadonlyMap<string, Rec>): void => m.forEach((v: Rec, k: string) => v.n + k.length)",
  "export const setEach = (s: ReadonlySet<Rec>): void => s.forEach((v: Rec, w: Rec) => v.n + w.n)",
].join("\n")

async function lowered(): Promise<TsirProgram> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-callbacks-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), SOURCE)
  return (await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir, reportOwnershipOnly: true })).program
}

/** The library calls of one function, in walk order. */
function libraryCalls(program: TsirProgram, name: string): Extract<TsirExpr, { k: "libCall" | "extCall" }>[] {
  const fn = program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (fn === undefined) throw new Error(`fixture function ${name} not extracted`)
  const calls: Extract<TsirExpr, { k: "libCall" | "extCall" }>[] = []
  walkStmts(fn.body, { expr: (expr) => { if (expr.k === "libCall" || expr.k === "extCall") calls.push(expr) } })
  return calls
}

const callingTypes = (call: Extract<TsirExpr, { k: "libCall" | "extCall" }>): readonly (TsirType | undefined)[] | undefined => BUILTIN_FLOW_FACTS.parameterTypes(call)
const callbackOf = (types: readonly (TsirType | undefined)[] | undefined, index = 0) => {
  const t = types?.[index]
  return t?.k === "fn" ? t : undefined
}
const REC = (program: TsirProgram): TsirType => {
  const decl = program.modules.flatMap((m) => m.types).find((t) => t.k === "record" && t.name === "Rec")
  if (decl === undefined) throw new Error("Rec not extracted")
  return { k: "ref", decl: decl.id }
}
const NUM: TsirType = { k: "num" }

describe("library callback parameters come from the catalogue row, per owner (C03.4)", () => {
  it("Array#map keeps (element, number, array)", async () => {
    const program = await lowered()
    const [call] = libraryCalls(program, "arrayMap")
    const callback = callbackOf(callingTypes(call!))
    expect(callback?.params.map((p) => p.k)).toEqual(["ref", "num", "array"])
    expect(callback?.params[0]).toEqual(REC(program))
    // `map`'s callback result is an element of the result.
    expect(callback?.result).toEqual(call!.type.k === "array" ? call!.type.elem : undefined)
  })

  it("Array#forEach keeps (element, number, array); Array#reduce keeps (accumulator, element, number, array) and the seed", async () => {
    const program = await lowered()
    const [each] = libraryCalls(program, "arrayEach")
    expect(callbackOf(callingTypes(each!))?.params).toEqual([REC(program), NUM, each!.k === "libCall" || each!.k === "extCall" ? (each!.receiver as TsirExpr & { type: TsirType }).type : undefined])
    const [fold] = libraryCalls(program, "arrayFold")
    const types = callingTypes(fold!)
    expect(callbackOf(types)?.params.map((p) => p.k)).toEqual(["ref", "ref", "num", "array"])
    expect(types?.[1]).toEqual(fold!.type)
  })

  it("Array#flatMap's callback result is the flattened array, not an element of the result (M13)", async () => {
    const program = await lowered()
    const [call] = libraryCalls(program, "arrayFlatMap")
    const callback = callbackOf(callingTypes(call!))
    expect(callback?.params.map((p) => p.k)).toEqual(["ref", "num", "array"])
    // The calling type's result is the callback's own `Rec[]`; an element of the call result is `Rec`.
    expect(callback?.result.k).toBe("array")
    expect(callback?.result).not.toEqual(REC(program))
  })

  it("Map#forEach passes (value, key, map): the value is the map's value type and the key its key type, not (element, number, array)", async () => {
    const program = await lowered()
    const [call] = libraryCalls(program, "mapEach")
    const receiver = (call!.receiver as TsirExpr & { type: TsirType }).type
    expect(receiver.k).toBe("map")
    const callback = callbackOf(callingTypes(call!))
    expect(callback?.params).toEqual([REC(program), { k: "str" }, receiver])
  })

  it("Set#forEach passes (value, value, set)", async () => {
    const program = await lowered()
    const [call] = libraryCalls(program, "setEach")
    const receiver = (call!.receiver as TsirExpr & { type: TsirType }).type
    expect(receiver.k).toBe("set")
    expect(callbackOf(callingTypes(call!))?.params).toEqual([REC(program), REC(program), receiver])
  })

  it("a TypedArray forEach callback is not an Array one: it stays opaque whatever the receiver is typed as", () => {
    // The front refuses a `Uint8Array` value today (TSL-E104), so the call is built by hand: the same
    // receiver type that gives an Array `forEach` its parameters gives a typed array's none.
    const num: TsirType = { k: "num" }
    const fn: TsirType = { k: "fn", params: [num, num], result: num, throws: null }
    const meta = { span: { file: "input.ts", start: 0, end: 0, line: 1, column: 1 } }
    const receiver = { k: "var", ref: "l:xs", type: { k: "array", elem: num, readonly: false }, ...meta } as unknown as TsirExpr
    const callback = { k: "var", ref: "l:cb", type: fn, ...meta } as unknown as TsirExpr
    const call = (owner: string) => ({ k: "extCall", ext: `x:es/${owner}#prototype.forEach`, receiver, args: [callback], type: { k: "void" }, ...meta }) as unknown as Extract<TsirExpr, { k: "extCall" }>
    expect(callbackOf(callingTypes(call("Array")))?.params).toHaveLength(3)
    expect(callbackOf(callingTypes(call("Uint8Array")))).toBeUndefined()
    expect(callbackOf(callingTypes(call("Float64Array")))).toBeUndefined()
  })
})

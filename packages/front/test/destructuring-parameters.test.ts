import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"

import { extractProgram, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-45: a parameter whose name is an array or object binding pattern (of a declaration, a method or a lambda) lowers
 * to one parameter `l:pat'` of the signature's parameter type and, at the head of the body, the bindings T-P6-19 emits
 * for `const <pattern> = pat'`: each name, in source order, reads the parameter by index or by key, a nested pattern
 * through a temp of its own. A pattern with a default composes with T-P6-31 (`pat' ?? d` first). The pattern forms a
 * destructuring declaration refuses stay `TSL-E230`, at the element. Agreement with Node, in the real Lean compiler, is
 * `packages/translate/test/destructuring-parameters.test.ts`. */

const BASE = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }

const SOURCE = `export interface P { readonly x: number; readonly y: number; readonly q: { readonly r: number }; readonly "k-k": number }
export function declTuple([a, b]: readonly [number, number]): number { return a + b }
export function declTupleH(pat: readonly [number, number]): number { const a = pat[0]; const b = pat[1]; return a + b }
export function declObj({ x, y: z, q: { r }, "k-k": k }: P): number { return x + z + r + k }
export function declHoles([a, , c]: number[]): number { return (a ?? 0) + (c ?? 0) }
export function lamTuple(t: readonly [string, number]): number { const f = ([k, v]: readonly [string, number]) => k.length + v; return f(t) }
export function lamObj(a0: number, b0: number): number { const f = ({ a, b }: { a: number; b: number }) => a + b; return f({ a: a0, b: b0 }) }
export function mapPairs(ps: readonly (readonly [string, number])[]): number[] { return ps.map(([k, v]) => k.length + v) }
export function lamPositions(n: number): number { const f = ([a]: readonly [number], { b }: { readonly b: number }, c: number = 2) => a + b + c; return f([n], { b: n }) }
export function defLam(n: number): number { const f = ([a, b]: readonly [number, number] = [1, 2]) => a + b; return f() + f([n, n]) }
export function defDecl([a, b]: readonly [number, number] = [1, 2], c: number = a): number { return a + b + c }
export function writeInto([a, b]: readonly [number, number]): number { a = a + b; return a }
export function lamWriteInto(n: number): number { const f = ([a, b]: readonly [number, number]) => { a = a + b; return a }; return f([n, n]) }
export function lamWriteThrough(n: number): number { const f = ([o]: readonly [{ n: number }]) => { o.n = 1; return o.n }; return f([{ n }]) }
export function declWriteThrough([o]: readonly [{ n: number }]): number { o.n = 1; return o.n }
export function lamPush(n: number): number { const f = ([xs]: readonly [number[]]) => { xs.push(n); return xs.length }; return f([[]]) }
export function generic<T>([a, b]: readonly [T, number]): number { return b + (a === undefined ? 1 : 0) }
export function useGeneric(n: number): number { return generic(["s", n]) }
export class C { readonly k: number; constructor(k: number) { this.k = k } m([a, b]: readonly [number, number]): number { return a + b + this.k } }
export class PatCtor { readonly s: number; constructor([a, b]: readonly [number, number]) { this.s = a + b } }
export class PatCtorH { readonly s: number; constructor(pat: readonly [number, number]) { const a = pat[0]; const b = pat[1]; this.s = a + b } }
export function restParam(...[a, b]: [number, number]): number { return a + b }
export function lamRestParam(n: number): number { const f = (...[a]: [number]) => a; return f(n) }
export function restElem([a, ...r]: number[]): number { return (a ?? 0) + r.length }
export function objRest({ x, ...r }: P): number { return x + r.y }
export function elemDefault([a = 1]: [number?]): number { return a }
export function lamElemDefault(n: number): number { const f = ({ x = 1 }: { x?: number }) => x; return f({ x: n }) }
export function computedKey({ ["x"]: v }: P): number { return v }
export function numericKey({ 0: v }: { readonly 0: number }): number { return v }
export function strPat([c]: string): string | undefined { return c }
export function setPat([e]: Set<number>): number | undefined { return e }
export function arrObj({ length }: number[]): number { return length }
export function lamStrPat(s: string): string | undefined { const f = ([c]: string) => c; return f(s) }
declare const u: symbol
export function symbolPat([x]: [number, symbol]): number { return x }
export function formBeforeDefault([a = 1]: [number] = [u as unknown as number]): number { return a }
export function formBeforeDefaultCtl([a]: [number] = [u as unknown as number]): number { return a }
export function defaultUnknown([a]: unknown[] = []): unknown { return a }
`

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

async function extract(noUncheckedIndexedAccess: boolean): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-destructuring-params-"))
  directories.push(directory)
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions: { ...BASE, noUncheckedIndexedAccess }, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), SOURCE)
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let on: ExtractResult
let off: ExtractResult
// Extracted in the first test (`memoInTests`, read from a `beforeEach`), not in a `beforeAll` (T-P2-121).
const extracted = memoInTests(async () => ({ on: await extract(true), off: await extract(false) }))
beforeEach(async () => {
  ;({ on, off } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:index.ts#${name}`)
const fn = (result: ExtractResult, name: string): TsirFunction => {
  const found = result.program.modules[0]!.functions.find((f) => f.name === name)
  expect(found, name).toBeDefined()
  return found as TsirFunction
}
const diagnosticsAt = (result: ExtractResult, line: number): readonly Diagnostic[] =>
  result.program.diagnostics.filter((d) => d.span.file === "index.ts" && d.span.line === line)
const stripSpans = (value: unknown): string => JSON.stringify(value, (key, v) => (key === "span" ? undefined : v))
const lineOf = (name: string): number => SOURCE.split("\n").findIndex((l) => l.includes(` ${name}(`)) + 1
const columnOf = (name: string, text: string): number => SOURCE.split("\n")[lineOf(name) - 1]!.indexOf(text) + 1
const lets = (body: readonly TsirStmt[]): readonly (readonly [string, boolean])[] =>
  body.flatMap((s) => (s.k === "let" ? [[String(s.id), s.mutable] as const] : []))
/** The one lambda the function's first statement binds (`const f = (…) => …`). */
const lambdaOf = (f: TsirFunction): Extract<TsirExpr, { k: "lambda" }> => {
  const first = f.body[0]
  if (first?.k !== "let" || first.init?.k !== "lambda") throw new Error(`${f.name} does not bind a lambda first`)
  return first.init
}

describe("destructuring parameters (T-P6-45)", () => {
  it("a declaration's tuple pattern is one parameter `l:pat'` of the parameter's type, and the head reads it as the hand-written body does", () => {
    expect(outcome(on, "declTuple")).toMatchObject({ status: "extracted", codes: [] })
    const f = fn(on, "declTuple")
    expect(f.params).toEqual([{ id: "l:pat'", name: "pat'", type: fn(on, "declTupleH").params[0]!.type }])
    // `const a = pat[0]; const b = pat[1]` by hand: the same reads, the parameter standing for the temp.
    expect(stripSpans(f.body).replaceAll("pat'", "pat")).toBe(stripSpans(fn(on, "declTupleH").body))
  })

  it("an object pattern reads each key (a string-literal key by its text), a nested pattern through a temp of its own", () => {
    expect(outcome(on, "declObj")).toMatchObject({ status: "extracted", codes: [] })
    const body = fn(on, "declObj").body
    expect(lets(body)).toEqual([["l:x", false], ["l:z", false], ["l:pat'#2", false], ["l:r", false], ["l:k", false]])
    expect(body[0]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'" }, name: "x" } })
    expect(body[1]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'" }, name: "y" } })
    expect(body[2]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'" }, name: "q" } })
    expect(body[3]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'#2" }, name: "r" } })
    expect(body[4]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'" }, name: "k-k" } })
  })

  it("an array pattern over an array reads by index, a hole advancing it", () => {
    expect(outcome(on, "declHoles")).toMatchObject({ status: "extracted", codes: [] })
    const [a, c] = fn(on, "declHoles").body
    expect(a).toMatchObject({ k: "let", id: "l:a", init: { k: "index", arr: { k: "var", ref: "l:pat'" }, index: { k: "lit", value: 0 } } })
    expect(c).toMatchObject({ k: "let", id: "l:c", init: { k: "index", arr: { k: "var", ref: "l:pat'" }, index: { k: "lit", value: 2 } } })
  })

  it("a lambda's pattern parameter, annotated or contextually typed, is one parameter and a block head that returns the body", () => {
    for (const name of ["lamTuple", "lamObj", "mapPairs"]) expect(outcome(on, name), name).toMatchObject({ status: "extracted", codes: [] })
    const lambda = lambdaOf(fn(on, "lamTuple"))
    expect(lambda.params).toMatchObject([{ id: "l:pat'", name: "pat'", type: { k: "tuple", elems: [{ k: "str" }, { k: "num" }] } }])
    const body = lambda.body as readonly TsirStmt[]
    expect(body.map((s) => s.k)).toEqual(["let", "let", "return"])
    expect(body[0]).toMatchObject({ id: "l:k", mutable: false, init: { k: "index", arr: { k: "var", ref: "l:pat'" }, index: { k: "lit", value: 0 } } })
    expect(lambdaOf(fn(on, "lamObj")).params.map((p) => p.id)).toEqual(["l:pat'"])
    // `ps.map(([k, v]) => …)`: the callback's parameter type is the element type the checker infers.
    const mapped = JSON.stringify(fn(on, "mapPairs").body)
    expect(mapped).toContain('"params":[{"id":"l:pat\'","name":"pat\'","type":{"k":"tuple","elems":[{"k":"str"},{"k":"num"}]')
  })

  it("a pattern with a default composes with T-P6-31: `T | undefined` at the call, `pat' ?? d` first, the names read that binding", () => {
    for (const name of ["defLam", "defDecl"]) expect(outcome(on, name), name).toMatchObject({ status: "extracted", codes: [] })
    const f = fn(on, "defDecl")
    expect(f.params.map((p) => [p.id, p.type.k])).toEqual([["l:pat'", "option"], ["l:c'", "option"]])
    expect(lets(f.body)).toEqual([["l:pat'#2", false], ["l:a", false], ["l:b", false], ["l:c", false]])
    expect(f.body[0]).toMatchObject({ init: { k: "logic", op: "nullish", l: { k: "var", ref: "l:pat'" }, r: { k: "array" } } })
    expect(f.body[1]).toMatchObject({ init: { k: "index", arr: { k: "var", ref: "l:pat'#2" } } })
    // A later default reads an earlier pattern's name: its binding comes after the names.
    expect(f.body[3]).toMatchObject({ init: { k: "logic", op: "nullish", l: { k: "var", ref: "l:c'" }, r: { k: "var", ref: "l:a" } } })
    const lambda = lambdaOf(fn(on, "defLam"))
    expect(lambda.params.map((p) => [p.id, p.type.k])).toEqual([["l:pat'", "option"]])
    expect(lets(lambda.body as readonly TsirStmt[])).toEqual([["l:pat'#2", false], ["l:a", false], ["l:b", false]])
  })

  it("each parameter after a lambda's pattern reads the signature at its own position", () => {
    expect(outcome(on, "lamPositions")).toMatchObject({ status: "extracted", codes: [] })
    const lambda = lambdaOf(fn(on, "lamPositions"))
    expect(lambda.params.map((p) => [p.id, p.type.k])).toEqual([["l:pat'", "tuple"], ["l:pat'#2", "ref"], ["l:c'", "option"]])
  })

  it("a declaration's name the body assigns is mutable; the parameter and temps are not", () => {
    expect(outcome(on, "writeInto")).toMatchObject({ status: "extracted", codes: [] })
    expect(lets(fn(on, "writeInto").body)).toEqual([["l:a", true], ["l:b", false]])
  })

  it("a lambda's destructured name is its parameter: a write into it is TSL-E230; a write through it is refused as T-P6-19's names are", () => {
    expect(outcome(on, "lamWriteInto")).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    expect(diagnosticsAt(on, lineOf("lamWriteInto"))[0]?.message).toContain("the lambda assigns its own parameter \"a\"")
    expect(outcome(on, "lamWriteThrough")).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    expect(outcome(on, "declWriteThrough")).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    expect(outcome(on, "lamPush")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it("a generic declaration's pattern parameter takes the instance's parameter type", () => {
    expect(outcome(on, "useGeneric")).toMatchObject({ status: "extracted", codes: [] })
    const instance = on.program.modules[0]!.functions.find((f) => f.name.startsWith("generic__"))
    expect(instance?.params).toMatchObject([{ id: "l:pat'", type: { k: "tuple", elems: [{ k: "str" }, { k: "num" }] } }])
  })

  it("a method's pattern parameter follows its receiver `self`", () => {
    expect(outcome(on, "C.m")).toMatchObject({ status: "extracted", codes: [] })
    const m = on.program.modules[0]!.functions.find((f) => f.name === "C.m")!
    expect(m.params.map((p) => p.id)).toEqual(["l:self", "l:pat'"])
    expect(lets(m.body)).toEqual([["l:a", false], ["l:b", false]])
  })

  // Each refused form: the code, the column of the located node, and a phrase of its detail.
  const REFUSED: readonly (readonly [name: string, at: string, detail: string])[] = [
    ["restParam", "[a, b]", "the rest parameter `...[a, b]`"],
    ["lamRestParam", "[a]", "the rest parameter `...[a]`"],
    ["restElem", "...r", "a rest element in a destructuring parameter copies the remaining elements"],
    ["objRest", "...r", "R-Exact"],
    ["elemDefault", "a = 1", "a default value in a destructuring parameter"],
    ["lamElemDefault", "x = 1", "a default value in a destructuring parameter"],
    ["computedKey", "[\"x\"]", "a computed or numeric key in a destructuring parameter"],
    ["numericKey", "0: v", "a computed or numeric key in a destructuring parameter"],
    ["strPat", "[c]", "not an array or a tuple runs its iterator"],
    ["setPat", "[e]", "not an array or a tuple runs its iterator"],
    ["lamStrPat", "[c]", "not an array or a tuple runs its iterator"],
    ["arrObj", "{ length }", "not a record"],
    // The pattern's form is checked before its default is lowered (the same default under an admitted pattern is
    // refused for itself, `formBeforeDefaultCtl`).
    ["formBeforeDefault", "a = 1", "a default value in a destructuring parameter"],
  ]
  it.each(REFUSED)("%s stays refused TSL-E230 at `%s`: %s", (name, at, detail) => {
    for (const result of [on, off]) {
      expect(outcome(result, name)).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
      const diagnostic = diagnosticsAt(result, lineOf(name)).find((d) => d.code === "TSL-E230")
      expect(diagnostic).toMatchObject({ code: "TSL-E230", span: { line: lineOf(name), column: columnOf(name, at) } })
      expect(diagnostic?.message).toContain(detail)
    }
  })

  it("a constructor's pattern parameter has the type of its declaration, and the head of the body reads it as the hand-written one does (T-P6-325)", () => {
    for (const result of [on, off]) {
      expect(outcome(result, "PatCtor.constructor")).toMatchObject({ status: "extracted", codes: [] })
      const made = fn(result, "PatCtor.constructor")
      const byHand = fn(result, "PatCtorH.constructor")
      expect(made.params).toEqual([{ id: "l:pat'", name: "pat'", type: byHand.params[0]!.type }])
      expect(stripSpans(made.body).replaceAll("pat'", "pat").replaceAll("PatCtor", "PatCtorH")).toBe(stripSpans(byHand.body))
    }
  })

  it("a parameter type the mapper refuses is refused with the mapper's refusal; a default with the default's own refusal", () => {
    expect(outcome(on, "symbolPat")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    // Reported once, at the parameter's type.
    expect(diagnosticsAt(on, lineOf("symbolPat")).map((d) => d.code)).toEqual(["TSL-E102"])
    expect(outcome(on, "formBeforeDefaultCtl")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
    // A list of `unknown` under a default: its `unknown` use is T-P0-45's refusal.
    expect(outcome(on, "defaultUnknown")).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
  })

  it("with `noUncheckedIndexedAccess` off, an array element is read as `T | undefined`, as `const [a, , c] = pat` reads it (T-P6-90)", () => {
    expect(JSON.stringify(fn(off, "declHoles").body)).toBe(JSON.stringify(fn(on, "declHoles").body))
    for (const name of ["declHoles", "declTuple", "declObj", "lamTuple", "mapPairs", "defDecl"]) expect(outcome(off, name), name).toMatchObject({ status: "extracted", codes: [] })
  })
})

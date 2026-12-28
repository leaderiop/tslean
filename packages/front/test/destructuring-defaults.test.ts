import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"

import { extractProgram, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-86: a default value in a destructuring declaration (`const [a = e] = xs`, `const { k = e } = o`) binds the read
 * when it is not `undefined` and `e` otherwise (ECMA-262 §14.3.3.3). Whether the read may be `undefined` is the model's
 * answer, not the checker's: the same TSIR with `noUncheckedIndexedAccess` on and off. Agreement with Node, in the real
 * Lean compiler, is `packages/translate/test/destructuring-defaults.test.ts`. */

const BASE = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }

const SOURCE = `export interface O { readonly k?: number; readonly n: number; readonly z: number | null; readonly b: number | null | undefined; readonly u: undefined; readonly "s-s"?: number }
export interface Q { readonly q?: { readonly r: number } }
export type U = { readonly t: "a"; readonly v?: number; readonly d: number } | { readonly t: "b"; readonly v?: number; readonly d: string }
export function arrD(xs: number[]): number { const [a = 1, , c = a + 2] = xs; return a + c }
export function arrH(xs: number[]): number { const pat = xs; const a = pat[0] ?? 1; const c = pat[2] ?? a + 2; return a + c }
export function objD(o: O): number { const { k = 1, "s-s": s = k } = o; return k + s }
export function objH(o: O): number { const pat = o; const k = pat.k ?? 1; const s = pat["s-s"] ?? k; return k + s }
export function matchD(s: string): string { const [, d = "01"] = s.match(/^a(b)?$/)!; return d }
export function bothD(o: O): number | null { const { b = 5 } = o; return b }
export function bothUndefD(o: O, y: number | undefined): number | null | undefined { const { b = y } = o; return b }
export function nullArrD(xs: (number | null)[]): number | null { const [a = 5] = xs; return a }
export function deadD(t: [number], o: O): number { const [a = 5] = t; const { n = 6, z = 7 } = o; return a + n + (z ?? 0) }
export function undefD(o: O, us: undefined[]): number { const { u = 5 } = o; const [v = 6] = us; return u + v }
export function letTuple(t: [number, number[]]): number { let [a = 1, [b = 2] = [3]] = t; a = a + b; b = 0; return a + b }
export function nestD(o: Q): number { const { q: { r } = { r: 4 } } = o; return r }
export function unionD(u: U): number { const { v = 3 } = u; return v }
export function emptyD(o: { readonly l?: readonly number[] }): number { const { l: [f = 3] = [] } = o; return f }
export function annotD(x: number | null): number | null { const { v = 3 }: { readonly v?: number } = { v: 4 }; return x ?? v }
export function forD(xs: number[]): number { let s = 0; for (let [i = 0, n = 3] = xs; i < n; i++) { s += i } return s }
export function tdzD(xs: number[]): number { const b = 9; { const [a = b, b = 2] = xs; return a + b } }
export function selfD(xs: number[]): number { const a = 9; { const [a = a] = xs; return a } }
export function unknownD(xs: unknown[]): boolean { const [a = 1] = xs; return a === 1 }
export function unknownTupleD(t: [unknown]): boolean { const [a = 1] = t; return a === 1 }
export function unknownFieldD(o: { readonly f?: unknown }): boolean { const { f = 1 } = o; return f === 1 }
export function onlyNullD(xs: null[]): number | null { const [a = 5] = xs; return a }
export function differD(u: U): number | string { const { d = 3 } = u; return d }
export function paddedD(x: number): number { const { v = 5, w = 6 } = { v: x }; return v + w }
export function updateD(xs: number[], n: number): number { let i = n; const [a = i++] = xs; return a + i }
export function deadRefusedD(t: [number], n: number): number { let i = n; const [a = i++] = t; return a + i }
export function literalD(x: number | null): number | null { const { v = 5 } = { v: x }; return v }
export function parenD(x: number | null): number | null { const { v = 5 } = ({ v: x }); return v }
export function condD(x: number | null, c: boolean): number | null { const { v = 5 } = c ? { v: x } : { v: 4 }; return v }
export function innerD(us: undefined[], x: number | null): number | null { const [{ v = 5 } = { v: x }] = us; return v }
export function itemD(x: number | null): number | null { const [{ v = 5 }] = [{ v: x }]; return v }
export function nestedLiteralD(x: number | null): number | null { const { a: { v = 5 } } = { a: { v: x } }; return v }
export function voidD(xs: void[]): number | void { const [a = 3] = xs; return a }
export function shortD(x: number): number { const [a = 5, b = 6] = [x]; return a * 10 + b }
export type Maybe = number | undefined
export function aliasD(xs: Maybe[]): number { const [a = 3] = xs; return a }
export function parenEmptyD(o: { readonly l?: readonly number[] }): number { const { l: [f = 3] = ([]) } = o; return f }
export function annotEmptyD(): number { const { l = [1] }: { readonly l?: readonly number[] } = { l: [] }; return l.length }
export function untypedEmptyD(): number { const { l = [1] } = { l: [] }; return l.length }
export function restD(xs: number[]): number { const [a = 1, ...r] = xs; return a + r.length }
export function keyD(o: O): number { const { k = 1, ["n"]: m = 2 } = o; return k + m }
export function plainD(xs: number[]): number { const [a = 1, b] = xs; return a + (b ?? 0) }
export function indexD(xs: number[], ys: number[]): number { const [a = ys[0]] = xs; return a ?? 0 }
export function paramD([a = 1]: number[]): number { return a }
`

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

async function extract(noUncheckedIndexedAccess: boolean): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-destructuring-defaults-"))
  directories.push(directory)
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions: { ...BASE, noUncheckedIndexedAccess }, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), SOURCE)
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let on: ExtractResult
let off: ExtractResult
const extracted = memoInTests(async () => ({ on: await extract(true), off: await extract(false) }))
beforeEach(async () => {
  ;({ on, off } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:index.ts#${name}`)
const fn = (result: ExtractResult, name: string): TsirFunction => {
  expect(outcome(result, name), name).toMatchObject({ status: "extracted", codes: [] })
  return result.program.modules[0]!.functions.find((f) => f.name === name)!
}
/** The lets of `name`, by id. */
const lets = (result: ExtractResult, name: string) => new Map(fn(result, name).body.flatMap((s) => (s.k === "let" ? [[s.id as string, s] as const] : [])))
/** A body without spans, the synthesized temp `l:pat'` spelled as the hand-written `const pat`. */
const normalized = (f: TsirFunction): string => JSON.stringify(f.body, (key, value) => (key === "span" ? undefined : value)).replaceAll("pat'", "pat")
const lineOf = (name: string): number => SOURCE.split("\n").findIndex((l) => l.includes(`function ${name}(`)) + 1
const diagnosticOf = (result: ExtractResult, name: string) => result.program.diagnostics.find((d) => d.span.line === lineOf(name))
const columnOf = (name: string, text: string): number => SOURCE.split("\n")[lineOf(name) - 1]!.indexOf(text) + 1

const NUM = { k: "num" } as const
const undefOr = (some: unknown) => ({ k: "option", some, none: "undef" })

describe("default values in destructuring declarations (T-P6-86)", () => {
  it.each([["arrD", "arrH"], ["objD", "objH"]])("%s lowers exactly as the hand-written reads and `??` of %s", (destructured, handWritten) => {
    expect(normalized(fn(on, destructured))).toBe(normalized(fn(on, handWritten)))
  })

  it("the read of an array element is possibly `undefined` with the flag off as with it on, and the default is kept", () => {
    for (const result of [on, off]) {
      expect(lets(result, "arrD").get("l:a")).toMatchObject({ type: NUM, mutable: false, init: { k: "logic", op: "nullish", l: { k: "index", index: { value: 0 }, type: undefOr(NUM) }, r: { k: "lit", value: 1 } } })
      expect(lets(result, "matchD").get("l:d")).toMatchObject({ type: { k: "str" }, init: { k: "logic", op: "nullish", l: { k: "index", index: { value: 1 }, type: undefOr({ k: "str" }) }, r: { value: "01" } } })
    }
    for (const name of ["arrD", "objD", "matchD", "bothD", "nullArrD", "deadD", "undefD", "letTuple", "nestD", "unionD", "emptyD", "forD"]) {
      expect(normalized(fn(off, name)), name).toBe(normalized(fn(on, name)))
    }
  })

  it("a read that admits `null` too is held once and tested against `undefined` alone", () => {
    for (const [name, base] of [["bothD", { k: "field", name: "b" }], ["nullArrD", { k: "index" }]] as const) {
      const both = { k: "option", some: NUM, none: "both" }
      const orNull = { k: "option", some: NUM, none: "null" }
      const bound = lets(on, name)
      expect([...bound.keys()]).toEqual(["l:pat'", "l:pat'#2", name === "bothD" ? "l:b" : "l:a"])
      expect(bound.get("l:pat'#2")).toMatchObject({ mutable: false, type: both, init: { ...base, type: both } })
      expect([...bound.values()][2]).toMatchObject({
        type: orNull,
        init: {
          k: "cond",
          test: { k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:pat'#2", type: both }, r: { k: "libConst", type: { k: "undef" } } },
          then: { k: "lit", value: 5 },
          else: { k: "var", ref: "l:pat'#2", type: orNull },
        },
      })
    }
    // A default that may itself be `undefined` keeps both nils.
    expect(lets(on, "bothUndefD").get("l:b")).toMatchObject({ type: { none: "both" }, init: { k: "cond", else: { type: { none: "both" } } } })
  })

  it("a read that is never `undefined` is bound as it is, `null` included; one that only ever is, is the default", () => {
    const dead = lets(on, "deadD")
    expect(dead.get("l:a")).toMatchObject({ init: { k: "index", type: NUM } })
    expect(dead.get("l:n")).toMatchObject({ init: { k: "field", name: "n", type: NUM } })
    expect(dead.get("l:z")).toMatchObject({ init: { k: "field", name: "z", type: { k: "option", some: NUM, none: "null" } } })
    const always = lets(on, "undefD")
    expect(always.get("l:u")).toMatchObject({ init: { k: "lit", value: 5 } })
    expect(always.get("l:v")).toMatchObject({ init: { k: "lit", value: 6 } })
    // A position the value's tuple type does not have (the checker admits it for a literal).
    expect(lets(on, "shortD").get("l:a")).toMatchObject({ init: { k: "index", type: NUM } })
    expect(lets(on, "shortD").get("l:b")).toMatchObject({ init: { k: "lit", value: 6 } })
    expect(lets(on, "aliasD").get("l:a")).toMatchObject({ init: { k: "logic", l: { type: undefOr(NUM) } } })
  })

  it("nested patterns, `let` patterns, `for` initialisers, unions and an annotated pattern", () => {
    const nested = [...lets(on, "nestD").values()]
    expect(nested.map((s) => s.id)).toEqual(["l:pat'", "l:pat'#2", "l:r"])
    expect(nested[1]).toMatchObject({ init: { k: "logic", op: "nullish", l: { k: "field", name: "q" }, r: { k: "object" } } })
    expect([...lets(on, "letTuple").values()].map((s) => [s.id, s.mutable])).toEqual([["l:pat'", false], ["l:a", true], ["l:pat'#2", false], ["l:b", true]])
    const loop = fn(on, "forD").body.find((s) => s.k === "loop") as { readonly init: readonly { readonly id?: string }[] }
    expect(loop.init.map((s) => s.id)).toEqual(["l:pat'", "l:i", "l:n"])
    expect(lets(on, "unionD").get("l:v")).toMatchObject({ init: { k: "logic", l: { k: "field", name: "v", type: undefOr(NUM) } } })
    for (const name of ["emptyD", "parenEmptyD", "annotD", "annotEmptyD"]) fn(on, name)
  })

  // Each refusal, with the flag on and off: the code, the located text, a phrase of the detail.
  const REFUSED: readonly (readonly [name: string, code: string, at: string, detail: string])[] = [
    // A default reads the names before it, never its own nor a later one, and never an outer binding of that name.
    ["tdzD", "TSL-E213", "b, b = 2", "a local outside the scope"],
    ["selfD", "TSL-E213", "a] = xs", "a local outside the scope"],
    ["unknownD", "TSL-E230", "a = 1", "cannot test for `undefined`"],
    ["unknownTupleD", "TSL-E230", "a = 1", "cannot test for `undefined`"],
    ["unknownFieldD", "TSL-E230", "f = 1", "cannot test for `undefined`"],
    ["onlyNullD", "TSL-E230", "a = 5", "cannot test for `undefined`"],
    ["differD", "TSL-E230", "d = 3", "cannot test for `undefined`"],
    ["paddedD", "TSL-E230", "w = 6", "does not declare"],
    ["updateD", "TSL-E215", "i++", "whose value is used"],
    // The default is dead (a tuple member), and still refused.
    ["deadRefusedD", "TSL-E215", "i++", "whose value is used"],
    // The value's own type is refused; the type the checker infers from the pattern does not stand for it.
    ["literalD", "TSL-E123", "{ v: x }", "also admits null"],
    ["parenD", "TSL-E123", "({ v: x })", "also admits null"],
    ["condD", "TSL-E123", "c ? { v: x }", "also admits null"],
    ["innerD", "TSL-E123", "{ v: x }", "also admits null"],
    ["itemD", "TSL-E123", "[{ v: x }]", "also admits null"],
    ["nestedLiteralD", "TSL-E123", "{ a: { v: x } }", "also admits null"],
    ["untypedEmptyD", "TSL-E116", "{ l: [] }", "never"],
    ["voidD", "TSL-E230", "a = 3", "cannot test for `undefined`"],
    ["restD", "TSL-E230", "...r", "copies the remaining elements"],
    ["keyD", "TSL-E230", "[\"n\"]", "a computed or numeric key"],
    ["paramD", "TSL-E230", "a = 1", "a default value in a destructuring parameter"],
  ]
  it.each(REFUSED)("%s is refused %s at `%s`: %s", (name, code, at, detail) => {
    for (const result of [on, off]) {
      expect(outcome(result, name)).toMatchObject({ status: "refused", codes: [code] })
      expect(diagnosticOf(result, name)).toMatchObject({ code, span: { line: lineOf(name), column: columnOf(name, at) } })
      expect(diagnosticOf(result, name)?.message).toContain(detail)
    }
  })

  it("with the flag off, a name without a default is judged at its uses (T-P6-90), and a default that reads an element stays `TSL-E246`", () => {
    for (const result of [on, off]) expect(outcome(result, "plainD")).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(on, "indexD")).toMatchObject({ status: "extracted" })
    expect(outcome(off, "indexD")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    expect(diagnosticOf(off, "indexD")?.span.column).toBe(columnOf("indexD", "ys[0]"))
  })
})

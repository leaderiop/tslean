import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { Diagnostic, TsirFunction } from "@ts-lean/tsir"

import { extractProgram, type ExtractResult } from "../src/index.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-19: a local `const`/`let` declaration whose name is an array or object binding pattern lowers to an immutable
 * synthesized temp holding the initializer (evaluated once) and one binding per name, read exactly as the hand-written
 * read would be: `$t[i]` by position (holes advance `i`), `$t.key` by property, recursively for a nested pattern. The
 * forms whose meaning is not these reads stay refused `TSL-E230`, located, with their detail. Agreement with Node, in
 * the real Lean compiler, is `packages/translate/test/destructuring-declarations.test.ts`. */

const BASE = { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }

const SOURCE = `export interface P { readonly x: number; readonly y: number; readonly q: { readonly r: number }; readonly o?: number; readonly "k-k": number }
export function tupleD(t: [number, string]): number { const [a, b] = t; return a + b.length }
export function tupleH(t: [number, string]): number { const pat = t; const a = pat[0]; const b = pat[1]; return a + b.length }
export function holesD(xs: number[]): number { const [a, , c] = xs; return (a ?? 0) + (c ?? 0) }
export function holesH(xs: number[]): number { const pat = xs; const a = pat[0]; const c = pat[2]; return (a ?? 0) + (c ?? 0) }
export function objD(p: P): number { const { x, y: z, o, "k-k": k } = p; return x + z + (o ?? k) }
export function objH(p: P): number { const pat = p; const x = pat.x; const z = pat.y; const o = pat.o; const k = pat["k-k"]; return x + z + (o ?? k) }
export function letD(t: [number, number]): number { let [a, b] = t; a = a + b; return a }
export function nestedD(p: P, m: [[number, number], number]): number { const { q: { r } } = p; const [[u, v], w] = m; return r + u + v + w }
const mk = (n: number): [number, number] => [n, n]
export function onceD(n: number): number { const [a, b] = mk(n); return a + b }
export function listD(t: [number, number]): number { const [a] = t, { length } = { length: 2 }; return a + length }
export function strD(s: string): string | undefined { const [a] = s; return a }
export function setD(s: Set<number>): number | undefined { const [a] = s; return a }
export function mapD(m: Map<string, number>): number { const [e] = m; return e === undefined ? 0 : 1 }
export function arrayObjD(xs: number[]): number { const { length } = xs; return length }
export function defaultD(t: [number, number]): number { const [a = 1] = t; return a }
export function objDefaultD(p: P): number { const { o = 1 } = p; return o }
export function restD(xs: number[]): number { const [a, ...r] = xs; return r.length + (a ?? 0) }
export function objRestD(p: P): number { const { x, ...r } = p; return x + r.y }
export function computedD(p: P, k: "x"): number { const { [k]: v } = p; return v }
export function numericD(p: { readonly 0: number }): number { const { 0: v } = p; return v }
export function nestedRestD(m: [[number, number], number]): number { const [[a, ...r], w] = m; return a + w + r.length }
export function firstFormD(t: [number, number]): number { const [a = 1, ...r] = t; return a + r.length }
export function initFirstD(t: [number, number]): number { const [a] = (t as unknown as { k: [number] }).k; return a }
export interface L { readonly "\\uFEFFk": number; readonly "\\uD800": number }
export function loneD(l: L): number { const { "\\uFEFFk": x, "\\uD800": y } = l; return x + y }
export function loneH(l: L): number { const pat = l; const x = pat["\\uFEFFk"]; const y = pat["\\uD800"]; return x + y }
declare const u: symbol
export function refusedType(): [number, symbol] { return [1, u] }
export function refusedTypeD(): number { const [x] = refusedType(); return x }
export function formFirstD(t: [number, number]): number { const [a = 1] = (t as unknown as { k: [number] }).k; return a }
export function letNestedD(m: [[number, number], { readonly k: number }]): number { let [[a, b], { k }] = m; a = a + k; b = b * 2; k = k - 1; return a * 100 + b + k }
export function forD(t: [number, number]): number { let s = 0; for (let [i, n] = t; i < n; i++) { s += i; n = n - 1 } return s }
`

const repositoryRoot = (): string => resolve(import.meta.dirname, "../../..")

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

async function extract(noUncheckedIndexedAccess: boolean): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-destructuring-"))
  directories.push(directory)
  writeFileSync(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...BASE, noUncheckedIndexedAccess }, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), SOURCE)
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let on: ExtractResult
let off: ExtractResult
// T-P2-121: extracted in the first test (`memoInTests`, read from a `beforeEach`), not in a `beforeAll`: a hook runs
// outside any test, so Stryker would count every mutant the two extractions reach as static.
const extracted = memoInTests(async () => {
  const onResult = await extract(true)
  const offResult = await extract(false)
  return { on: onResult, off: offResult }
})
beforeEach(async () => {
  ;({ on, off } = await extracted())
}, 120000)

const outcome = (result: ExtractResult, name: string) => result.outcomes.find((o) => o.decl === `v:index.ts#${name}`)
const fn = (result: ExtractResult, name: string): TsirFunction => {
  const found = result.program.modules[0]!.functions.find((f) => f.name === name)
  expect(found, name).toBeDefined()
  return found as TsirFunction
}
const diagnosticAt = (result: ExtractResult, line: number): Diagnostic | undefined =>
  result.program.diagnostics.find((d) => d.span.file === "index.ts" && d.span.line === line)
/** A body without spans, the synthesized temp `l:pat'` spelled as the hand-written `const pat`. */
const normalized = (f: TsirFunction): string => JSON.stringify(f.body, (key, value) => (key === "span" ? undefined : value)).replaceAll("pat'", "pat")
const lineOf = (name: string): number => SOURCE.split("\n").findIndex((l) => l.includes(`function ${name}(`)) + 1
const columnOf = (name: string, text: string): number => {
  const line = SOURCE.split("\n")[lineOf(name) - 1]!
  return line.indexOf(text) + 1
}

describe("destructuring declarations (T-P6-19)", () => {
  it.each([["tupleD", "tupleH"], ["holesD", "holesH"], ["objD", "objH"], ["loneD", "loneH"]])("%s lowers exactly as the hand-written reads of %s", (destructured, handWritten) => {
    expect(outcome(on, destructured)).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(on, handWritten)).toMatchObject({ status: "extracted", codes: [] })
    expect(normalized(fn(on, destructured))).toBe(normalized(fn(on, handWritten)))
  })

  it("the temp is a synthesized, immutable local holding the initializer, and each name is bound to its read", () => {
    const [temp, a, b] = fn(on, "tupleD").body
    expect(temp).toMatchObject({ k: "let", id: "l:pat'", name: "pat'", mutable: false, init: { k: "var", ref: "l:t" } })
    expect(a).toMatchObject({ k: "let", id: "l:a", name: "a", type: { k: "num" }, init: { k: "index", arr: { k: "var", ref: "l:pat'" }, index: { k: "lit", value: 0 } } })
    expect(b).toMatchObject({ k: "let", id: "l:b", name: "b", type: { k: "str" }, init: { k: "index", arr: { k: "var", ref: "l:pat'" }, index: { k: "lit", value: 1 } } })
  })

  it("the initializer is evaluated once", () => {
    expect(outcome(on, "onceD")).toMatchObject({ status: "extracted", codes: [] })
    const body = JSON.stringify(fn(on, "onceD").body)
    expect(body.match(/"k":"call"/g)).toHaveLength(1)
    expect(fn(on, "onceD").body[0]).toMatchObject({ k: "let", id: "l:pat'", init: { k: "call" } })
  })

  it("a `let` pattern binds mutable names; the temp stays immutable", () => {
    expect(outcome(on, "letD")).toMatchObject({ status: "extracted", codes: [] })
    const [temp, a, b] = fn(on, "letD").body
    expect(temp).toMatchObject({ k: "let", id: "l:pat'", mutable: false })
    expect(a).toMatchObject({ k: "let", id: "l:a", mutable: true })
    expect(b).toMatchObject({ k: "let", id: "l:b", mutable: true })
  })

  it("a nested `let` pattern binds its inner names mutable; every temp stays immutable", () => {
    expect(outcome(on, "letNestedD")).toMatchObject({ status: "extracted", codes: [] })
    const lets = fn(on, "letNestedD").body.filter((s) => s.k === "let").map((s) => (s.k === "let" ? [s.id, s.mutable] : []))
    expect(lets).toEqual([["l:pat'", false], ["l:pat'#2", false], ["l:a", true], ["l:b", true], ["l:pat'#3", false], ["l:k", true]])
  })

  it("a destructuring `for` initialiser lowers through the same declaration list: a temp and `let` names in the loop's init", () => {
    expect(outcome(on, "forD")).toMatchObject({ status: "extracted", codes: [] })
    const loop = fn(on, "forD").body.find((s) => s.k === "loop" && s.kind === "for") as { readonly init: readonly { readonly k: string; readonly id?: string; readonly mutable?: boolean }[] } | undefined
    expect(loop, "for").toBeDefined()
    expect(loop!.init.map((s) => [s.k, s.id, s.mutable])).toEqual([["let", "l:pat'", false], ["let", "l:i", true], ["let", "l:n", true]])
  })

  it("a nested pattern reads its value into a temp of its own, then destructures it", () => {
    expect(outcome(on, "nestedD")).toMatchObject({ status: "extracted", codes: [] })
    const lets = fn(on, "nestedD").body.filter((s) => s.k === "let").map((s) => (s.k === "let" ? s.id : ""))
    expect(lets).toEqual(["l:pat'", "l:pat'#2", "l:r", "l:pat'#3", "l:pat'#4", "l:u", "l:v", "l:w"])
    const body = fn(on, "nestedD").body
    expect(body[1]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'" }, name: "q" } })
    expect(body[2]).toMatchObject({ init: { k: "field", obj: { k: "var", ref: "l:pat'#2" }, name: "r" } })
    expect(body[4]).toMatchObject({ init: { k: "index", arr: { k: "var", ref: "l:pat'#3" }, index: { k: "lit", value: 0 } } })
    expect(body[7]).toMatchObject({ init: { k: "index", arr: { k: "var", ref: "l:pat'#3" }, index: { k: "lit", value: 1 } } })
  })

  it("several declarations in one list lower in order, each with its temp", () => {
    expect(outcome(on, "listD")).toMatchObject({ status: "extracted", codes: [] })
    const lets = fn(on, "listD").body.filter((s) => s.k === "let").map((s) => (s.k === "let" ? s.id : ""))
    expect(lets).toEqual(["l:pat'", "l:a", "l:pat'#2", "l:length"])
  })

  // Each refused form: the code, the line, the column of the located node, and a phrase of its detail.
  const REFUSED: readonly (readonly [name: string, at: string, detail: string])[] = [
    ["strD", "[a]", "not an array or a tuple runs its iterator"],
    ["setD", "[a]", "not an array or a tuple runs its iterator"],
    ["mapD", "[e]", "not an array or a tuple runs its iterator"],
    ["arrayObjD", "{ length }", "not a record"],
    ["defaultD", "a = 1", "a default value"],
    ["objDefaultD", "o = 1", "a default value"],
    ["restD", "...r", "copies the remaining elements"],
    ["objRestD", "...r", "R-Exact"],
    ["computedD", "[k]", "a computed or numeric key"],
    ["numericD", "0: v", "a computed or numeric key"],
    ["nestedRestD", "...r", "copies the remaining elements"],
    // The first refused form in source order: the default before the rest.
    ["firstFormD", "a = 1", "a default value"],
  ]
  it.each(REFUSED)("%s stays refused TSL-E230 at `%s`: %s", (name, at, detail) => {
    for (const result of [on, off]) {
      expect(outcome(result, name)).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
      const diagnostic = diagnosticAt(result, lineOf(name))
      expect(diagnostic).toMatchObject({ code: "TSL-E230", span: { line: lineOf(name), column: columnOf(name, at) } })
      expect(diagnostic?.message).toContain(detail)
    }
  })

  it("the pattern is checked before the initializer: a refused form wins over the initializer's own refusal", () => {
    // The initializer of `initFirstD` alone is refused (a cast through `unknown`); its pattern is admitted, so that is the refusal.
    expect(outcome(on, "initFirstD")?.status).toBe("refused")
    expect(outcome(on, "initFirstD")?.codes).not.toContain("TSL-E230")
    // The same initializer under a pattern with a default: the pattern's refusal, at the element.
    expect(outcome(on, "formFirstD")).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    expect(diagnosticAt(on, lineOf("formFirstD"))).toMatchObject({ code: "TSL-E230", span: { column: columnOf("formFirstD", "a = 1") } })
  })

  it("a value whose type the mapper refuses is refused with the mapper's refusal, not as a receiver that is not an array", () => {
    // A tuple holding `symbol` (TSL-E102); it held `unknown` (TSL-E101) until T-P0-46 made that tuple a passthrough shape.
    expect(outcome(on, "refusedTypeD")).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
  })

  it("with `noUncheckedIndexedAccess` off, an array element is refused TSL-E246 as the hand-written read is; a tuple member is not", () => {
    expect(outcome(off, "holesD")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    expect(outcome(off, "holesH")).toMatchObject({ status: "refused", codes: ["TSL-E246"] })
    expect(diagnosticAt(off, lineOf("holesD"))).toMatchObject({ code: "TSL-E246", span: { column: columnOf("holesD", "a,") } })
    for (const name of ["tupleD", "letD", "nestedD", "onceD", "objD"]) expect(outcome(off, name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(normalized(fn(off, "tupleD"))).toBe(normalized(fn(off, "tupleH")))
  })

  it("the fixture project: a data class member outside its fields is TSL-E401 as by hand, an enum value is not a record, an assignment initializer is hoisted", async () => {
    const dir = "packages/front/test/fixtures/destructuring-declarations"
    const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
    const status = (name: string) => outcomes.find((o) => o.decl === `v:${dir}/input.ts#${name}`)
    expect(status("readId")).toMatchObject({ status: "extracted", codes: [] })
    expect(status("readMessage")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
    expect(status("readMessageByHand")).toMatchObject({ status: "refused", codes: ["TSL-E401"] })
    const message = program.diagnostics.find((d) => d.code === "TSL-E401" && d.span.line === 14)
    expect(message?.message).toContain("the member message of a Data.TaggedError instance")
    expect(status("enumPattern")).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    expect(program.diagnostics.find((d) => d.span.line === 29)?.message).toContain("not a record")
    // `const [a] = (u = t)`: the assignment runs first (T-P0-61), the pattern destructures its value.
    expect(status("assignedInit")).toMatchObject({ status: "extracted", codes: [] })
    const body = program.modules.find((m) => m.path === `${dir}/input.ts`)!.functions.find((f) => f.name === "assignedInit")!.body
    expect(body.map((s) => s.k)).toEqual(["let", "let", "assign", "let", "let", "return"])
  }, 120000)
})

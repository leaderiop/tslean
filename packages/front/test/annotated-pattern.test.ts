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

/** T-P6-137: the temp of `const <pattern>: T = e` is declared `T`, as `const x: T = e` declares `x`, so R-Exact judges
 * the flow of `e` into `T` and the names are read at `T`. Each refused `…D` stands next to its undestructured `…H`.
 * Agreement of the admitted forms with Node, in the real Lean compiler, is
 * `packages/translate/test/annotated-pattern.test.ts`. */

const SOURCE = `export interface R { readonly length: number }
export interface P { readonly n: number }
export interface W { readonly n: number; readonly m?: number }
export function arrayAsRecordD(xs: string[]): boolean { const { a }: { a: R } = { a: xs }; return Array.isArray(a) }
export function arrayAsRecordH(xs: string[]): boolean { const o: { a: R } = { a: xs }; return Array.isArray(o.a) }
export function dateAsRecordD(d: Date): boolean { const { a }: { a: { getTime(): number } } = { a: d }; return Array.isArray(a) }
export function dateAsRecordH(d: Date): boolean { const o: { a: { getTime(): number } } = { a: d }; return Array.isArray(o.a) }
export function tupleD(xs: string[]): boolean { const [a]: [R] = [xs]; return Array.isArray(a) }
export function tupleH(xs: string[]): boolean { const o: [R] = [xs]; return Array.isArray(o[0]) }
export function nestedD(xs: string[]): boolean { const { o: { a } }: { o: { a: R } } = { o: { a: xs } }; return Array.isArray(a) }
export function nestedH(xs: string[]): boolean { const o: { o: { a: R } } = { o: { a: xs } }; return Array.isArray(o.o.a) }
export function letD(xs: string[]): boolean { let { a }: { a: R } = { a: xs }; a = { length: 1 }; return Array.isArray(a) }
export function letH(xs: string[]): boolean { let o: { a: R } = { a: xs }; o = { a: { length: 1 } }; return Array.isArray(o.a) }
export function widenD(p: P): number { const { n, m }: W = p; return m === undefined ? n : m }
export function widenH(p: P): number { const o: W = p; return o.m === undefined ? o.n : o.m }
export function textD(): number { const { length }: R = "abc"; return length }
export function textH(): number { const o: R = "abc"; return o.length }
export function anyD(p: P): number { const { n }: any = p; return p.n }
export function anyH(p: P): number { const o: any = p; return p.n }
export function unionD(p: P): number { const { n }: { n: symbol | number } = p; return p.n }
export function unionH(p: P): number { const o: { n: symbol | number } = p; return p.n }
export function literalD(n: number): number { const { n: a, m = 7 }: W = { n }; return a + m }
export function innerD(s: string): string { const { o: { a } }: { o: { a: string | number } } = { o: { a: s } }; return typeof a }
export function plainD(p: P): number { const { n } = p; return n }
export function sameD(p: P): number { const { n }: P = p; return n }
export function emptyD(): number { const { v = 5 } = {}; return v }
export function indexD(ps: P[]): number { const { n }: P = ps[0]; return n }
export function parenD(ps: P[]): number { const { n }: P = (ps[0]); return n }
export function nameD(ps: P[]): number { const p = ps[0]; const { n }: P = p; return n }
export function rowD(ps: P[][]): number { const [a]: P[] = ps[0]; return a?.n ?? 0 }
`

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

async function extract(): Promise<ExtractResult> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-annotated-pattern-"))
  directories.push(directory)
  const compilerOptions = { target: "esnext", strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: false, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), SOURCE)
  return extractProgram("tsconfig.json", { repoRoot: directory })
}

let result: ExtractResult
const extracted = memoInTests(extract)
beforeEach(async () => {
  result = await extracted()
}, 120000)

const outcome = (name: string) => result.outcomes.find((o) => o.decl === `v:index.ts#${name}`)
const fn = (name: string): TsirFunction => {
  expect(outcome(name), name).toMatchObject({ status: "extracted", codes: [] })
  return result.program.modules[0]!.functions.find((f) => f.name === name)!
}
const line = (name: string): string => SOURCE.split("\n").find((l) => l.includes(`function ${name}(`))!
const diagnosticOf = (name: string) => result.program.diagnostics.find((d) => d.span.line === SOURCE.split("\n").indexOf(line(name)) + 1)
/** The type of each `let` of `name`, by id. */
const types = (name: string) => Object.fromEntries(fn(name).body.flatMap((s) => (s.k === "let" ? [[s.id as string, s.type] as const] : [])))
/** A body without spans. */
const bare = (f: TsirFunction): string => JSON.stringify(f.body, (key, value) => (key === "span" ? undefined : value))

describe("the annotation of a destructuring declaration (T-P6-137)", () => {
  it.each([
    ["arrayAsRecord", "TSL-E305"],
    ["dateAsRecord", "TSL-E305"],
    ["tuple", "TSL-E305"],
    ["nested", "TSL-E305"],
    ["let", "TSL-E305"],
    ["widen", "TSL-E305"],
    ["text", "TSL-E305"],
    ["any", "TSL-E100"],
    ["union", "TSL-E103"],
  ])("%s: the flow into the annotation is refused %s, as without the pattern", (name, code) => {
    for (const form of ["D", "H"]) expect(outcome(`${name}${form}`), form).toMatchObject({ status: "refused", codes: [code] })
  })

  it("a refused annotation is located at the annotation", () => {
    expect(diagnosticOf("unionD")!.span.column).toBe(line("unionD").indexOf("{ n: symbol") + 1)
  })

  it("the temp has the annotated type, a nested temp its part of it, and the names are read there", () => {
    const wide = { k: "ref", decl: "t:index.ts#W" }
    expect(types("literalD")).toMatchObject({ "l:pat'": wide, "l:a": { k: "num" }, "l:m": { k: "num" } })
    const { "l:a": union, "l:pat'": outer, ...inner } = types("innerD")
    const record = (type: unknown) => result.program.modules[0]!.types.find((t) => t.id === (type as { decl?: string }).decl)
    expect(record(union)).toMatchObject({ k: "typeofUnion", members: [{ k: "str" }, { k: "num" }] })
    expect(Object.values(inner)).toHaveLength(1)
    expect(record(Object.values(inner)[0])).toMatchObject({ fields: [{ name: "a", type: union }] })
    expect(record(outer)).toMatchObject({ fields: [{ name: "o", type: Object.values(inner)[0] }] })
  })

  it("an annotation that is the value's own type changes nothing", () => {
    expect(bare(fn("sameD"))).toBe(bare(fn("plainD")))
  })

  it("without an annotation the temp has the type of the lowered value, not the checker's type at the pattern", () => {
    const temp = types("emptyD")["l:pat'"] as { decl?: string }
    expect(result.program.modules[0]!.types.find((t) => t.id === temp.decl)).toMatchObject({ k: "record", fields: [{ name: "v" }] })
  })

  it.each(["indexD", "parenD", "nameD", "rowD"])("%s: a value that may be absent where the checker does not say so is no value of the annotation", (name) => {
    expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
  })
})

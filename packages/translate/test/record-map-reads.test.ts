import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-143: a TSIR `map` stood for an ES `Map` and for a string-keyed plain object (`Record<string, V>`, an index
 * signature; T-P2-25), so a property read of the plain object (`m[k]`, `m.k`, `m?.[k]`, `m?.k`) was refused at the read,
 * `TSL-E214`. T-P2-158 marks the plain object's `map` (`plain: true`) and models the read (`TsLean.JsMap.ownGetM`; the
 * Lean rows against Node are `record-plain-map-reads.test.ts`).
 *
 * (1) The front end now extracts each such read, with the flag `noUncheckedIndexedAccess` on, and keeps the built-in
 * members of an ES `Map`. (2) The translator refuses an element or property read of an ES `Map` (a `map` without the
 * marker, built by hand: no type-valid source reads one), `TSL-E500`, and keeps `size` of a `Map`. */

const TSCONFIG = (unchecked: boolean): string =>
  JSON.stringify({
    compilerOptions: {
      strict: true,
      noUncheckedIndexedAccess: unchecked,
      exactOptionalPropertyTypes: true,
      noEmit: true,
      allowImportingTsExtensions: true,
      module: "nodenext",
      moduleResolution: "nodenext",
      target: "es2022",
      skipLibCheck: true,
      types: [],
      lib: ["es2022"],
    },
    include: ["input.ts"],
  })

const SOURCE = `
type Lookup = Record<string, number>
export function indexRead(m: Record<string, number>, key: string): number { return m[key] ?? 0 }
export function fieldRead(m: Record<string, number>): number { return m.foo ?? 0 }
export function chainIndex(m: Record<string, number> | undefined, k: string): number | undefined { return m?.[k] }
export function chainField(m: Record<string, number> | undefined): number | undefined { return m?.foo }
export function aliasRead(m: Lookup, k: string): number | undefined { return m[k] }
export function sizeKey(m: Record<string, number>): number { return m.size ?? -1 }
export function readonlySize(m: Readonly<Record<string, number>>): number | undefined { return m.size }
export function nestedRead(o: { readonly m: Record<string, number> }, k: string): number | undefined { return o.m[k] }
export function literalKey(m: Record<string, number>): number | undefined { return m["toString"] }
export function passThrough(m: Record<string, number>): Record<string, number> { return m }
export function mapSize(m: Map<string, number>): number { return m.size }
export function readonlyMapSize(m: ReadonlyMap<string, number>): number { return m.size }
export function optionalMapSize(m: Map<string, number> | undefined): number | undefined { return m?.size }
export function mapGet(m: Map<string, number>, k: string): number { return m.get(k) ?? 0 }
`

/** The plain-object reads, refused by T-P2-143, extracted since T-P2-158. */
const READS = ["indexRead", "fieldRead", "chainIndex", "chainField", "aliasRead", "sizeKey", "readonlySize", "nestedRead", "literalKey"]
const KEPT = ["passThrough", "mapSize", "readonlyMapSize", "optionalMapSize", "mapGet"]

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

async function extract(unchecked: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-map-reads-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG(unchecked))
  writeFileSync(join(dir, "input.ts"), SOURCE)
  const { program, outcomes } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const status = new Map(outcomes.map((o) => [o.decl.split("#")[1]!, { status: o.status, codes: [...o.codes] }]))
  const diagnostics = (program.diagnostics as readonly { readonly code: string; readonly message: string; readonly span: { readonly line: number } }[]).map((d) => ({ code: d.code, message: d.message, line: d.span.line }))
  return { dir, program, status, diagnostics }
}

const lineOf = (fn: string): number => SOURCE.split("\n").findIndex((l) => l.includes(`function ${fn}(`)) + 1

describe("a property read of a string-keyed plain object is extracted (T-P2-143, T-P2-158)", () => {
  it("the front end extracts `m[k]`, `m.k`, `m?.[k]`, `m?.k` on a Record, and keeps the built-in members of a Map (noUncheckedIndexedAccess on)", { timeout: 120000 }, async () => {
    const { status, diagnostics } = await extract(true)
    for (const fn of [...READS, ...KEPT]) expect(status.get(fn), fn).toEqual({ status: "extracted", codes: [] })
    expect(diagnostics.filter((d) => d.code === "TSL-E214")).toEqual([])
  })

  it("what the refused reads would have computed: JavaScript reads the key `size` and the prototype chain, never the entry count", async () => {
    const { dir } = await extract(true)
    const js = (await import(pathToFileURL(join(dir, "input.ts")).href)) as Record<string, (...a: unknown[]) => unknown>
    expect(js.sizeKey!({ a: 1, b: 2 })).toBe(-1)
    expect(js.sizeKey!({ size: 7 })).toBe(7)
    expect(typeof js.literalKey!({})).toBe("function")
    expect(js.indexRead!({ a: 1 }, "constructor")).toBe(Object)
    expect(js.mapSize!(new Map([["a", 1], ["b", 2]]))).toBe(2)
  })

  it("every function translates, `size` of a Map is the entry count (`TsLean.JsMap.size`) and `m.size` of a Record its own key", { timeout: 120000 }, async () => {
    const { program } = await extract(true)
    const translation = translate(program.modules)
    for (const fn of [...READS, ...KEPT]) expect(translation.declarations.get(`v:input.ts#${fn}`)?.status, fn).toBe("emitted")
    const text = Object.values(translation.files).join("\n")
    expect(text).toContain("return m.size")
    expect(text).toContain('TsLean.JsMap.ownGetM m (TsLean.JsString.ofUtf16 "size")')
    expect(text).not.toContain("TsLean.Array.getIndex m")
  })
})

const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const MAP: TsirType = { k: "map", key: STR, value: NUM }
const OPT = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const node = (k: string, type: TsirType, rest: Record<string, unknown>): TsirExpr => ({ k, type, span: SPAN, ...rest }) as unknown as TsirExpr
const local = (name: string, type: TsirType): TsirExpr => node("var", type, { ref: `l:${name}` })
const field = (obj: TsirExpr, name: string, type: TsirType, optionalChain = false): TsirExpr => node("field", type, { obj, name, optionalChain })
const index = (arr: TsirExpr, key: TsirExpr, type: TsirType): TsirExpr => node("index", type, { arr, index: key })

describe("the translator refuses an element or property read of an ES `Map` other than `size` (T-P2-143)", () => {
  const refused = (expr: TsirExpr, params: Readonly<Record<string, TsirType>>, needle: string): void => {
    const { outcome } = translateOne({ expr }, { params })
    expect(outcome.status).toBe("refused")
    if (outcome.status !== "refused") return
    expect(outcome.code).toBe("TSL-E500")
    expect(outcome.detail).toContain(needle)
    expect(outcome.detail).toContain("holds its entries apart from its properties")
  }

  it("`m[k]`, `m?.[k]` (an option of a map) and `m[k]` through an alias", () => {
    refused(index(local("m", MAP), local("k", STR), OPT(NUM)), { m: MAP, k: STR }, "an element read `[…]` of an ES `Map` value")
    refused(index(local("m", OPT(MAP)), local("k", STR), OPT(NUM)), { m: OPT(MAP), k: STR }, "an element read `[…]` of an ES `Map` value")
    const alias = { k: "alias", id: "t:input.ts#Lookup", name: "Lookup", target: MAP, span: SPAN } as const
    const ref: TsirType = { k: "ref", decl: "t:input.ts#Lookup" } as TsirType
    const { outcome } = translateOne({ expr: index(local("m", ref), local("k", STR), OPT(NUM)) }, { params: { m: ref, k: STR }, types: [alias as never] })
    expect(outcome.status === "refused" ? [outcome.code, outcome.detail.includes("of an ES `Map` value")] : outcome.status).toEqual(["TSL-E500", true])
  })

  it("`m.foo` and `m?.foo`", () => {
    refused(field(local("m", MAP), "foo", OPT(NUM)), { m: MAP }, "`.foo` of an ES `Map` value")
    refused(field(local("m", OPT(MAP)), "foo", OPT(NUM), true), { m: OPT(MAP) }, "`.foo` of an ES `Map` value")
  })

  it("`m.size` and `m?.size` of a Map are still emitted", () => {
    const plain = translateOne({ expr: field(local("m", MAP), "size", NUM) }, { params: { m: MAP } })
    expect(plain.outcome.status).toBe("emitted")
    expect(plain.bodyLines.join("\n")).toContain("m.size")
    const chained = translateOne({ expr: field(local("m", OPT(MAP)), "size", OPT(NUM), true) }, { params: { m: OPT(MAP) } })
    expect(chained.outcome.status).toBe("emitted")
    expect(chained.bodyLines.join("\n")).toContain("o.size")
  })
})

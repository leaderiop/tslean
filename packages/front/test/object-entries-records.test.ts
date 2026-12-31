import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-46: `Object.entries(m)` of a string-keyed plain object (`Record<string, V>`, the TSIR `map` marked `plain`) and
 * `Object.fromEntries(xs)` of an array of `[string, V]` pairs into one lower to the `libCall` forms
 * `Object.entries:record` / `Object.fromEntries:record`, where the first was refused `TSL-E305` (R-Exact: the plain
 * object's carrier holds every own key, so the reflected key set is the carrier's) and the second an opaque external. The
 * empty literal of `Object.fromEntries([])` (checker type `never[]`, `TSL-E116`) is typed from the call's result, the list
 * of `[string, V]` pairs; a call whose result no context fixes stays refused at the call. Every shape the forms do not
 * model keeps its old outcome. */

const TSCONFIG = programConfig({
  compilerOptions: {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    target: "es2022",
    types: [],
    lib: ["es2022"],
  },
  include: ["input.ts"],
})

const SOURCE = `
type Lookup = Record<string, number>
type Pt = { readonly x: number }
export function entriesLength(m: Record<string, number>): number { return Object.entries(m).length }
export function entriesOf(m: Lookup): [string, number][] { return Object.entries(m) }
export function sigEntries(m: { readonly [k: string]: number }): [string, number][] { return Object.entries(m) }
export function fromPairs(xs: ReadonlyArray<readonly [string, number]>): Record<string, number> { return Object.fromEntries(xs) }
export function emptyObject(): Record<string, number> { return Object.fromEntries([]) }
export function emptyParenthesised(): Lookup { return Object.fromEntries(([])) }
export function literalPairs(): Record<string, number> { return Object.fromEntries([["b", 1], ["1", 2]]) }
export function roundTrip(m: Record<string, number>): Record<string, number> { return Object.fromEntries(Object.entries(m)) }
export function noContext() { return Object.fromEntries([]) }
export function mixedKeys(): Record<string, number> { return Object.fromEntries([["a", 1], [2, 3]]) }
export function numberKeys(xs: ReadonlyArray<readonly [number, number]>): Record<string, number> { return Object.fromEntries(xs) }
export function recordEntries(p: Pt): [string, number][] { return Object.entries(p) }
export function recordKeys(m: Record<string, number>): string[] { return Object.keys(m) }
export function userEmpty(): Record<string, number> { return fromEntriesOf([]) }
function fromEntriesOf<T>(xs: Iterable<readonly [string, T]>): Record<string, T> { const out: Record<string, T> = {}; return out }
`

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

async function extract() {
  const dir = mkdtempSync(join(tmpdir(), "tsl-object-entries-records-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(join(dir, "input.ts"), SOURCE)
  const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const fn = (name: string): TsirFunction | undefined => program.modules[0]!.functions.find((f) => f.name === name)
  const status = (name: string): string => {
    const o = outcomes.find((x) => x.decl === `v:input.ts#${name}`)
    return `${o?.status}:${[...(o?.codes ?? [])].join("+")}`
  }
  const lineOf = (name: string): number => SOURCE.split("\n").findIndex((l) => l.includes(`function ${name}(`)) + 1
  const diagnosticsAt = (name: string) => (program.diagnostics as readonly { readonly code: string; readonly message: string; readonly span: { readonly line: number } }[]).filter((d) => d.span.line === lineOf(name))
  return { fn, status, diagnosticsAt }
}

/** The returned expression of a one-statement function. */
function returned(fn: TsirFunction | undefined): TsirExpr {
  const stmt = fn?.body[0] as { readonly k: string; readonly value?: TsirExpr } | undefined
  expect(stmt?.k).toBe("return")
  return stmt!.value!
}

const PLAIN: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }
const PAIRS: TsirType = { k: "array", elem: { k: "tuple", elems: [{ k: "str" }, { k: "num" }], readonly: false }, readonly: false }

/** The one extraction every test reads, run inside the first test that needs it (T-P2-121). */
const extracted = memoInTests(extract)

describe("`Object.entries` / `Object.fromEntries` over a plain object lower to their forms (T-P6-46)", () => {
  it("the acceptance declarations extract", { timeout: 120000 }, async () => {
    const x = await extracted()
    for (const name of ["entriesLength", "entriesOf", "sigEntries", "fromPairs", "emptyObject", "emptyParenthesised", "literalPairs", "roundTrip"]) expect(x.status(name), name).toBe("extracted:")
  })

  it("`Object.entries(m)` is the `Object.entries:record` libCall over the plain object, typed as its `[string, V]` pairs", { timeout: 120000 }, async () => {
    const x = await extracted()
    for (const name of ["entriesOf", "sigEntries"]) {
      const call = returned(x.fn(name)) as Extract<TsirExpr, { readonly k: "libCall" }>
      expect(call).toMatchObject({ k: "libCall", model: "lib:es/ObjectConstructor#entries", form: "Object.entries:record", receiver: null, type: PAIRS })
      expect(call.args[0]!.type).toEqual(PLAIN)
    }
  })

  it("`Object.fromEntries(xs)` is the `Object.fromEntries:record` libCall typed as the plain object", { timeout: 120000 }, async () => {
    const x = await extracted()
    const call = returned(x.fn("fromPairs")) as Extract<TsirExpr, { readonly k: "libCall" }>
    expect(call).toMatchObject({ k: "libCall", model: "lib:es/ObjectConstructor#fromEntries", form: "Object.fromEntries:record", type: PLAIN })
    const nested = returned(x.fn("roundTrip")) as Extract<TsirExpr, { readonly k: "libCall" }>
    expect(nested.form).toBe("Object.fromEntries:record")
    expect(nested.args[0]).toMatchObject({ k: "libCall", form: "Object.entries:record" })
  })

  it("the empty literal of `Object.fromEntries([])` is the empty list of the result's `[string, V]` pairs, parentheses or not", { timeout: 120000 }, async () => {
    const x = await extracted()
    for (const name of ["emptyObject", "emptyParenthesised"]) {
      const call = returned(x.fn(name)) as Extract<TsirExpr, { readonly k: "libCall" }>
      expect(call.form, name).toBe("Object.fromEntries:record")
      expect(call.args[0], name).toMatchObject({ k: "array", items: [], type: PAIRS })
      expect(x.diagnosticsAt(name), name).toEqual([])
    }
  })
})

describe("the shapes the forms do not model keep their outcome (T-P6-46)", () => {
  it("`Object.fromEntries([])` whose result no context fixes stays refused `TSL-E116` (`never`) at the call", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.status("noContext")).toBe("refused:TSL-E116")
    expect(x.diagnosticsAt("noContext").map((d) => d.code)).toEqual(["TSL-E116"])
  })

  it("a non-empty literal keeps its own checker type: pairs with a number key stay refused (`TSL-E103`), never typed as `[string, V]` pairs", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.status("mixedKeys")).toBe("refused:TSL-E103")
  })

  it("an `[]` argument of a user function with an iterable parameter is not typed by the `Object.fromEntries` rule", { timeout: 120000 }, async () => {
    const x = await extracted()
    // The list is one of what the parameter names (T-P6-386); the function called is itself refused.
    expect(x.status("userEmpty")).toBe("refused:TSL-E217")
    expect(x.diagnosticsAt("userEmpty").map((d) => d.message).join()).toContain("fromEntriesOf")
  })

  it("number keys keep the opaque external (ToPropertyKey is not modelled)", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.status("numberKeys")).toBe("extracted:")
    expect(returned(x.fn("numberKeys"))).toMatchObject({ k: "extCall", ext: "x:es/ObjectConstructor#fromEntries" })
  })

  it("`Object.entries` of a declared record stays an R-Exact finding (`TSL-E305`); `Object.keys` of a plain object is none (T-P6-786)", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.status("recordEntries")).toBe("refused:TSL-E305")
    expect(x.status("recordKeys")).toBe("extracted:")
  })
})

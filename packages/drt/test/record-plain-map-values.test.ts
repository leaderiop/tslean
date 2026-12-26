import * as fc from "fast-check"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { PLAIN_OBJECT_KEYS, arbitraryFor, correlate } from "../src/arbitrary.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsRunner } from "../src/tsrunner.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P2-158: a `Record<string, V>` parameter reaches Node as a plain object and a `Map<K, V>` parameter as a `Map`. The
 * front marks the plain object's `map` (`plain: true`); DRT generates a plain object for it (its keys mixed with the
 * names `Object.prototype` defines and array-index names, `PLAIN_OBJECT_KEYS`), the codec decodes it to one, and the
 * runner hands it to Node unchanged: an own `__proto__` stays an own data property, never the prototype. Node's reads of
 * the keys a plain object does not own walk the prototype chain, which the model fails (the Lean rows are
 * `packages/translate/test/record-plain-map-reads.test.ts`). Fixed seed (PROTOCOL §11.5). */

const SEED = 20261217
const RUNS = 200

const PLAIN: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }
const MAP: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" } }
const codec = valueCodec(typeTable([]))

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    noUncheckedIndexedAccess: true,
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
export function recordIsMap(m: Record<string, number>): boolean { return m instanceof Map }
export function recordPrototypeIsObject(m: Record<string, number>): boolean { return Object.getPrototypeOf(m) === Object.prototype }
export function mapIsMap(m: Map<string, number>): boolean { return m instanceof Map }
export function sigIsMap(m: { readonly [k: string]: number }): boolean { return m instanceof Map }
export function read(m: Record<string, number>, k: string): number | undefined { return m[k] }
export function passThrough(m: Record<string, number>): Record<string, number> { return m }
export function sigPass(m: { readonly [k: string]: number }): { readonly [k: string]: number } { return m }
export function mapPass(m: Map<string, number>): Map<string, number> { return m }
`

const dir = mkdtempSync(join(tmpdir(), "tsl-record-plain-map-values-"))
writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
writeFileSync(join(dir, "input.ts"), SOURCE)
const runners: TsRunner[] = []
afterAll(() => {
  for (const r of runners) r.close()
  rmSync(dir, { recursive: true, force: true })
})

const open = (): TsRunner => {
  const runner = openTsRunner(join(dir, "input.ts"), { timeoutMs: 10000, isolation: "per-module" })
  runners.push(runner)
  return runner
}
const call = (exportName: string, ...args: unknown[]) => ({ exportName, kind: "function" as const, async: false, args })
const plainOf = (entries: readonly (readonly [string, number])[]): unknown => codec.decode(codec.encode(Object.fromEntries(entries), PLAIN), PLAIN)

describe("a Record parameter reaches Node as a plain object, a Map parameter as a Map (T-P2-158)", () => {
  it("the front marks `Record<string, V>` and `{ [k: string]: V }` plain, and `Map<K, V>` not", { timeout: 120000 }, async () => {
    const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const param = (name: string): TsirType | undefined => program.modules[0]!.functions.find((f) => f.name === name)?.params[0]!.type
    expect(param("read")).toEqual(PLAIN)
    expect(param("passThrough")).toEqual(PLAIN)
    expect(param("sigPass")).toEqual(PLAIN)
    expect(param("mapPass")).toEqual(MAP)
  })

  it("the generated values, through the codec and the runner: Node sees a plain object for `Record`, a `Map` for `Map`", { timeout: 120000 }, async () => {
    const runner = open()
    const plains = fc.sample(arbitraryFor(PLAIN, codec), { numRuns: 30, seed: SEED }).map((x) => codec.decode(codec.encode(x, PLAIN), PLAIN))
    const maps = fc.sample(arbitraryFor(MAP, codec), { numRuns: 30, seed: SEED }).map((x) => codec.decode(codec.encode(x, MAP), MAP))
    const outcomes = await runner.run([
      ...plains.flatMap((m) => [call("recordIsMap", m), call("recordPrototypeIsObject", m), call("sigIsMap", m)]),
      ...maps.map((m) => call("mapIsMap", m)),
    ])
    const values = outcomes.map((o) => (o.k === "returned" ? o.value : o))
    expect(values).toEqual([...plains.flatMap(() => [false, true, false]), ...maps.map(() => true)])
  })

  it("the generator draws own keys among the prototype-chain and array-index names, and every value round-trips", () => {
    const samples = fc.sample(arbitraryFor(PLAIN, codec), { numRuns: RUNS, seed: SEED })
    const seen = new Set(samples.flatMap((x) => Object.keys(x as object)))
    for (const key of ["toString", "constructor", "__proto__", "0", "10"]) expect(seen.has(key), key).toBe(true)
    expect(PLAIN_OBJECT_KEYS).toEqual(expect.arrayContaining(["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "0", "10"]))
    for (const x of samples) {
      expect(Object.getPrototypeOf(x)).toBe(Object.prototype)
      const encoded = codec.encode(x, PLAIN)
      expect(toJson(codec.encode(codec.decode(encoded, PLAIN), PLAIN))).toEqual(toJson(encoded))
    }
  })

  it("Node's reads: an own key (an own `__proto__` included) is its value, an absent key `undefined`, a prototype-chain key not a number", { timeout: 120000 }, async () => {
    const runner = open()
    const m = plainOf([["a", 1], ["__proto__", 2], ["10", 3], ["2", 4]])
    expect(Object.keys(m as object)).toEqual(["2", "10", "a", "__proto__"])
    const keys = ["a", "__proto__", "10", "2", "b", "toString", "constructor", "valueOf", "hasOwnProperty"]
    const outcomes = await runner.run([...keys.map((k) => call("read", m, k)), call("read", plainOf([]), "__proto__"), call("passThrough", m)])
    const kinds = outcomes.map((o) => (o.k === "runner" ? `runner:${o.cause}` : o.k !== "returned" ? o.k : o.value === undefined ? "undefined" : typeof o.value === "number" ? o.value : "not a number"))
    // A prototype-chain method read (`toString`, …) returns a function, which no worker reply can carry: `run.ts`
    // (`captureNode`) records it as an unencodable result, which `classify` judges after the model's failure, so the
    // DRT verdict is `outside` (the model fails these reads). `__proto__` of an object that does not own it is the
    // prototype (an object), and the pass-through returns the object itself.
    expect(kinds).toEqual([1, 2, 3, 4, "undefined", "runner:uncloneable", "runner:uncloneable", "runner:uncloneable", "runner:uncloneable", "not a number", "not a number"])
    const passed = outcomes[outcomes.length - 1]!
    expect(passed.k).toBe("returned")
    if (passed.k === "returned") expect(toJson(codec.encode(passed.value, PLAIN))).toEqual(toJson(codec.encode(m, PLAIN)))
  })

  it("at the depth bound a plain object's smallest value is a fresh plain object `{}`, never a `Map`", () => {
    const tree = { k: "record", id: "t:demo#Tree", name: "Tree", fields: [{ name: "kids", type: { k: "map", key: { k: "str" }, value: { k: "ref", decl: "t:demo#Tree" }, plain: true }, optional: false }], exact: true } as const
    const treeCodec = valueCodec(typeTable([tree as never]))
    const ty: TsirType = { k: "ref", decl: "t:demo#Tree" }
    const leaves: unknown[] = []
    const walk = (t: unknown): void => {
      const kids = (t as { kids: unknown }).kids
      expect(kids).not.toBeInstanceOf(Map)
      expect(Object.getPrototypeOf(kids)).toBe(Object.prototype)
      const values = Object.values(kids as object)
      if (values.length === 0) leaves.push(kids)
      values.forEach(walk)
    }
    for (const x of fc.sample(arbitraryFor(ty, treeCodec, { maxDepth: 1 }), { numRuns: 30, seed: SEED })) {
      walk(x)
      expect(() => treeCodec.encode(x, ty)).not.toThrow()
    }
    expect(leaves.length).toBeGreaterThan(0)
    // Fresh per draw: two empty values are two objects.
    expect(new Set(leaves).size).toBe(leaves.length)
  })

  it("a correlation tie reaches the values of a plain object (its own keys are positions), and keeps it a plain object", () => {
    const args = [Object.fromEntries([["a", 1], ["__proto__", 2]]), { b: 5 }]
    // The groups, in visit order: the two objects themselves (one choice), then their three number values (a leaf group, two
    // choices): `group: 1` is the leaf group, and a broadcast gives every value the source's.
    const out = correlate(args, [PLAIN, PLAIN], codec, [{ group: 1, target: 0, source: 0, delta: 0, all: true }]) as Record<string, number>[]
    const values = out.flatMap((o) => Object.values(o))
    expect(new Set(values).size).toBe(1)
    for (const o of out) expect(Object.getPrototypeOf(o)).toBe(Object.prototype)
    expect(Object.keys(out[0]!)).toEqual(["a", "__proto__"])
    expect(Object.keys(out[1]!)).toEqual(["b"])
    // The input fast-check keeps for shrinking is not touched.
    expect(args[1]).toEqual({ b: 5 })
  })
})

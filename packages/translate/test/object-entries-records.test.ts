import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-46: `Object.entries(m)` of a string-keyed plain object (`Record<string, V>`) translates to
 * `TsLean.JsMap.ownEntries` and `Object.fromEntries(xs)` of `[string, V]` pairs to `TsLean.JsMap.fromEntries`
 * (`lean/TsLean/Map.lean`): the own pairs in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1: array-index names first,
 * ascending, then creation order), a later duplicate key overwriting the value at the first key's position. Each call is
 * evaluated by the real Lean compiler (`#guard`) on the inputs Node runs, the expectation computed by Node; a plain
 * object enters the model as the codec encodes it (its keys in `Object.keys` order). Control rows with a wrong expectation
 * (insertion order, the last duplicate's position, the first duplicate's value) must be rejected by the same probe. */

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
export function entriesLength(m: Record<string, number>): number { return Object.entries(m).length }
export function entriesOf(m: Record<string, number>): [string, number][] { return Object.entries(m) }
export function fromPairs(xs: ReadonlyArray<readonly [string, number]>): Record<string, number> { return Object.fromEntries(xs) }
export function emptyObject(): Record<string, number> { return Object.fromEntries([]) }
export function literalPairs(): Record<string, number> { return Object.fromEntries([["b", 1], ["2", 2], ["a", 3], ["1", 4], ["b", 5]]) }
export function roundTrip(m: Record<string, number>): Record<string, number> { return Object.fromEntries(Object.entries(m)) }
export function rebuilt(xs: ReadonlyArray<readonly [string, number]>): [string, number][] { return Object.entries(Object.fromEntries(xs)) }
`

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

let module: TsirModule
let js: Record<string, (...a: unknown[]) => unknown>
let outcomes: readonly { readonly decl: string; readonly status: string }[]
beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-object-entries-records-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(join(dir, "input.ts"), SOURCE)
  const extracted = await recorded(join(dir, "tsconfig.json"), { root: dir })
  module = extracted.program.modules.find((m) => m.path === "input.ts") as TsirModule
  outcomes = extracted.outcomes
  js = (await import(pathToFileURL(join(dir, "input.ts")).href)) as Record<string, (...a: unknown[]) => unknown>
}, 120000)

const NS = prefixUnder("input.ts", DEFAULT_LEAN_ROOT)

function str(s: string): string {
  const units: number[] = []
  for (let i = 0; i < s.length; i += 1) units.push(s.charCodeAt(i))
  return `(JsString.ofUnits #[${units.join(", ")}])`
}
const num = (n: number): string => `(.int (${n}))`
/** A list of `[string, number]` pairs as the model's `List (JsString × JsNum)`. */
const pairList = (xs: readonly (readonly [string, number])[]): string => `([${xs.map(([k, v]) => `(${str(k)}, ${num(v)})`).join(", ")}] : List (JsString × JsNum))`
/** A plain object as the model's `JsMap`: its own keys in [[OwnPropertyKeys]] order (`Object.keys`), as the codec encodes it. */
const obj = (o: Record<string, number>): string => `(⟨[${Object.keys(o).map((k) => `(JsKey.str ${str(k)}, ${num(o[k]!)})`).join(", ")}]⟩ : JsMap JsNum)`

const call = (fn: string, ...args: string[]): string => `(${fn} (ε := Empty) ${args.join(" ")})`
const guard = (term: string, expected: string): string => `#guard match ${term}.run with | some (.ok r) => r == ${expected} | _ => false`

/** Plain objects as Node builds them: array-index keys, a non-canonical index (`"01"`), the largest index and the first
 * non-index (`"4294967295"`), `__proto__` and prototype names as own keys. */
const OBJECTS: readonly Record<string, number>[] = [
  {},
  { b: 1, 2: 2, a: 3, 1: 4 },
  { z: 1, 10: 2, 9: 3, "01": 4, 4294967294: 5, 4294967295: 6 },
  Object.fromEntries([["__proto__", 1], ["toString", 2], ["constructor", 3], ["0", 4]]),
]
/** Pair lists, duplicates and index keys included. */
const PAIR_LISTS: readonly (readonly (readonly [string, number])[])[] = [
  [],
  [["b", 1], ["2", 2], ["a", 3], ["1", 4]],
  [["b", 1], ["a", 2], ["b", 3], ["1", 4], ["1", 5]],
  [["01", 1], ["10", 2], ["9", 3], ["4294967295", 4], ["4294967294", 5], ["-1", 6], ["", 7]],
  [["__proto__", 1], ["toString", 2], ["__proto__", 3]],
]

function guards(): string[] {
  const rows: string[] = []
  for (const o of OBJECTS) {
    const m = obj(o)
    rows.push(guard(call("entriesLength", m), num(js.entriesLength!(o) as number)))
    rows.push(guard(call("entriesOf", m), pairList(js.entriesOf!(o) as [string, number][])))
    rows.push(guard(call("roundTrip", m), obj(js.roundTrip!(o) as Record<string, number>)))
  }
  for (const xs of PAIR_LISTS) {
    rows.push(guard(call("fromPairs", pairList(xs)), obj(js.fromPairs!(xs) as Record<string, number>)))
    rows.push(guard(call("rebuilt", pairList(xs)), pairList(js.rebuilt!(xs) as [string, number][])))
  }
  rows.push(guard(call("emptyObject"), obj(js.emptyObject!() as Record<string, number>)))
  rows.push(guard(call("literalPairs"), obj(js.literalPairs!() as Record<string, number>)))
  return rows
}

describe("`Object.entries` / `Object.fromEntries` over a plain object agree with Node in the real compiler (T-P6-46)", () => {
  it("each form translates to its `TsLean.JsMap` row, and every call agrees with Node (key order, duplicates, index keys)", { timeout: 400000 }, async () => {
    expect(outcomes.filter((o) => o.status !== "extracted" && o.decl.startsWith("v:"))).toEqual([])
    const emitted = moduleText(module).join("\n")
    expect(emitted).toContain("TsLean.Array.length (TsLean.JsMap.ownEntries m)")
    expect(emitted).toContain("TsLean.JsMap.fromEntries xs")
    expect(emitted).toContain("TsLean.JsMap.fromEntries (TsLean.JsMap.ownEntries m)")
    expect(emitted).not.toContain("ext_es_ObjectConstructor")
    // Node's own order, the one the model must reproduce: array-index keys first, ascending; a duplicate keeps its first
    // position and its last value.
    expect(Object.entries(js.literalPairs!() as Record<string, number>)).toEqual([["1", 4], ["2", 2], ["b", 5], ["a", 3]])
    expect(Object.keys({ b: 1, 2: 2, a: 3, 1: 4 })).toEqual(["1", "2", "b", "a"])
    const rows = guards()
    // The order lemma's own test (Instructions 1): `{ b: 1, "2": 2, a: 3, "1": 4 }` built in that creation order.
    rows.push(guard(`(pure (JsMap.fromEntries ${pairList([["b", 1], ["2", 2], ["a", 3], ["1", 4]])}) : JsResult Empty (JsMap JsNum))`, obj({ b: 1, 2: 2, a: 3, 1: 4 })))
    const result = await lean(`${HEADER([module])}\n${moduleText(module).join("\n")}\nopen ${NS}\n${rows.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: creation order for index keys, the last duplicate's position and the first duplicate's value are rejected", { timeout: 400000 }, async () => {
    const wrong = [
      // `Object.entries({ b: 1, "1": 2 })` is `[["1", 2], ["b", 1]]`, never creation order.
      guard(call("fromPairs", pairList([["b", 1], ["1", 2]])), `(⟨[(JsKey.str ${str("b")}, ${num(1)}), (JsKey.str ${str("1")}, ${num(2)})]⟩ : JsMap JsNum)`),
      // A duplicate key keeps its FIRST position ...
      guard(call("fromPairs", pairList([["b", 1], ["a", 2], ["b", 3]])), `(⟨[(JsKey.str ${str("a")}, ${num(2)}), (JsKey.str ${str("b")}, ${num(3)})]⟩ : JsMap JsNum)`),
      // ... and its LAST value.
      guard(call("fromPairs", pairList([["b", 1], ["a", 2], ["b", 3]])), `(⟨[(JsKey.str ${str("b")}, ${num(1)}), (JsKey.str ${str("a")}, ${num(2)})]⟩ : JsMap JsNum)`),
      // `"01"` is no array index: it stays after `"b"`.
      guard(call("rebuilt", pairList([["b", 1], ["01", 2]])), pairList([["01", 2], ["b", 1]])),
    ]
    for (const r of wrong) {
      const result = await lean(`${HEADER([module])}\n${moduleText(module).join("\n")}\nopen ${NS}\n${r}\n`)
      expectRejected(result, FALSE_GUARD, { about: r })
    }
  })
})

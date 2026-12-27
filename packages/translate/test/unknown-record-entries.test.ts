import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-74: `unknown`-valued records (`Record<string, unknown>`, the `TsLean.JsMap TsLean.Unknown` carrier) through
 * T-P6-46's `Object.entries` / `Object.fromEntries` rows (`TsLean.JsMap.ownEntries` / `fromEntries`), `map` / `filter`
 * over `[string, unknown]` pairs, tuple literals storing an `unknown` value (a record widened to the carrier at the one
 * conversion point), and `Object.fromEntries([])` in an `unknown` slot (the empty plain object, `TsLean.Unknown.obj []`).
 * `projectRec` / `project` are `fixtures/apps/field-path-project.ts`'s, verbatim: `child`, narrowed to
 * `Record<string, unknown>` by the user predicate `isPlainObject`, is read at the `Record<string, unknown>` parameter
 * through `TsLean.Unknown.asObj` (`sizeIfPlain` is the same read alone, `#guard`ed; `project` reads the ES `Map` of
 * `groupByHead` through `Map#get`; it is elaborated here and evaluated in `proof/TsLeanProofs/FieldPathProject.lean`). The emitted Lean is elaborated by
 * the real compiler and each call is `#guard`ed against the value Node computes by running the fixture, over plain objects
 * with array-index keys, nested objects, `null`, `undefined`, arrays and the empty object. */

const DIR = "packages/translate/test/fixtures/unknown-record-entries"
const REL = `${DIR}/input.ts`
const NS = prefixUnder(REL, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown

let mod: TsirModule
let outcomes: readonly { readonly decl: string; readonly status: string }[]
let js: Record<string, Fn>
beforeAll(async () => {
  const extracted = await recorded(`${DIR}/tsconfig.json`)
  mod = extracted.program.modules.find((m) => m.path === REL) as TsirModule
  outcomes = extracted.outcomes
  js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
}, 120000)

const s = (x: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`
const n = (k: number): string => `(TsLean.JsNum.int (${k}))`

/** A JSON-like JavaScript value as the `TsLean.Unknown` carrier (integers, strings, booleans, `null`, `undefined`, dense
 * arrays and plain objects in their own-key order, `Object.keys`). */
function unknownTerm(v: unknown): string {
  if (v === null) return "TsLean.Unknown.null"
  if (v === undefined) return "TsLean.Unknown.undef"
  if (typeof v === "boolean") return `(TsLean.Unknown.bool ${v})`
  if (typeof v === "number") {
    if (!Number.isInteger(v)) throw new Error(`unknownTerm: ${v} is not an integer`)
    return `(TsLean.Unknown.num ${n(v)})`
  }
  if (typeof v === "string") return `(TsLean.Unknown.str ${s(v)})`
  if (Array.isArray(v)) return `(TsLean.Unknown.arr [${v.map(unknownTerm).join(", ")}])`
  if (typeof v === "object") return `(TsLean.Unknown.obj [${Object.keys(v).map((k) => `(${s(k)}, ${unknownTerm((v as Record<string, unknown>)[k])})`).join(", ")}])`
  throw new Error(`unknownTerm: ${typeof v}`)
}

/** A plain object of `unknown` values as the model's `JsMap TsLean.Unknown` (its own keys in `Object.keys` order, as the
 * codec encodes it). */
const record = (o: Record<string, unknown>): string =>
  `(⟨[${Object.keys(o).map((k) => `(TsLean.JsKey.str ${s(k)}, ${unknownTerm(o[k])})`).join(", ")}]⟩ : TsLean.JsMap TsLean.Unknown)`
const pair = ([k, v]: readonly [string, unknown]): string => `(${s(k)}, ${unknownTerm(v)})`
const pairs = (xs: readonly (readonly [string, unknown])[]): string => `([${xs.map(pair).join(", ")}] : List (TsLean.JsString × TsLean.Unknown))`
const optionalPair = (p: readonly [string, unknown] | undefined): string => (p === undefined ? "none" : `(some ${pair(p)})`)
const optionalPairs = (xs: readonly (readonly [string, unknown] | undefined)[]): string =>
  `([${xs.map(optionalPair).join(", ")}] : List (Option (TsLean.JsString × TsLean.Unknown)))`

/** `#guard` that `call` runs to `.ok r` and `pred` holds of `r` (the fault type, free in every emitted function, fixed). */
const holds = (call: string, pred: string): string => `#guard (match ((${call} : TsLean.JsResult Empty _)).run with | some (.ok r) => ${pred} | _ => false)`
/** A `JsMap` result compared entry by entry (`TsLean.Unknown` has a structural `BEq`, no `DecidableEq`). */
const isRecord = (call: string, o: Record<string, unknown>): string => holds(call, `r.entries == ${record(o)}.entries`)
const is = (call: string, expected: string): string => holds(call, `r == ${expected}`)

/** Plain objects as Node builds them: array-index keys (ascending first, `"01"` is none), nested objects, `null`,
 * `undefined`, arrays, the empty object, `__proto__` as an own key. */
const OBJECTS: readonly Record<string, unknown>[] = [
  {},
  { b: 1, 2: "two", a: null, 1: [1, {}], drop: true },
  { z: { y: { x: 1 } }, "01": undefined, 10: [], 9: {}, s: "" },
  Object.fromEntries([["__proto__", { a: 1 }], ["toString", false], ["0", [null]]]) as Record<string, unknown>,
]

/** Pair lists, duplicates and index keys included. */
const PAIR_LISTS: readonly (readonly (readonly [string, unknown])[])[] = [
  [],
  [["b", 1], ["2", { c: [] }], ["a", null], ["1", undefined]],
  [["b", 1], ["a", "x"], ["b", { n: 2 }], ["1", [true]], ["1", false]],
]

function guards(): string[] {
  const rows: string[] = []
  for (const o of OBJECTS) {
    const m = record(o)
    rows.push(is(`entriesOf ${m}`, pairs(js.entriesOf!(o) as [string, unknown][])))
    rows.push(is(`projectedPairs ${m}`, optionalPairs(js.projectedPairs!(o) as ([string, unknown] | undefined)[])))
    rows.push(is(`indexedPairs ${m}`, pairs(js.indexedPairs!(o) as [string, unknown][])))
    rows.push(isRecord(`roundTrip ${m}`, js.roundTrip!(o) as Record<string, unknown>))
    rows.push(is(`pairOfRecord ${s("k")} ${m}`, pair(js.pairOfRecord!("k", o) as [string, unknown])))
    rows.push(is(`recordAsUnknown ${m}`, unknownTerm(js.recordAsUnknown!(o))))
    rows.push(is(`pairOf ${s("k")} ${unknownTerm(o)}`, pair(js.pairOf!("k", o) as [string, unknown])))
    rows.push(is(`objectInPair ${s("k")} ${unknownTerm(o)}`, optionalPair(js.objectInPair!("k", o) as [string, unknown] | undefined)))
  }
  for (const v of [null, undefined, 0, "s", true, [1, "x"]]) {
    rows.push(is(`pairOf ${s("k")} ${unknownTerm(v)}`, pair(js.pairOf!("k", v) as [string, unknown])))
    rows.push(is(`pairList ${s("k")} ${unknownTerm(v)}`, pairs(js.pairList!("k", v) as [string, unknown][])))
    rows.push(is(`objectInPair ${s("k")} ${unknownTerm(v)}`, optionalPair(js.objectInPair!("k", v) as [string, unknown] | undefined)))
  }
  for (const xs of PAIR_LISTS) {
    rows.push(isRecord(`fromPairs ${pairs(xs)}`, js.fromPairs!(xs) as Record<string, unknown>))
    const holes = xs.flatMap((p) => [p, undefined])
    rows.push(is(`present ${optionalPairs(holes)}`, pairs(js.present!(holes) as [string, unknown][])))
    rows.push(is(`withoutA ${pairs(xs)}`, pairs(js.withoutA!(xs) as [string, unknown][])))
  }
  for (const xs of [[["a", 1], ["b", null], ["a", { a: 1 }], ["c", "a"]]] as [string, unknown][][]) {
    rows.push(is(`withoutA ${pairs(xs)}`, pairs(js.withoutA!(xs) as [string, unknown][])))
  }
  for (const o of [{}, { b: 1, 2: -2, a: 0 }] as Record<string, number>[]) {
    const m = `(⟨[${Object.keys(o).map((k) => `(TsLean.JsKey.str ${s(k)}, ${n(o[k]!)})`).join(", ")}]⟩ : TsLean.JsMap TsLean.JsNum)`
    rows.push(is(`numbersAsUnknown ${m}`, unknownTerm(js.numbersAsUnknown!(o))))
  }
  for (const v of [{}, { a: 1, b: { c: null } }, null, undefined, [1, 2], "s", 0, ...OBJECTS]) {
    rows.push(is(`sizeIfPlain ${unknownTerm(v)}`, n(js.sizeIfPlain!(v) as number)))
    rows.push(is(`sizeIfPlainParen ${unknownTerm(v)}`, n(js.sizeIfPlainParen!(v) as number)))
    rows.push(is(`entriesIfPlain ${unknownTerm(v)}`, pairs(js.entriesIfPlain!(v) as [string, unknown][])))
  }
  rows.push(isRecord("emptyRecord", js.emptyRecord!() as Record<string, unknown>))
  rows.push(is("emptyUnknown", unknownTerm(js.emptyUnknown!())))
  rows.push(is(`emptyInPair ${s("k")}`, pair(js.emptyInPair!("k") as [string, unknown])))
  for (const star of [true, false]) rows.push(is(`emptyInOptionalPair ${s("k")} ${star}`, optionalPair(js.emptyInOptionalPair!("k", star) as [string, unknown] | undefined)))
  return rows
}

function program(rows: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${NS}`, ...rows].join("\n")
}

describe("`unknown`-valued records through `Object.entries` / `fromEntries`, `map` / `filter` and tuple literals agree with Node (T-P6-74)", () => {
  it("every declaration of the fixture extracts, `projectRec` and `project` included", () => {
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o.status])
    expect(mine.filter(([, status]) => status !== "extracted")).toEqual([])
    expect(mine.map(([name]) => name)).toEqual(expect.arrayContaining(["projectRec", "project", "sizeIfPlain", "entriesIfPlain", "entriesOf", "fromPairs", "present", "pairOf", "emptyUnknown", "emptyInOptionalPair", "objectInPair"]))
  })

  it("only an ES `Map` at `unknown` is refused by the translator; `projectRec` and `project` are emitted", () => {
    const declarations = translate([mod]).declarations
    const refused = [...declarations.entries()].filter(([id, d]) => id.startsWith(`v:${REL}#`) && d.status !== "emitted").map(([id]) => id.slice(`v:${REL}#`.length))
    expect(refused).toEqual(["esMapAsUnknown"])
    // An ES `Map` is no plain object: no conversion to the carrier (`convert.ts#intoUnknown` widens only a `plain` map).
    expect(declarations.get(`v:${REL}#esMapAsUnknown`)).toMatchObject({ status: "refused", code: "TSL-E512" })
    // `child`, narrowed by `isPlainObject`, is read at the `Record<string, unknown>` parameter through `TsLean.Unknown.asObj`.
    expect(moduleText(mod).join("\n")).toMatch(/TsLean\.Unknown\.asObj child\)\.getDM/)
  })

  it("the forms translate to their `TsLean.JsMap` rows over the carrier, with no opaque external", () => {
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("TsLean.JsMap.ownEntries v")
    expect(emitted).toContain("TsLean.JsMap.fromEntries xs")
    expect(emitted).not.toContain("ext_es_ObjectConstructor")
    expect(emitted).not.toContain("ext_es_Array")
  })

  it("every call agrees with Node in the real compiler (key order, duplicates, index keys, nested values)", { timeout: 600000 }, async () => {
    // Node's own order, the one the model must reproduce: array-index keys first, ascending.
    expect(Object.keys(OBJECTS[1]!)).toEqual(["1", "2", "b", "a", "drop"])
    // `Object.fromEntries([])` in an `unknown` slot is the empty plain object, stated in Lean.
    const rows = [...guards(), is("emptyUnknown", "(TsLean.Unknown.obj [])")]
    const result = await lean(program(rows))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong expectation (creation order, a dropped nested key, a non-empty object for `{}`) is rejected", { timeout: 400000 }, async () => {
    const wrong = [
      is(`entriesOf ${record({ b: 1, 1: 2 })}`, pairs([["b", 1], ["1", 2]])),
      isRecord(`roundTrip ${record({ a: { b: 1, c: 2 } })}`, { a: { b: 1 } }),
      is("emptyUnknown", unknownTerm({ k: null })),
      is(`sizeIfPlain ${unknownTerm([1])}`, n(0)),
      is(`emptyInOptionalPair ${s("k")} false`, optionalPair(["k", {}])),
      is(`withoutA ${pairs([["a", 1], ["b", 2]])}`, pairs([["a", 1], ["b", 2]])),
      is(`sizeIfPlainParen ${unknownTerm([1])}`, n(0)),
    ]
    for (const row of wrong) {
      const result = await lean(program([row]))
      expectRejected(result, FALSE_GUARD, { about: row })
    }
  })
})

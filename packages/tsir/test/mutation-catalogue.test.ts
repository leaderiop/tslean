import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinCallOf, builtinConstant, builtinConstants, builtinRow, catalogueOwners, catalogueRows, constantBySpelling, libTypeFacts } from "../src/builtins/catalogue.ts"
import type { BuiltinFacts, BuiltinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import type { Placement } from "../src/builtins/ref.ts"
import type { TsirExpr, TsirType } from "../src/schema.ts"

/** T-P2-63 (DoD merge-gate 45): the built-in catalogue's OBSERVABLE classification, pinned row by row.
 *
 * The catalogue (`builtins/catalogue.ts` and the `es/<area>.ts` rows) is data: each row is one hand-classified
 * ECMA-262 member, and every consumer (ownership, exactness, the translator's forms, the realm pass) reads it only
 * through `builtinRow` / `catalogueRows` / `catalogueOwners` / the constants. `builtins-lib.test.ts` (front) checks the
 * rows against the pinned TypeScript lib; this file pins what each row ANSWERS, so a change to any fact of any row (a
 * member dropped from a table, a flipped operand, a lost clause citation) is a reviewed diff of the committed golden
 * `fixtures/mutation-catalogue/catalogue.golden.json`, never a silent one.
 *
 * Three views are pinned:
 * - `rows`: every registered row as `builtinRow` returns it (ref, facts, forms, the ECMA-262 clause);
 * - `probes`: the conservative decision tree (`builtinRow` of a member NO row names, and of the cross-cutting tables'
 *   owners that have no area row: `ReadonlyArray`, `CallableFunction`, an unknown owner, an iterator family), per
 *   owner and placement: the facts of an unlisted member (`*`) plus every unregistered member (any member name some
 *   row uses) whose facts differ from them;
 * - the owner list, the constants and `libTypeFacts`.
 *
 * Regenerate after a reviewed catalogue change: `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts`. */

const GOLDEN = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/mutation-catalogue/catalogue.golden.json")

/** JSON with sorted object keys (the golden is byte-stable whatever the order a row's facts were spread in). */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
    )
  }
  return value
}
const text = (value: unknown): string => JSON.stringify(canonical(value))

const rowKey = (row: BuiltinRow): string => `${row.ref.owner}#${row.ref.placement}#${row.ref.member}`

const PLACEMENTS: readonly Placement[] = ["instance", "static", "constructor"]
/** Owners the area files do not register but the cross-cutting tables key (the by-name fallback of an unknown owner,
 * the `Readonly*` and function spellings a caller may still pass), plus one owner per pattern-matched family. */
const EXTRA_OWNERS: readonly string[] = ["Foo", "ArrayIterator", "Generator", "MapIterator", "IteratorObject"]
/** Member names no row registers but the decision tree reads by name. */
const EXTRA_MEMBERS: readonly string[] = ["x", "valueOf", "__defineGetter__", "__defineSetter__", "fill", "copyWithin", "set", "apply", "call", "bind", "sub", "get"]

function probeView(): Record<string, Record<string, unknown>> {
  const owners = [...new Set([...catalogueOwners().map((o) => o.owner), ...EXTRA_OWNERS])].sort()
  const members = [...new Set([...catalogueRows().map((row) => row.ref.member), ...EXTRA_MEMBERS])].sort()
  const registered = new Set(catalogueRows().map(rowKey))
  const view: Record<string, Record<string, unknown>> = {}
  for (const owner of owners) {
    const family = builtinRef(`lib:es/${owner}#prototype.x`)?.family
    for (const placement of PLACEMENTS) {
      const factsOf = (member: string): BuiltinFacts =>
        builtinRow({ owner, member, placement, ...(family !== undefined ? { family } : {}), spelledOwner: owner, readonlyView: false }).facts
      const fallback = text(factsOf("__unlisted_member__"))
      const entry: Record<string, unknown> = { "*": JSON.parse(fallback) }
      for (const member of members) {
        // A registered row is pinned in `rows`; a constructor is probed as `constructor` only (the member a `new` reaches).
        if (registered.has(`${owner}#${placement}#${member}`)) continue
        if (placement === "constructor" && member !== "constructor") continue
        const facts = text(factsOf(member))
        if (facts !== fallback) entry[member] = JSON.parse(facts)
      }
      view[`${owner}#${placement}`] = entry
    }
  }
  return view
}

function goldenDocument(): string {
  const rows = [...catalogueRows()].sort((a, b) => (rowKey(a) < rowKey(b) ? -1 : rowKey(a) > rowKey(b) ? 1 : 0))
  const lines: string[] = []
  lines.push("{")
  lines.push(`  "owners": ${text(catalogueOwners())},`)
  lines.push(`  "constants": ${text(builtinConstants().map((c) => ({ ...c, value: String(c.value) })))},`)
  lines.push(`  "rows": {`)
  lines.push(rows.map((row) => `    ${JSON.stringify(rowKey(row))}: ${text(row)}`).join(",\n"))
  lines.push("  },")
  lines.push(`  "probes": {`)
  const probes = probeView()
  lines.push(
    Object.keys(probes)
      .map((key) => `    ${JSON.stringify(key)}: {\n${Object.entries(probes[key]!).map(([member, facts]) => `      ${JSON.stringify(member)}: ${text(facts)}`).join(",\n")}\n    }`)
      .join(",\n"),
  )
  lines.push("  }")
  lines.push("}")
  return `${lines.join("\n")}\n`
}

describe("the catalogue's classification is the committed golden (T-P2-63)", () => {
  const actual = goldenDocument()
  if (process.env.TSL_UPDATE_CATALOGUE_GOLDEN === "1") {
    mkdirSync(path.dirname(GOLDEN), { recursive: true })
    writeFileSync(GOLDEN, actual, "utf8")
  }
  const expected = existsSync(GOLDEN) ? (JSON.parse(readFileSync(GOLDEN, "utf8")) as { owners: unknown; constants: unknown; rows: Record<string, unknown>; probes: Record<string, Record<string, unknown>> }) : undefined
  const got = JSON.parse(actual) as NonNullable<typeof expected>

  it("the golden exists and the document is byte-stable", () => {
    expect(expected).toBeDefined()
    expect(goldenDocument()).toBe(actual)
  })

  it("lists the same rows, and every row answers its golden facts, forms and ECMA-262 clause", () => {
    expect(Object.keys(got.rows)).toEqual(Object.keys(expected!.rows))
    const differing = Object.keys(got.rows).filter((key) => text(got.rows[key]) !== text(expected!.rows[key]))
    expect(differing.map((key) => ({ key, got: got.rows[key], expected: expected!.rows[key] }))).toEqual([])
  })

  it("the conservative decision tree answers its golden facts for every probed owner, placement and member", () => {
    expect(Object.keys(got.probes)).toEqual(Object.keys(expected!.probes))
    const differing: unknown[] = []
    for (const key of Object.keys(got.probes)) {
      const g = got.probes[key]!
      const e = expected!.probes[key]!
      for (const member of new Set([...Object.keys(g), ...Object.keys(e)])) {
        if (text(g[member] ?? g["*"]) !== text(e[member] ?? e["*"])) differing.push({ key, member, got: g[member] ?? g["*"], expected: e[member] ?? e["*"] })
      }
    }
    expect(differing).toEqual([])
  })

  it("the owner list and the constants are the golden ones", () => {
    expect(got.owners).toEqual(expected!.owners)
    expect(got.constants).toEqual(expected!.constants)
  })
})

describe("catalogue lookups at the public interface (T-P2-63)", () => {
  it("every row cites the ECMA-262 clause or TC39 proposal that defines it, and only rows do", () => {
    const rows = catalogueRows()
    expect(rows.length).toBeGreaterThan(850)
    expect(rows.filter((row) => !/^(ECMA-262 §|TC39 proposal-|TC39 Temporal proposal )/.test(row.spec)).map(rowKey)).toEqual([])
    expect(builtinRow({ owner: "Foo", member: "x", placement: "instance", spelledOwner: "Foo", readonlyView: false }).spec).toBe("(unmodelled)")
    expect(builtinRow({ owner: "Foo", member: "x", placement: "instance", spelledOwner: "Foo", readonlyView: false }).forms).toEqual([])
  })

  it("a row's ref carries the family only when the ref has one", () => {
    expect(builtinRow(builtinRef("lib:es/Int8Array#prototype.fill")!).ref).toEqual({ owner: "Int8Array", member: "fill", placement: "instance", family: "TypedArray" })
    expect(builtinRow(builtinRef("lib:es/Array#prototype.fill")!).ref).toEqual({ owner: "Array", member: "fill", placement: "instance" })
    expect("family" in builtinRow(builtinRef("lib:es/Array#prototype.fill")!).ref).toBe(false)
  })

  it("every catalogued owner is listed once, sorted, under its own spelling, with the members its rows name", () => {
    const owners = catalogueOwners()
    const names = owners.map((o) => o.owner)
    expect(names).toEqual([...names].sort())
    expect(new Set(names).size).toBe(names.length)
    for (const o of owners) expect(o.spelledOwners).toEqual([o.owner])
    // The four sources of an owner: an area row, a mutating-table owner with no area row, a non-retaining owner, Proxy.
    for (const owner of ["Array", "ReadonlyArray", "CallableFunction", "ReadonlyMap", "Proxy", "Math", "JSON"]) expect(names, owner).toContain(owner)
    const members = (owner: string) => owners.find((o) => o.owner === owner)!.members
    expect(members("CallableFunction")).toEqual([])
    expect([...members("Proxy")].sort()).toEqual(["constructor", "revocable"])
    expect(members("Math")).toContain("max")
    expect(members("Array")).toEqual(expect.arrayContaining(["map", "push", "from", "constructor"]))
  })

  it("constants: every id and spelling resolves, and nothing else does", () => {
    for (const constant of builtinConstants()) {
      expect(builtinConstant(constant.id)).toBe(constant)
      for (const spelling of constant.spellings) expect(constantBySpelling(spelling)).toBe(constant)
    }
    expect(builtinConstants().map((c) => c.id)).toEqual(expect.arrayContaining(["lib:es/NaN#value", "lib:es/undefined#value", "lib:es/Math#PI"]))
    expect(builtinConstant("lib:es/Math#TAU")).toBeUndefined()
    expect(constantBySpelling("Math.TAU")).toBeUndefined()
    expect(constantBySpelling("Math.PI")?.value).toBe(Math.PI)
    expect(constantBySpelling("undefined")?.value).toBe("undefined")
    expect(Number.isNaN(constantBySpelling("Number.NaN")?.value)).toBe(true)
  })

  it("libTypeFacts: the element-supplying containers take their element from type argument 0, nothing else does", () => {
    const containers = ["ArrayLike", "Iterable", "IterableIterator", "Iterator", "ArrayIterator", "SetIterator", "ConcatArray", "ReadonlyArray", "Array", "AsyncIterable", "Set", "ReadonlySet", "MapIterator", "Generator"]
    for (const name of containers) expect(libTypeFacts(name), name).toEqual({ elementArg: 0 })
    for (const name of ["Map", "ReadonlyMap", "Promise", "WeakSet", "Record", "", "array"]) expect(libTypeFacts(name), name).toBeUndefined()
  })
})

describe("builtinCallOf: the row of a call and the operand it writes (T-P2-63)", () => {
  const num: TsirType = { k: "num" }
  const arr: TsirType = { k: "array", elem: num, readonly: false }
  const local = (name: string, type: TsirType): TsirExpr => ({ k: "local", name, type }) as TsirExpr
  const xs = local("xs", arr)
  const ys = local("ys", arr)
  const call = (k: "libCall" | "extCall", id: string, receiver: TsirExpr | null, args: readonly TsirExpr[]): TsirExpr =>
    (k === "libCall" ? { k, model: id, form: null, receiver, args, type: num } : { k, ext: id, receiver, args, type: num }) as unknown as TsirExpr

  it("an instance writer writes its receiver, a static writer its first argument, a reader nothing", () => {
    expect(builtinCallOf(call("libCall", "lib:es/Array#prototype.push", xs, [ys]))?.written).toBe(xs)
    expect(builtinCallOf(call("extCall", "x:es/Array#prototype.push", xs, [ys]))?.written).toBe(xs)
    expect(builtinCallOf(call("libCall", "lib:es/ObjectConstructor#freeze", null, [ys, xs]))?.written).toBe(ys)
    expect(builtinCallOf(call("libCall", "lib:es/Array#prototype.map", xs, [ys]))?.written).toBeUndefined()
  })

  it("a writer whose operand the call lacks writes null (no receiver, no argument)", () => {
    expect(builtinCallOf(call("libCall", "lib:es/Array#prototype.push", null, []))?.written).toBeNull()
    expect(builtinCallOf(call("libCall", "lib:es/ObjectConstructor#freeze", null, []))?.written).toBeNull()
  })

  it("returns the parsed ref and its row", () => {
    const found = builtinCallOf(call("libCall", "lib:es/ReadonlyArray#prototype.map", xs, []))!
    expect(found.ref).toEqual(builtinRef("lib:es/ReadonlyArray#prototype.map"))
    expect(found.row).toEqual(builtinRow(found.ref))
  })

  it("is undefined for any other expression and for a non-ES id", () => {
    expect(builtinCallOf(xs)).toBeUndefined()
    expect(builtinCallOf(call("libCall", "pkg:effect/Effect#map", xs, []))).toBeUndefined()
    expect(builtinCallOf(call("extCall", "x:effect/Effect#map", xs, []))).toBeUndefined()
    expect(builtinCallOf({ k: "call", callee: xs, args: [], type: num } as unknown as TsirExpr)).toBeUndefined()
  })
})

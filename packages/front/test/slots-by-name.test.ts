import { describe, expect, it } from "vitest"
import { allFields, unaliased, type TsirExpr, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { landings, partsOf } from "../src/callback-arguments.ts"
import { slotTypes } from "../src/ownership/exact.ts"

/** The slots of a type are found by name (T-P6-535). A search through all of them for each field of a value cost the square of its fields: a literal of 50,000
 * fields took 52 s instead of 9. What is found stays what the search found, in its order. */
type Decls = Parameters<typeof partsOf>[2]
type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>
type Slot = { readonly name: string; readonly type: TsirType }

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
/** A function that takes `n` numbers. */
const fn = (n: number): TsirType => ({ k: "fn", params: Array.from({ length: n }, () => NUM), result: NUM }) as unknown as TsirType
const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
const record = (id: string, fields: readonly unknown[], constants?: readonly unknown[]): RecordDecl => ({ k: "record", id, name: id, fields, exact: false, ...(constants === undefined ? {} : { constants }) }) as unknown as RecordDecl
const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional })
const table = (decls: readonly TsirTypeDecl[]): ReadonlyMap<string, TsirTypeDecl> => new Map(decls.map((decl) => [String(decl.id), decl]))
const resolving = (decls: ReadonlyMap<string, TsirTypeDecl>): Decls => ({ resolve: (id) => decls.get(id) })
const literal = (fields: readonly { readonly name: string; readonly value: TsirExpr }[]): TsirExpr => ({ k: "object", decl: "t:own", fields }) as unknown as TsirExpr
const value = (id: number): TsirExpr => ({ k: "lit", value: id, type: NUM }) as unknown as TsirExpr

/** The search as it was before: every slot is looked at for each field. */
function searched(type: TsirType, decls: Decls): readonly Slot[] {
  const decl = type.k === "ref" ? decls.resolve(type.decl) : undefined
  if (decl?.k === "record") return allFields(decl)
  if (decl?.k === "union") return decl.variants.flatMap((variant) => searched(ref(variant.record), decls))
  if (decl?.k === "typeofUnion") return decl.members.flatMap((member) => searched(unaliased(member, decls), decls))
  return []
}
function searchedParts(expr: Extract<TsirExpr, { readonly k: "object" }>, to: TsirType, decls: Decls) {
  const slots = searched(unaliased(to, decls), decls)
  return slots.length === 0 ? undefined : expr.fields.flatMap((of) => slots.filter((slot) => slot.name === of.name).map((slot) => ({ value: of.value, to: slot.type })))
}

/** Numbers that are the same in each run (mulberry32). */
function random(seed: number): (below: number) => number {
  let state = seed
  return (below) => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % below
  }
}
/** Names that a plain object already has are among them. */
const NAMES = ["a", "b", "c", "d", "constructor", "__proto__", "toString"]

describe("the slots of a type, found by name", () => {
  it("are those of the search through all of them, in its order: 4,000 generated types and literals", () => {
    const next = random(535)
    const some = <A>(most: number, make: (i: number) => A): A[] => Array.from({ length: next(most + 1) }, (_, i) => make(i))
    const name = (): string => NAMES[next(NAMES.length)]!
    const seen = { none: 0, nothing: 0, several: 0, landing: 0 }
    for (let run = 0; run < 4_000; run++) {
      const records = Array.from({ length: 4 }, (_, i) =>
        record(`t:r${i}`, some(5, () => field(name(), fn(next(4)), next(3) === 0)), next(3) === 0 ? some(2, () => ({ name: name(), value: next(9) })) : undefined))
      const anyRecord = (): string => `t:r${next(5)}` // The fifth is declared nowhere.
      const decls = table([
        ...records,
        { k: "union", id: "t:u", name: "u", tagField: "k", variants: some(4, (i) => ({ tag: String(i), record: anyRecord() })) } as unknown as TsirTypeDecl,
        { k: "typeofUnion", id: "t:m", name: "m", members: some(4, () => [ref(anyRecord()), ref("t:u"), STR][next(3)]!) } as unknown as TsirTypeDecl,
      ])
      const at = [...["t:u", "t:m", "t:r0", "t:gone"].map(ref), NUM]
      const expr = literal(some(6, (i) => ({ name: name(), value: value(i) }))) as Extract<TsirExpr, { readonly k: "object" }>
      for (const to of at) {
        const expected = searchedParts(expr, to, resolving(decls))
        const found = partsOf(expr, to, resolving(decls))
        expect(found, `run ${run}`).toEqual(expected)
        if (expected === undefined) seen.none++
        else if (expected.length === 0) seen.nothing++
        else if (new Set(expected.map((part) => part.value)).size < expected.length) seen.several++
        // Two types whose fields are functions: which of them land where, and in which order.
        const from = ref("t:r1")
        const target = searched(to, resolving(decls))
        const pairs = to.k !== "ref" || String(to.decl) === "t:r1" ? [] : searched(from, resolving(decls)).flatMap((source) => target.filter((slot) => slot.name === source.name).map((slot) => [source.type, slot.type] as const))
        const met = new Set<string>()
        const expectedLandings = pairs.flatMap(([a, b]) => {
          const key = JSON.stringify([a, b])
          if (a.k !== "fn" || b.k !== "fn" || a.params.length === b.params.length || met.has(key)) return []
          met.add(key)
          return [[a.params.length, b.params.length]]
        })
        expect(landings(from, to, resolving(decls)).map(({ shown, given }) => [shown, given]), `run ${run}`).toEqual(expectedLandings)
        seen.landing += expectedLandings.length
      }
      const own = slotTypes(ref("t:r0"), decls)
      for (const of of NAMES) {
        const first = records[0]!.fields.find((slot) => slot.name === of)
        expect(own.get(of), `run ${run}`).toEqual(first === undefined ? undefined : first.optional ? { k: "option", some: first.type, none: "undef" } : first.type)
      }
    }
    for (const [kind, times] of Object.entries(seen)) expect(times, kind).toBeGreaterThan(500)
  })

  it("of a union whose members share a name are all of them, each at its own type", () => {
    const decls = resolving(table([
      record("t:one", [field("f", fn(1)), field("g", fn(3))]),
      record("t:two", [field("f", fn(2))]),
      { k: "union", id: "t:u", name: "u", tagField: "k", variants: [{ tag: "1", record: "t:one" }, { tag: "2", record: "t:two" }] } as unknown as TsirTypeDecl,
    ]))
    const [g, f] = [value(1), value(2)]
    expect(partsOf(literal([{ name: "g", value: g }, { name: "f", value: f }, { name: "h", value: value(3) }]), ref("t:u"), decls)).toEqual([{ value: g, to: fn(3) }, { value: f, to: fn(1) }, { value: f, to: fn(2) }])
  })

  /** How often a name is read while `look` goes over a value and a type of `n` fields each. */
  const reads = (n: number, look: (decls: ReadonlyMap<string, TsirTypeDecl>, expr: TsirExpr) => void): number => {
    let count = 0
    const named = (i: number, rest: object) => Object.defineProperty({ ...rest }, "name", { enumerable: true, get: () => (count++, `k${i}`) })
    const all = <A>(make: (i: number) => A): A[] => Array.from({ length: n }, (_, i) => make(i))
    const decls = table([record("t:from", all((i) => named(i, { type: NUM, optional: false }))), record("t:to", all((i) => named(i, { type: STR, optional: false })))])
    const expr = literal(all((i) => named(i, { value: value(i) })) as never)
    look(decls, expr)
    return count
  }
  it.each([
    ["the parts of a literal", (decls: ReadonlyMap<string, TsirTypeDecl>, expr: TsirExpr) => expect(partsOf(expr, ref("t:to"), resolving(decls))!.length).toBeGreaterThan(0)],
    ["the fields of two record types", (decls: ReadonlyMap<string, TsirTypeDecl>) => expect(landings(ref("t:from"), ref("t:to"), resolving(decls))).toEqual([])],
    ["the types of the fields of a record", (decls: ReadonlyMap<string, TsirTypeDecl>) => expect(slotTypes(ref("t:to"), decls).size).toBeGreaterThan(0)],
  ] as const)("cost four times as much for four times as many fields: %s", (_, look) => {
    const few = reads(500, look)
    expect(few).toBeGreaterThanOrEqual(500)
    expect(reads(2_000, look)).toBeLessThan(5 * few)
  })
})

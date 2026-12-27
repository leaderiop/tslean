import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { lackedField, sameType } from "../src/held-types.ts"

/** T-P6-335: two records are compared once, however many paths lead to them. The bound is on the declarations read, never on the time. */

const NUM: TsirType = { k: "num" }
const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
const record = (id: string, ...types: readonly TsirType[]): TsirTypeDecl => ({ k: "record", id: id as never, name: id, fields: types.map((type, i) => ({ name: `f${i}`, type, optional: false })), exact: true })

/** Two chains of `n` records, each of which holds the next of its own twice, the last with a field of the type `ends` gives it. */
const chains = (n: number, ends: readonly [TsirType, TsirType]): ReadonlyMap<string, TsirTypeDecl> =>
  new Map(["a", "b"].flatMap((c, j) => Array.from({ length: n + 1 }, (_, i) => record(`t:${c}${i}`, ...(i === n ? [ends[j]!] : [ref(`t:${c}${i + 1}`), ref(`t:${c}${i + 1}`)])))).map((d) => [String(d.id), d]))

/** `levels` pairs of pairs around `leaf`; the parts of one pair are read a bounded number of times. */
const pairsOf = (levels: number, leaf: TsirType): TsirType =>
  Array.from({ length: levels }).reduce<TsirType>((t) => {
    let reads = 0
    return { k: "tuple", readonly: true, get elems() { if (++reads > 100) throw new Error("one tuple was read more than 100 times"); return [t, t] } }
  }, leaf)
const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })

/** `decls`, and how often the one read most was read. */
function counted(decls: ReadonlyMap<string, TsirTypeDecl>): { readonly decls: ReadonlyMap<string, TsirTypeDecl>; readonly most: () => number } {
  const reads = new Map<string, number>()
  class Counted extends Map<string, TsirTypeDecl> {
    override get(id: string): TsirTypeDecl | undefined {
      const n = (reads.get(id) ?? 0) + 1
      if (n > 1000) throw new Error(`${id} was read more than 1000 times`)
      reads.set(id, n)
      return super.get(id)
    }
  }
  return { decls: new Counted(decls), most: () => Math.max(...reads.values()) }
}

describe("a pair of records is compared once, however many paths lead to it (sameType)", () => {
  it("no declaration is read more often in a chain twice as deep", () => {
    const [short, long] = [5, 10].map((n) => counted(chains(n, [NUM, NUM])))
    expect(sameType(ref("t:a0"), ref("t:b0"), short!.decls)).toBe(true)
    expect(sameType(ref("t:a0"), ref("t:b0"), long!.decls)).toBe(true)
    expect(long!.most()).toBe(short!.most())
  })

  it("a difference at the end of the chains is found, whichever path leads to it", () => {
    expect(sameType(ref("t:a0"), ref("t:b0"), chains(10, [NUM, { k: "str" }]))).toBe(false)
  })

  it("a record met again beside another one is compared with that one", () => {
    const decls = new Map([record("t:a", ref("t:p"), ref("t:p")), record("t:b", ref("t:q"), ref("t:r")), record("t:p", NUM), record("t:q", NUM), record("t:r", { k: "str" })].map((d) => [String(d.id), d]))
    expect(sameType(ref("t:a"), ref("t:b"), decls)).toBe(false)
    expect(sameType(ref("t:b"), ref("t:a"), decls)).toBe(false)
  })

  it("a pair of tuples is compared once too, and one met again beside another one with that one (T-P6-382)", () => {
    const decls = new Map([record("t:p", NUM), record("t:q", NUM), record("t:r", { k: "str" })].map((d) => [String(d.id), d]))
    const same = (a: TsirType, b: TsirType): boolean => sameType(a, b, decls)
    expect(same(pairsOf(20, ref("t:p")), pairsOf(20, ref("t:q")))).toBe(true)
    expect(same(pairsOf(20, ref("t:p")), pairsOf(20, ref("t:r")))).toBe(false)
    const [p, q, r] = ["t:p", "t:q", "t:r"].map((id) => tuple(ref(id), NUM)) as [TsirType, TsirType, TsirType]
    expect([same(tuple(p, p), tuple(q, q)), same(tuple(p, p), tuple(q, r)), same(tuple(q, r), tuple(p, p))]).toEqual([true, false, false])
  })

  it("recursive records are compared where they were first met", () => {
    const decls = (last: TsirType): ReadonlyMap<string, TsirTypeDecl> => new Map([record("t:a", ref("t:a"), NUM), record("t:b", ref("t:b"), last)].map((d) => [String(d.id), d]))
    expect(sameType(ref("t:a"), ref("t:b"), decls(NUM))).toBe(true)
    expect(sameType(ref("t:a"), ref("t:b"), decls({ k: "str" }))).toBe(false)
  })
})

describe("a constant of the record a value is held at is there (lackedField)", () => {
  it("a claim that has the constant as a field lacks nothing, and one of another constant does", () => {
    const [str, ref] = [{ k: "str" } as TsirType, (id: string) => ({ k: "ref", decl: id }) as unknown as TsirType]
    const record = (id: string, constants: readonly string[], ...fields: string[]) => ({ k: "record", id, name: id, exact: true, fields: fields.map((name) => ({ name, type: str, optional: false })), constants: constants.map((name) => ({ name, value: "a" })) }) as unknown as TsirTypeDecl
    const decls = new Map([record("Held", ["k"], "s"), record("Says", [], "k", "s"), record("More", ["k", "z"], "s")].map((d) => [d.id as string, d]))
    const texts = { k: "map", key: str, value: str, plain: true } as unknown as TsirType
    expect(lackedField(ref("Says"), ref("Held"), texts, decls)).toBeUndefined()
    expect(lackedField(ref("More"), ref("Held"), texts, decls)).toMatchObject({ name: "z" })
  })
})

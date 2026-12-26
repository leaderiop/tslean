import { describe, expect, it } from "vitest"
import { UNKNOWN_TYPE, type DeclTable, type SourceSpan, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { unknownUseRefusal } from "../src/lower/unknown-uses.ts"
import { holdsUnknown } from "../src/unknown-holders.ts"

/** T-P6-348: whether a type holds an `unknown` value, and whether it may be passed through, are found by reading each
 * declaration a bounded number of times, however many paths lead to it. The bound is on the declarations read, never on the
 * time: a syntax tree has these shapes, and one path per read was exponential in its depth. */

const NUM: TsirType = { k: "num" }
const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as never })
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const record = (id: string, ...types: TsirType[]): TsirTypeDecl => ({ k: "record", id: id as never, name: id, fields: types.map((type, i) => ({ name: `f${i}`, type, optional: false })), exact: true })
const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id as never, name: id, target })
const union = (id: string, records: readonly string[]): TsirTypeDecl => ({ k: "union", id: id as never, name: id, tagField: "k", variants: records.map((r, i) => ({ tag: `v${i}`, record: r as never })) })
const SPAN: SourceSpan = { file: "input.ts", line: 1, col: 1, endLine: 1, endCol: 2 } as SourceSpan

const DEPTH = 10
const levels = Array.from({ length: DEPTH }, (_, i) => i)

/** A chain of `DEPTH` levels, each of which mentions the next twice, the last being `end`. */
const chain = (level: (id: string, next: TsirType) => readonly TsirTypeDecl[], end: TsirTypeDecl): readonly TsirTypeDecl[] =>
  [...levels.flatMap((i) => level(`t:${i}`, ref(i + 1 === DEPTH ? end.id : `t:${i + 1}`))), end]

/** The chain of the task: unions of 4 variants, each with two fields of the next union. */
const unions = (id: string, next: TsirType): readonly TsirTypeDecl[] => [
  ...[0, 1, 2, 3].map((v) => record(`${id}.${v}`, NUM, option(next), option(next))),
  union(id, [0, 1, 2, 3].map((v) => `${id}.${v}`)),
]
const PLAIN = record("t:end", NUM)
const HOLDER = record("t:end", UNKNOWN_TYPE)
const SET_OF_UNKNOWN = record("t:end", { k: "set", elem: UNKNOWN_TYPE })

const CHAINS: readonly (readonly [string, (id: string, next: TsirType) => readonly TsirTypeDecl[]])[] = [
  ["tagged unions", unions],
  ["records", (id, next) => [record(id, next, next, next, next)]],
  ["aliases of a tuple", (id, next) => [alias(id, { k: "tuple", elems: [next, next, next, next], readonly: true })]],
  ["function types", (id, next) => [record(id, { k: "fn", params: [next, next], result: next, throws: null }, next)]],
  ["maps", (id, next) => [record(id, { k: "map", key: NUM, value: next }, { k: "map", key: NUM, value: next }, next, next)]],
  // Positions that must hold none: only the search for an `unknown` value goes through them.
  ["map keys", (id, next) => [record(id, { k: "map", key: next, value: next }, { k: "map", key: next, value: next })]],
  ["sets", (id, next) => [record(id, { k: "set", elem: next }, { k: "set", elem: next }, { k: "set", elem: next }, next)]],
  ["function types that throw", (id, next) => [record(id, { k: "fn", params: [next, next], result: next, throws: next }, next)]],
  ["library types", (id, next) => [record(id, { k: "lib", model: "lib:es/Promise" as never, args: [next, next] }, next, next)]],
]

/** The table of `decls` and how often it was asked for each. */
function counted(decls: readonly TsirTypeDecl[]): { readonly table: DeclTable; readonly most: () => number } {
  const byId = new Map(decls.map((d) => [d.id as string, d]))
  const reads = new Map<string, number>()
  return {
    table: {
      resolve: (id) => {
        const n = (reads.get(id) ?? 0) + 1
        // Stops a walk that reads once per path before it takes hours.
        if (n > 1000) throw new Error(`${id} was read more than 1000 times`)
        reads.set(id, n)
        return byId.get(id)
      },
    },
    most: () => Math.max(...reads.values()),
  }
}

const parameter = (type: TsirType, table: DeclTable): string | undefined =>
  unknownUseRefusal([{ id: "x", name: "x", type } as never], [], null, SPAN, table)?.reason

describe("a declaration is read once, however many paths lead to it (T-P6-348)", () => {
  describe.each(CHAINS)("a chain of %s", (_, level) => {
    it("the search for an `unknown` value reads each declaration once", () => {
      for (const [end, held] of [[PLAIN, false], [HOLDER, true]] as const) {
        const { table, most } = counted(chain(level, end))
        expect(holdsUnknown(ref("t:0"), table)).toBe(held)
        expect(most()).toBe(1)
      }
    })

    it("the judgement of a parameter reads each declaration at most twice: once for its shape, once for a position that must hold none", () => {
      for (const end of [PLAIN, HOLDER, SET_OF_UNKNOWN]) {
        const { table, most } = counted(chain(level, end))
        parameter(ref("t:0"), table)
        expect(most()).toBeLessThanOrEqual(2)
      }
    })
  })

  it("unions that refer to each other in a ring are read once too", () => {
    const at = (i: number): TsirType => option(ref(`t:${i % DEPTH}`))
    const ring = levels.flatMap((i) => [...[0, 1, 2, 3].map((v) => record(`t:${i}.${v}`, at(i + 1), at(i + 2))), union(`t:${i}`, [0, 1, 2, 3].map((v) => `t:${i}.${v}`))])
    const search = counted(ring)
    expect(holdsUnknown(ref("t:0"), search.table)).toBe(false)
    expect(search.most()).toBe(1)
    const judged = counted(ring)
    expect(parameter(ref("t:0"), judged.table)).toBeUndefined()
    expect(judged.most()).toBe(1)
  })
})

describe("what a parameter may hold is unchanged by a declaration met before (T-P6-348)", () => {
  const LIB = (arg: TsirType): TsirType => ({ k: "lib", model: "lib:es/Promise" as never, args: [arg] })
  const table = (...decls: TsirTypeDecl[]): DeclTable => new Map([record("t:H", UNKNOWN_TYPE), record("t:P", NUM), ...decls].map((d) => [d.id as string, d]))
  const H = ref("t:H")
  const P = ref("t:P")
  const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
  const fn = (param: TsirType, result: TsirType, throws: TsirType | null): TsirType => ({ k: "fn", params: [param], result, throws })
  const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })

  it.each<readonly [string, TsirType, boolean]>([
    // A holder admitted at one position is met again where nothing may hold an `unknown` value.
    ["a holder, then a set of it", tuple(H, { k: "set", elem: H }), false],
    ["a holder, then a map keyed by it", tuple(H, map(H, NUM)), false],
    ["a holder, then a library type of it", tuple(H, LIB(H)), false],
    ["a holder, then a function that throws it", tuple(H, fn(NUM, NUM, H)), false],
    ["a holder, then a function that takes it and throws", tuple(H, fn(H, NUM, P)), false],
    ["a holder, then a function that answers it and throws", tuple(H, fn(NUM, H, P)), false],
    // The other way round, and the positions that admit it.
    ["a set of a holder, then the holder", tuple({ k: "set", elem: H }, H), false],
    ["a holder twice", tuple(H, H), true],
    ["a holder, then a map of it", tuple(H, map(NUM, H)), true],
    ["a holder, then a function of it", tuple(H, fn(H, H, null)), true],
    // One that holds none is admitted everywhere, and says nothing of the next one.
    ["a set of a plain record, then a holder", tuple({ k: "set", elem: P }, H), true],
    ["a set of a plain record, then a set of a holder", tuple({ k: "set", elem: P }, { k: "set", elem: H }), false],
    ["a plain record at every position", tuple(P, { k: "set", elem: P }, map(P, P), LIB(P), fn(P, P, P), fn(P, P, null)), true],
  ])("%s", (_, type, admitted) => {
    expect(parameter(type, table()) === undefined).toBe(admitted)
  })

  // A shape that is not admitted is found at every position a passthrough shape may have, and a holder is admitted there.
  it.each<readonly [string, (inner: TsirType) => TsirType]>([
    ["an element of a list", (t) => ({ k: "array", elem: t, readonly: true })],
    ["the payload of an option", option],
    ["a member of a tuple that is not the first", (t) => tuple(NUM, t)],
    ["a parameter of a function", (t) => fn(t, NUM, null)],
    ["the result of a function", (t) => fn(NUM, t, null)],
    ["a value of a map", (t) => map(NUM, t)],
    ["a field of a record", () => ref("t:record")],
    ["the target of an alias", () => ref("t:alias")],
    ["a variant of a union that is not the first", () => ref("t:union")],
    ["a member of a typeof-union", () => ref("t:typeof")],
  ])("%s", (_, at) => {
    const around = (inner: TsirType): DeclTable =>
      table(record("t:record", NUM, inner), alias("t:alias", inner), union("t:union", ["t:P", "t:record"]), { k: "typeofUnion", id: "t:typeof" as never, name: "T", members: [NUM, inner] })
    const refused: TsirType = { k: "set", elem: H }
    expect(parameter(at(H), around(H))).toBeUndefined()
    expect(parameter(at(refused), around(refused))).toBeDefined()
    for (const inner of [H, refused]) expect(holdsUnknown(at(inner), around(inner))).toBe(true)
  })

  it("a recursive holder is admitted, and one with a set of itself is not", () => {
    expect(parameter(ref("t:R"), table(record("t:R", option(ref("t:R")), UNKNOWN_TYPE)))).toBeUndefined()
    expect(parameter(ref("t:R"), table(record("t:R", { k: "array", elem: ref("t:R"), readonly: true }, { k: "set", elem: ref("t:R") }, UNKNOWN_TYPE)))).toBe("the parameter `x` holds an `unknown` value inside a ref type")
  })

  it("a declaration that holds none is admitted whatever its kind, an id the table does not resolve too", () => {
    const decls = table({ k: "enum", id: "t:E" as never, name: "E", members: ["A", "B"] }, { k: "typeofUnion", id: "t:T" as never, name: "T", members: [{ k: "str" }, NUM] })
    for (const id of ["t:E", "t:T", "t:Missing"]) expect(parameter(ref(id), decls), id).toBeUndefined()
  })
})

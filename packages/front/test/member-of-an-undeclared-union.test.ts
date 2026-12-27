import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extracted, signatures } from "./support/extracted-types.ts"

/** T-P6-279: the type alone decides the record of an object type: no union does, of its module or of another file. The record leaves out
 * each constant of the type (a required property of one string or boolean), and the module says it (EL-COMP-018). The emitted Lean is compared with Node in `packages/translate/test/member-of-an-undeclared-union.test.ts`. */

const plain = (id: string): string => id.slice(id.indexOf("#") + 1).replace(/-[0-9a-f]{12}$/, "")

/** The ids of the types of a module's signatures: one type, one id. */
const ids = (module: TsirModule, name: string): readonly string[] => {
  const f = module.functions.find((one) => one.name === name)!
  return [...f.params.map((p) => p.type), f.result].flatMap((t) => (t.k === "ref" ? [t.decl] : []))
}

const permutations = <T,>(xs: readonly T[]): readonly (readonly T[])[] =>
  xs.length === 0 ? [[]] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]))

const A = 'type A = { readonly k: "a"; readonly n: number }'
const OF = "export function of(x: A): A { return x }"

/** One place of the union `A | { k: "b" }` in a function, a constant or an expression: its module declares no alias of it. */
const PLACES: Readonly<Record<string, string>> = {
  result: 'export function make(x: A): A | { readonly k: "b" } { return x }',
  parameter: 'export function take(x: { readonly k: "b" } | A): string { return x.k }',
  constant: 'export const held: A | { readonly k: "b" } = { k: "b" }',
  body: 'export function body(x: A): string { const u: A | { readonly k: "b" } = x; return u.k }',
  list: 'export function list(x: A): readonly (A | { readonly k: "b" })[] { return [x] }',
  nil: 'export function nil(x: A): A | { readonly k: "b" } | undefined { return x }',
  field: 'export function field(x: A): { readonly u: A | { readonly k: "b" } } { return { u: x } }',
  "no annotation": 'export function join(x: A, n: number) { if (n > 1) return x; return { k: "b" } as const }',
  "list literal": 'export function els(x: A): number { return [x, { k: "b" as const }].length }',
  "call that gives a list": 'export function values(x: A): number { return Object.values({ p: x, q: { k: "b" as const } }).length }',
  "`??`": 'export function or(x: { readonly a?: A }): string { return (x.a ?? { k: "b" as const }).k }',
  "`||`": 'export function or(x: { readonly a?: A }): string { return (x.a || { k: "b" as const }).k }',
  "field of a union": 'type Of = { readonly t: "x"; readonly u: A } | { readonly t: "y"; readonly u: { readonly k: "b" } }\nexport function field(x: Of["u"]): string { return x.k }',
  conditional: 'export const arrow = (x: A, n: number): string => (n > 1 ? x : ({ k: "b" } as const)).k',
}

describe("the record of a member of a union that no alias of its module declares (T-P6-279)", () => {
  it.each(Object.entries(PLACES))("a union at a %s: one record before it and after it, in every order", async (_place, union) => {
    const orders = permutations([A, OF, union, "export function again(x: A): A { return x }"])
    const modules = await extracted(Object.fromEntries(orders.map((order, i) => [`m${i}`, order])))
    for (const [name, module] of modules) {
      expect(signatures(module), name).toMatchObject({ of: 'k="a"{n: num} -> k="a"{n: num}', again: 'k="a"{n: num} -> k="a"{n: num}' })
      const records = new Set([...ids(module, "of"), ...ids(module, "again")])
      expect(records.size, name).toBe(1)
      // The union has that record, so no other declaration says its tag.
      expect(module.types.filter((t) => t.k === "union" && t.variants.some((v) => records.has(v.record))).map((t) => (t.k === "union" ? t.variants.length : 0)), name).toEqual([2])
    }
  }, 60000)

  it("a type is at one record in every module, whichever of them have the union", async () => {
    const modules = await extracted({
      types: [`export ${A}`, 'export interface I { readonly k: "i"; readonly n: number }', "export function part(x: A): A { return x }", "export function named(x: I): I { return x }"],
      union: ['import type { A, I } from "./types.ts"', "export type U = A | I", "export function all(x: U): U { return x }"],
      user: ['import type { A, I } from "./types.ts"', "export function part(x: A): A { return x }", "export function named(x: I): I { return x }"],
      other: ['import type { A } from "./types.ts"', 'export function mine(x: A): A | { readonly k: "mine" } { return x }', "export function part(x: A): A { return x }"],
    })
    const part = 'k="a"{n: num} -> k="a"{n: num}'
    // An interface has a record of its own everywhere, with the tag.
    const named = '{k: "i"; n: num} -> {k: "i"; n: num}'
    expect(signatures(modules.get("types")!)).toEqual({ part, named })
    expect(signatures(modules.get("user")!)).toEqual({ part, named })
    expect(signatures(modules.get("other")!)).toMatchObject({ part })
    expect(modules.get("user")!.types.filter((t) => t.k === "union")).toEqual([])
  })

  it("a union that a declaration file or a library declares, and one that an expression has inside another type, change nothing", async () => {
    const part = 'k="a"{n: num} -> k="a"{n: num}'
    const modules = await extracted({
      "lib.d": [`export ${A}`, 'export type U = A | { readonly k: "b" }', "export interface Held { readonly u: A | { readonly k: \"c\" } }", 'export type C = { readonly k: "c" }'],
      named: ['import type { A, U } from "./lib.d.ts"', "export function part(x: A): A { return x }", "export function all(x: U): U { return x }"],
      field: ['import type { C, Held } from "./lib.d.ts"', "export function part(x: C): C { return x }", "export function all(x: Held): Held { return x }"],
    })
    expect(signatures(modules.get("named")!)).toMatchObject({ part })
    expect(signatures(modules.get("field")!)).toMatchObject({ part: 'k="c"{} -> k="c"{}' })
    const library = await extracted({
      "node_modules/lib/package.json": ['{ "name": "lib", "version": "1.0.0", "types": "./index.d.ts" }'],
      "node_modules/lib/index.d": [`export ${A}`, 'export type U = A | { readonly k: "b" }'],
      m: ['import type { A, U } from "lib"', "export function part(x: A): A { return x }", "export function all(x: U): U { return x }"],
    })
    expect(signatures(library.get("m")!)).toMatchObject({ part })
    const inferred = await extracted({
      m: [A, "export function part(x: A): A { return x }", 'export const list = (x: A, n: number) => (n > 9 ? undefined : [n > 1 ? x : { k: "b" as const }])'],
    })
    expect(signatures(inferred.get("m")!)).toMatchObject({ part })
  })

  it("an interface with the fields of a member does not take it, declared before it or after", async () => {
    const I = 'export interface I { readonly k: "a"; readonly n: number }'
    const U = 'export function make(x: A): A | { readonly k: "b" } { return x }'
    const named = "export function named(x: I): I { return x }"
    const modules = await extracted({ before: [I, A, OF, U, named], after: [A, OF, U, named, I], alone: [`export ${A}`, I, OF, named] })
    for (const [name, module] of modules) {
      expect(signatures(module), name).toMatchObject({ of: 'k="a"{n: num} -> k="a"{n: num}', named: '{k: "a"; n: num} -> {k: "a"; n: num}' })
    }
  })

  it("an interface that is a member of a union is its own record, with the tag, wherever it is", async () => {
    const I = 'export interface I { readonly k: "i"; readonly n: number }'
    const named = "export function named(x: I): I { return x }"
    const [U, part] = ['export type U = I | { readonly k: "b" }', "export function part(x: U): number { return x.k === 'i' ? x.n : 0 }"]
    const modules = await extracted({ before: [I, U, named, part], after: [U, part, I, named], merged: [U, 'export interface I { readonly k: "i" }', "export interface I { readonly n: number }", named], alone: [I, named], user: ['import type { I } from "./after.ts"', named, 'export type V = I | { readonly k: "c" }'] })
    for (const [name, module] of modules) {
      expect(signatures(module), name).toMatchObject({ named: '{k: "i"; n: num} -> {k: "i"; n: num}' })
      // A module that imports it names the record by its fields, the tag among them.
      expect(ids(module, "named").map(plain), name).toEqual(name === "user" ? ["RecordKN", "RecordKN"] : ["I", "I"])
    }
  })

  it("a member leaves out every constant, also in a module that declares another union of it", async () => {
    const M = "export type M = { readonly c: 'm'; readonly kind: 'm'; readonly n: number }"
    const inPlace = "export function same(x: { readonly c: 'm'; readonly kind: 'm'; readonly n: number }): number { return x.n }"
    const modules = await extracted({
      types: [M, "export type ByC = M | { readonly c: 'z' }", "export function part(x: M): number { return x.n }", inPlace, "export function whole(x: ByC): ByC { return x }"],
      user: ['import type { M } from "./types.ts"', "export function byKind(x: M): M | { readonly kind: 'k' } { return x }", "export function part(x: M): number { return x.n }", inPlace],
    })
    const record = 'c="m"&kind="m"{n: num} -> num'
    expect(signatures(modules.get("types")!)).toMatchObject({ part: record, same: record })
    expect(signatures(modules.get("user")!)).toMatchObject({ part: record, same: record })
  })

  it("neither the union the source writes nor some of its variants that an expression has choose a property", async () => {
    const modules = await extracted({
      types: ["export type One = { readonly code: '1'; readonly kind: '2'; readonly n: number }", "export type Two = { readonly code: '2'; readonly kind: '1' }", "export type Codes = One | Two | { readonly code: '3'; readonly kind: '1' }", "export function part(x: One): number { return x.n }"],
      user: ['import type { One, Two } from "./types.ts"', "export function join(x: One, y: Two, n: number): string { return (n > 1 ? x : y).code }"],
    })
    expect(signatures(modules.get("types")!)).toMatchObject({ part: 'code="1"&kind="2"{n: num} -> num' })
    expect(signatures(modules.get("user")!)).toEqual({ join: 'code="1"&kind="2"{n: num},code="2"&kind="1"{},num -> str' })
  })

  it("a type of any other tag or property leaves its constants out too, an instantiation as well; an optional one is a field", async () => {
    const modules = await extracted({
      m: [
        "type Box<T> = { readonly k: 'box'; readonly v: T }",
        "export function either(x: Box<number>): Box<number> | { readonly k: 'none' } { return x }",
        "export function text(x: Box<string>): Box<string> { return x }",
        "export function mutable(x: { k: 'box'; v: number[] }): number { return x.v.length }",
        "export function otherTag(x: { readonly k: 'bag'; readonly v: number }): number { return x.v }",
        "export function more(x: { readonly k: 'box'; readonly v: number; readonly w: number }): number { return x.w }",
        "export function optional(x: { readonly k?: 'box'; readonly v: number }): number { return x.v }",
        "export function alone(x: { readonly k: 'alone'; readonly v: number } | undefined): number { return x === undefined ? 0 : x.v }",
      ],
    })
    expect(signatures(modules.get("m")!)).toEqual({
      either: 'k="box"{v: num} -> k="box"{v: num} | k="none"{}',
      text: 'k="box"{v: str} -> k="box"{v: str}',
      mutable: 'k="box"{v: num[]} -> num',
      otherTag: 'k="bag"{v: num} -> num',
      more: 'k="box"{v: num; w: num} -> num',
      optional: '{k: "box"; v: num} -> num',
      alone: 'k="alone"{v: num}? -> num',
    })
  })

  it("a member of unions told apart by different properties leaves each out", async () => {
    const both = "{ readonly c: 'm'; readonly kind: 'm'; readonly n: number }"
    const other = "export function byC(x: M): M | { readonly c: 'z' } { return x }"
    const kind = "export function byKind(x: M): { readonly kind: 'k' } | M { return x }"
    const later = "export function byY(x: N): N | { readonly y: 'y' } { return x }"
    const first = "export function byB(x: N): { readonly b: 'b' } | N { return x }"
    for (const functions of [[other, kind, later, first], [first, later, kind, other]]) {
      const module = (await extracted({ m: [`type M = ${both}`, "type N = { readonly y: 'n'; readonly b: 'n' }", ...functions, "export function of(x: M, y: N): number { return x.n }"] })).get("m")!
      expect(signatures(module)["of"]).toBe('c="m"&kind="m"{n: num},b="n"&y="n"{} -> num')
    }
  })

  it("a file that nothing imports changes no declaration of another file", async () => {
    const a = [
      `export ${A}`,
      "export type Two = { readonly c: 'm'; readonly ok: true; readonly n: number }",
      "export function of(x: A, y: Two): A { return y.ok ? x : { k: 'a', n: y.n } }",
      "export function added(x: A): number { return { ...x, w: 1 }.w }",
    ]
    const z = [
      'export type Z = { readonly k: "a"; readonly n: number } | { readonly k: "b" }',
      "export type ByOk = { readonly c: 'm'; readonly ok: true; readonly n: number } | { readonly ok: false }",
      "export function z(x: Z, y: ByOk): boolean { return x.k === 'a' && y.ok }",
    ]
    const [alone, beside, before] = [await extracted({ a }), await extracted({ a, z }), await extracted({ z, a })]
    for (const modules of [beside, before]) expect(modules.get("a")).toEqual(alone.get("a"))
  })

  it("a number, a nil and one of two literals are fields, as is what may be absent; a boolean, a member of an enum of texts and a `const` are constants", async () => {
    const modules = await extracted({
      m: [
        'enum E { X = "x", Y = "y" }',
        'const held = "h" as const',
        "export function number(x: { readonly z: 0; readonly k: 'a' }): number { return 1 / x.z }",
        "export function nil(x: { readonly z: null; readonly u: undefined; readonly k: 'a' }): boolean { return x.z === null }",
        "export function either(x: { readonly z: 'p' | 'q'; readonly k: 'a' }): string { return x.z }",
        "export function absent(x: { readonly z?: 'p'; readonly k: 'a' }): boolean { return x.z === 'p' }",
        "export function truth(x: { readonly z: false; readonly k: 'a' }): boolean { return x.z }",
        "export function member(x: { readonly z: E.X; readonly k: 'a' }): string { return x.z }",
        "export function named(x: { readonly z: typeof held; readonly k: 'a' }): string { return x.z }",
      ],
    })
    expect(signatures(modules.get("m")!)).toEqual({
      number: 'k="a"{z: 0} -> num',
      nil: 'k="a"{z: null; u: undef} -> bool',
      either: 'k="a"{z: ref} -> str',
      absent: 'k="a"{z: "p"} -> bool',
      truth: 'k="a"&z=false{} -> bool',
      member: 'k="a"&z="x"{} -> str',
      named: 'k="a"&z="h"{} -> str',
    })
  })
})

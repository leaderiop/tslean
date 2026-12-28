// T-P6-185: an object literal at a string-keyed plain object is the map of its entries. The `kept` functions hold a literal
// that stays a record: the enclosing value is typed by the literal, not by the `Record` it is only checked against.

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type Table = Readonly<Record<string, number>>
export interface Holder {
  readonly id: number
  readonly m: Readonly<Record<string, number>>
}
export interface Opt {
  readonly m?: Record<string, number>
}
export interface Dst {
  readonly a: number
  readonly note?: string
}
export type Tree = { readonly [k: string]: number }

export const lit = (n: number): Record<string, number> => ({ k: n })
const K = "k2"
export const constKey = (n: number): Record<string, number> => ({ z: 1, [K]: n })
export const empty = (n: number): Record<string, number> => (n > 0 ? {} : { k: n })
export const emptyAlone = (): Record<string, number> => ({})
export const order = (n: number): Record<string, number> => ({ b: n, 2: 1, a: 3, "10": 4, "01": 5, 1: 6 })
export const signature = (n: number): Tree => ({ b: n, a: 1 })
export const alias = (n: number): Table => ({ b: n, a: 1 })
export const shorthand = (k: number): Record<string, number> => ({ k })
export const proto = (n: number): Record<string, number> => ({ ["__proto__"]: n, constructor: 1, toString: 2 })
export const variant = (n: number): Record<string, U> => ({ k: { _tag: "A", a: n }, l: { _tag: "B", b: "bee" } })
export const wider = (n: number): Record<string, Dst> => ({ k: { a: n }, l: { a: 1, note: "x" } })
export const nils = (n: number): Record<string, number | undefined> => ({ k: undefined, l: n })
export const nulls = (n: number): Record<string, number | null> => ({ k: null, l: n })
export const both = (n: number): Record<string, number | null | undefined> => ({ k: null, l: n, m: undefined })
export const nested = (n: number): Record<string, Record<string, number>> => ({ k: { b: n, a: 1 }, l: {} })
export const lists = (n: number): Record<string, readonly number[]> => ({ k: [n], l: [] })
export const optional = (n: number): Record<string, number> | undefined => (n > 0 ? { k: n } : undefined)
export const optionalOne = (n: number): Record<string, number> | undefined => ({ k: n })
export const nullable = (n: number): Record<string, number> | null | undefined => ({ k: n })
export const satisfied = (n: number): Record<string, number> => ({ k: n }) satisfies Record<string, number>
export const cast = (n: number): Record<string, number> => ({ k: n }) as Record<string, number>
export const field = (n: number): Holder => ({ id: 1, m: { k: n } })
export const fieldEmpty = (n: number): Holder => ({ id: n, m: {} })
export const optionalField = (n: number): Opt => ({ m: { k: n } })
export const element = (n: number): readonly Record<string, number>[] => [{ k: n }, { l: 1 }]
export const elementEmpty = (n: number): readonly Record<string, number>[] => [{ k: n }, {}]
export const elementOne = (n: number): readonly Record<string, number>[] => [{ k: n }]
export const tuple = (n: number): readonly [Record<string, number>, number] => [{ k: n }, 1]
export const branches = (n: number): Record<string, number> => (n > 0 ? { k: n } : { l: n })
export const sameBranches = (n: number): Record<string, number> => (n > 0 ? { k: n } : { k: 1 })
export const readTable = (n: number): number => TABLE.k! + n
export const TABLE: Readonly<Record<string, number>> = { k: 1, "0": 4 }
export const US: Readonly<Record<string, U>> = { k: { _tag: "A", a: 1 } }
export const readUnion = (k: string): string => US[k]?._tag ?? "none"
const dflt = (o: Record<string, number> = {}): Record<string, number> => o
export const defaulted = (): Record<string, number> => dflt()
export const nullish = (o: Record<string, number> | undefined): Record<string, number> => o ?? {}
export const nullishLit = (o: Record<string, number> | undefined): Record<string, number> => o ?? { k: 1 }
export const orLit = (o: Record<string, number> | undefined): Record<string, number> => o || { a: 1 }
export const pairs = (n: number): readonly (readonly [string, Record<string, number>])[] => [["a", { k: n }], ["b", {}]]
const OPS: Readonly<Record<string, (a: number, b: number) => number>> = { add: (a, b) => a + b, neg: (a) => -a }
export const added = (): number => {
  const f = OPS["add"]
  return f === undefined ? 0 : f(3, 1)
}
export const negated = (): number => {
  const f = OPS["neg"]
  return f === undefined ? 0 : f(3, 1)
}
const sizeOf = (o: Record<string, number>): number => Object.entries(o).length
export const argument = (n: number): number => sizeOf({ k: n, l: 1 })
export function annotated(n: number): number {
  const m: Record<string, number> = { k: n, l: 1 }
  return Object.entries(m).length + (m.k ?? 0)
}
export function assigned(n: number): Record<string, number> {
  let m: Record<string, number> = {}
  if (n > 0) m = { k: n }
  return m
}
export function throwsInOrder(n: number): Record<string, number> {
  const f = (x: number): number => {
    if (x < 0) throw new Error("neg")
    return x
  }
  return { a: f(n), b: f(-1 - n) }
}
export const lambda = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => ({ k: x })
  return f(n)
}
export const lambdaBlock = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => {
    return { k: x }
  }
  return f(n)
}
export const mappedAnnotated = (ns: readonly number[]): readonly Record<string, number>[] => ns.map((x): Record<string, number> => ({ k: x }))
export const unknowns = (n: number): Record<string, unknown> => ({ k: n, s: "x" })
export const fns = (n: number): number => {
  const m: Record<string, (x: number) => number> = { inc: (x) => x + 1, dec: (x) => x - 1 }
  const f = m["inc"]
  return f === undefined ? -100 : f(n)
}
export type Shape = { readonly _tag: "P"; readonly m: Record<string, number> } | { readonly _tag: "Q"; readonly q: Holder | undefined }
export const inVariant = (n: number): Shape => ({ _tag: "P", m: { k: n } })
export const inVariantDeep = (n: number): Shape => (n > 0 ? { _tag: "Q", q: { id: n, m: { k: n } } } : { _tag: "P", m: {} })
export const deep = (n: number): Record<string, readonly Holder[]> => ({ k: [{ id: n, m: { b: 1, a: n } }, { id: 2, m: {} }] })
export const optionalHolder = (n: number): Holder | undefined => (n > 0 ? { id: 1, m: { k: n } } : undefined)
export const optionalList = (n: number): readonly Record<string, number>[] | undefined => [{ k: n }]
export const spreadList = (rs: readonly Record<string, number>[], n: number): readonly Record<string, number>[] => [...rs, { k: n }]
export const spreadHolder = (h: Holder, n: number): Holder => ({ ...h, m: { k: n } })
// The value spread has a key the position does not name (T-P6-218): the record is the one of the position.
export const spreadOther = (h: { readonly id: number; readonly m: Record<string, number>; readonly z: number }, n: number): Holder => ({ ...h, m: { k: n } })
export const spreadHolderEmpty = (h: Holder): Holder => ({ ...h, m: {} })
export const nestedCond = (n: number): Record<string, number> | null => (n > 0 ? { k: n } : n === 0 ? null : { l: n })
export const viaFunction = (n: number): Record<string, number> => {
  const f: (x: number, y: number) => Record<string, number> | undefined = (x) => {
    if (x > 0) return { k: x }
    return undefined
  }
  return f(n, 1) ?? { none: 0 }
}
type Al = Record<string, number>
type Bl = Al | undefined
export const aliasOfOption = (n: number): Bl => ({ k: n })
// A holder inside another one.
export interface Lists {
  readonly ms: readonly Record<string, number>[]
}
export interface Getter {
  readonly get: (x: number) => Record<string, number>
}
export const listInRecord = (n: number): Lists => ({ ms: [{ k: n }] })
export const branchInRecord = (n: number): Holder => ({ id: 1, m: n > 0 ? { k: n } : { k: 1 } })
export const functionInRecord = (n: number): Record<string, number> => {
  const g: Getter = { get: (x) => ({ k: x }) }
  const f = g.get
  return f(n)
}
export const spreadInList = (h: Holder, n: number): readonly Holder[] => [{ ...h, m: { k: n } }]
// A function whose literals have different keys: the checker's own type of it is a union of records with no tag.
export const lambdaKeys = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => (x > 0 ? { k: x } : { l: x })
  return f(n)
}
export const lambdaEmpty = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => (x > 0 ? { k: x } : {})
  return f(n)
}
export const lambdaReturns = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => {
    if (x > 0) return { k: x, a: 1 }
    if (x === 0) return {}
    return { l: x }
  }
  return f(n)
}
export const lambdaFunction = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> = function (x) {
    if (x > 0) return { k: x }
    return { l: x }
  }
  return f(n)
}
export const lambdaNil = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> | undefined = (x) => (x > 0 ? { k: x } : x === 0 ? undefined : { l: x })
  return f(n) ?? { none: 0 }
}
export const lambdaNilFirst = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> | undefined = (x) => {
    if (x === 0) return undefined
    if (x > 0) return { k: x }
    return { l: x }
  }
  return f(n) ?? { none: 0 }
}
export const lambdaBeside = (n: number, o: Record<string, number>): Record<string, number> => {
  const f: (x: number) => Record<string, number> = (x) => {
    if (x > 0) return o
    if (x === 0) return { k: x }
    return { l: x }
  }
  return f(n)
}
export const lambdaDefault = (n: number): Record<string, number> => {
  const f: (x?: number) => Record<string, number> = (x = 5) => (x > 0 ? { k: x } : { l: x })
  return n === 0 ? f() : f(n)
}
export const lambdaRest = (n: number): Record<string, number> => {
  const f: (...xs: number[]) => Record<string, number> = (...xs) => (xs.length > 1 ? { k: n } : { l: xs.length })
  return n > 0 ? f(1, 2) : f(1)
}
export const lambdaFewer = (n: number): Record<string, number> => {
  const f: (x: number, y: string) => Record<string, number> = (x) => (x > 0 ? { k: x } : { l: x })
  return f(n, "y")
}
export const lambdaHolder = (n: number): Holder => {
  const f: (x: number) => Holder = (x) => (x > 0 ? { id: 1, m: { k: x } } : { id: 2, m: { l: x } })
  return f(n)
}
const applied = (f: (x: number) => Record<string, number>, n: number): Record<string, number> => f(n)
export const lambdaArgument = (n: number): Record<string, number> => applied((x) => (x > 0 ? { k: x } : { l: x }), n)
export const lambdaInRecord = (n: number): Record<string, number> => {
  const g: Getter = { get: (x) => (x > 0 ? { k: x } : { l: x }) }
  const f = g.get
  return f(n)
}
export const lambdaNested = (n: number): Record<string, number> => {
  const f: (x: number) => (y: number) => Record<string, number> = (x) => (y) => (x > y ? { k: x } : { l: y })
  const g = f(n)
  return g(1)
}
// A written result is where the literals land, not the wider result of the position.
export const lambdaAnnotated = (n: number): Record<string, number> => {
  const f: (x: number) => Record<string, number> | undefined = (x): Record<string, number> => (x > 0 ? { k: x } : { l: x })
  return f(n) ?? { none: 0 }
}
// Kept records.
export const keptSatisfies = (n: number): number => ({ k: n } satisfies Record<string, number>).k
export const keptNested = (n: number): number => {
  const t = { a: { k: n } } satisfies { readonly a: Record<string, number> }
  return t.a.k
}
export const keptConst = (n: number): number => {
  const t = { k: n } as const satisfies Record<string, number>
  return t.k
}
export const castNested = (n: number): Holder => ({ id: 1, m: { k: n } }) as Holder
export const castAngle = (n: number): Record<string, number> => <Record<string, number>>{ k: n }
export const keptLambda = (n: number): number => {
  const t = { f: (x: number) => ({ k: x }) } satisfies { readonly f: (x: number) => Record<string, number> }
  const f = t.f
  return f(n).k
}
const id = <T extends Record<string, number>>(x: T): T => x
export const keptGeneric = (n: number): number => id({ k: n }).k
const idOf = <T extends { readonly m: Record<string, number> }>(x: T): T => x
export const keptGenericNested = (n: number): number => idOf({ m: { k: n } }).m.k
export const closed = (n: number): Record<"a" | "b", number> => ({ b: n, a: 1 })
export const keptBlock = (n: number): number => {
  const t = { f: (x: number) => { return { k: x } } } satisfies { readonly f: (x: number) => Record<string, number> }
  const f = t.f
  return f(n).k
}
export const keptList = (n: number): number => {
  const t = [{ k: n }] satisfies readonly Record<string, number>[]
  return t[0]?.k ?? 0
}
export const keptBranch = (n: number): number => {
  const t = (n > 0 ? { k: n } : { k: 1 }) satisfies Record<string, number>
  return t.k
}
export const keptSpread = (n: number): number => {
  const t = { ...{ a: { k: n } } } satisfies { readonly a: Record<string, number> }
  return t.a.k
}
export const keptSpreadList = (n: number): number => {
  const t = [...[{ k: n }]] satisfies readonly Record<string, number>[]
  return t[0]?.k ?? 0
}
export const keptOr = (n: number, o: { readonly k: number } | undefined): number => {
  const t = (o ?? { k: n }) satisfies Record<string, number>
  return t.k
}
export const keptFunction = (n: number): number => {
  const t = { f: function (x: number) { return { k: x } } } satisfies { readonly f: (x: number) => Record<string, number> }
  const f = t.f
  return f(n).k
}
export const annotatedBelow = (n: number): Record<string, number> => {
  const t = { f: (x: number): Record<string, number> => ({ k: x }) } satisfies { readonly f: (x: number) => Record<string, number> }
  const f = t.f
  return f(n)
}

// T-CHK-13: inputs built to make a faulted read of one of the 17 survivors of the bounded sweep produce a different lowered program.
// Each block names the survivor it attacks (by the code of its line, in `lower-panic.test.ts`'s SURVIVORS table).

// Tag scan: members that carry TWO tag candidates. A panic that hides `_tag` from one member must not retag the union by `kind`.
export type Both = { readonly _tag: "a"; readonly kind: "x"; readonly n: number } | { readonly _tag: "b"; readonly kind: "y"; readonly s: string }
export const bothTag = (b: Both): string => b._tag
export const bothKind = (b: Both): string => b.kind

// Nested union alias: `Inner | member` flattens the alias (`A | (B | C)` is `A | B | C`).
export type Inner = { readonly _tag: "i1"; readonly a: number } | { readonly _tag: "i2"; readonly b: number }
export type Outer = Inner | { readonly _tag: "o"; readonly c: number }
export const outerTag = (o: Outer): string => o._tag

// An intersection of records.
export type Inter2 = { readonly a: number } & { readonly b: string }
export const useInter2 = (i: Inter2): number => i.a

// A nested union alias whose members share one tag value: unflattened, the alias reads as ONE record with the common properties.
export type SameTag = { readonly _tag: "x"; readonly a: number } | { readonly _tag: "x"; readonly b: number }
export type OuterSame = SameTag | { readonly _tag: "o"; readonly c: number }
export const outerSameTag = (o: OuterSame): string => o._tag

// Intersections whose merged property table differs from the member-by-member merge.
export type InterOpt = { readonly a?: number } & { readonly a: number }
export const useInterOpt = (i: InterOpt): number => i.a
export type InterNarrow = { readonly a: 1 | 2 } & { readonly a: 2 | 3 }
export const useInterNarrow = (i: InterNarrow): number => i.a
// The narrower type is that of the field that may be absent, so its parts are asked for (T-P6-492).
export type InterThere = { readonly a?: 1 } & { readonly a: number }
export const useInterThere = (i: InterThere): number => i.a
export type InterSame = { readonly a: number } & { readonly a: number; readonly b: string }
export const useInterSame = (i: InterSame): string => i.b
export type InterConflict = { readonly a: number } & { readonly a: string }
export const useInterConflict = (i: InterConflict): number => 1
export type InterEmpty = { readonly a: number } & {}
export const useInterEmpty = (i: InterEmpty): number => i.a

// Object literals whose lowered record comes from the contextual (declared) type, not from the literal's own checker type.
export interface Opt {
  readonly a: number
  readonly b?: number
}
export const mkOpt = (): Opt => ({ a: 1 })
export const mkOpt2 = (n: number): Opt => (n > 0 ? { a: n } : { a: 0, b: 1 })
export const arrOpt = (): Opt[] => [{ a: 1 }, { a: 2, b: 3 }]
export const passOpt = (o: Opt): number => o.a
export const callOpt = (): number => passOpt({ a: 5 })
export const spreadOpt = (o: Opt): Opt => ({ ...o, a: 2 })
export const holdOpt = (): number => {
  const o: Opt = { a: 1 }
  return o.a
}

// T-CHK-40: counter-fixtures to the SURVIVORS proofs T-CHK-13 left unchallenged (each block names the proof's key).
// expr.ts:282/:280 (`declaredTypeOf`): a local whose narrowed type has no TSIR shape, read where the declared type is mappable.
export const narrowedNull = (x: Opt | null): number => (x === null ? 0 : x.a)
export const narrowedOpt = (x: Opt | undefined, d: Opt): number => (x !== undefined ? x.a : d.a)
// A generic: an instance's narrowed `T & {}` has no TSIR shape, the declared `T` does.
export const pickOr = <T>(value: T | undefined, fallback: T): T => (value === undefined ? fallback : value)
export const usePickOr = (o: Opt | undefined): number => pickOr(o, { a: 0 }).a
export function firstSet<T>(xs: readonly (T | undefined)[], d: T): T {
  for (const x of xs) {
    if (x !== undefined) return x
  }
  return d
}
export const useFirstSet = (xs: readonly (number | undefined)[]): number => firstSet(xs, 0)
export function narrowedLet(n: number): number {
  let x: Opt | undefined = n > 0 ? { a: n } : undefined
  if (x === undefined) x = { a: 0 }
  return x.a
}
// expr.ts:1262 (`contextualType`): a conditional of two different literals, a spread of a spread, nested array literals (with an empty one).
export const condUndef = (n: number): Opt | undefined => (n > 0 ? { a: n } : undefined)
export const condPair = (n: number): readonly Opt[] => (n > 0 ? [{ a: n }] : [])
export const spreadSpread = (o: Opt): Opt => ({ ...o, ...{ a: 3 } })
export const spreadB = (o: Opt): Opt => ({ ...o, b: 4 })
export const nestedArr = (): readonly (readonly Opt[])[] => [[{ a: 1 }], [{ a: 2, b: 3 }]]
export const nestedEmpty = (): readonly (readonly Opt[])[] => [[], [{ a: 1 }]]
// types.ts:1288 / :1291 (the TSL-E103 wording): a union with no common tag, and one whose tag candidate is not a literal.
export type NoTag = { readonly a: number } | { readonly b: string }
export const useNoTag = (u: NoTag): number => ("a" in u ? u.a : 0)
export type WideTag = { readonly kind: string; readonly a: number } | { readonly kind: "b"; readonly c: number }
export const useWideTag = (u: WideTag): string => u.kind
export type SurrogateTag = { readonly _tag: "\uD800"; readonly a: number } | { readonly _tag: "\uD800"; readonly c: number }
export const useSurrogateTag = (u: SurrogateTag): string => u._tag
// types.ts:1319 (the intersection merge's property type): an intersection with an index signature, and one with a nested record member.
export type InterIdx = { readonly a: number } & { readonly [k: string]: number }
export const useInterIdx = (i: InterIdx): number => i.a
export type InterNested = { readonly a: { readonly b: number } } & { readonly c: number }
export const useInterNested = (i: InterNested): number => i.a.b + i.c
export type InterTwice = { readonly a: Opt } & { readonly a: Opt; readonly d: boolean }
export const useInterTwice = (i: InterTwice): number => i.a.a
// expr.ts:849 (`esConstructorOrigin`): ES constructors called with type arguments and with an iterable argument.
export const mkMap = (): ReadonlyMap<string, Opt> => new Map<string, Opt>()
export const mkSet = (xs: readonly number[]): ReadonlySet<number> => new Set(xs)
// T-CHK-47 (types.ts, the refused-enum check of a union, T-CHK-26): a union of string members of an enum that is refused (a numeric member):
// refused TSL-E114, never the synthesized string enum of the two values.
enum Mixed {
  A = "a",
  B = "b",
  C = 1,
}
export const idMixed = (m: Mixed.A | Mixed.B): number => (m === "a" ? 1 : 2)
// T-CHK-47, counter-inputs to proofs (each lowers the same with the wrap removed and every read of its line faulted):
// types.ts `symbolAt(typeName)` of an alias member's reference (a refused enum, the library containers, a union alias).
export type RefMembers = { readonly m: Mixed; readonly r: ReadonlyArray<number>; readonly a: Array<string> }
export const useRefMembers = (x: RefMembers): number => x.r.length
export type RefMembers2 = { readonly r: ReadonlyArray<number>; readonly a: Array<string>; readonly set: ReadonlySet<number>; readonly o: Opt }
export const useRefMembers2 = (x: RefMembers2): number => x.r.length + x.set.size
// types.ts `libraryTypeName(type)` of `mapObject`: the library containers and `Record` at a parameter.
export const sizeOfMap = (m: ReadonlyMap<string, number>): number => m.size
export const sizeOfSet = (m: ReadonlySet<string>): number => m.size
export const recAB = (r: Record<"a" | "b", number>): number => r.a
// types.ts `aliasSymbol(type)` of a union: a union alias met through an inferred result type, not a reference node.
export type Color = "r" | "g"
export const passColor = (c: Color) => c
export const pickColor = (b: boolean) => (b ? passColor("r") : passColor("g"))
// types.ts `typeAt(signature.type)` of an alias's type literal member that is no property list (an index signature), beside other members.
export type Deep = { readonly a: { readonly [k: string]: Opt }; readonly n: number; readonly s: string }
export const deepN = (d: Deep): number => d.n
export type Deep2 = { readonly a: { readonly [k: string]: { readonly [k: string]: number } } }
export const deep2 = (d: Deep2): number => d.a["x"]?.["y"] ?? 0
// types.ts `aliasSymbol(type)` of a union: a tagged union alias met through an inferred result type.
export const pickBoth = (b: boolean, x: Both, y: Both) => (b ? x : y)
export const firstBoth = (xs: readonly Both[]) => xs[0]
// T-CHK-47: one member of the refused enum, and a union of a member with a plain literal (the set-aside enum's members refuse).
export const idMixedA = (m: Mixed.A): number => (m === "a" ? 1 : 2)
export const idMixedOr = (m: Mixed.A | "z"): number => (m === "z" ? 1 : 2)
// T-P6-94: `JSON.stringify` of a class instance reads the instance's properties for a `toJSON`: a lost read never admits it.
export class HiddenJson {
  toJSON(): undefined {
    return undefined
  }
}
export const hiddenJson = (): string => JSON.stringify(new HiddenJson())
// T-P6-103: an async literal whose parameter drops a key of its argument, refused: a lost read of its signature never admits it.
export class Kept {
  readonly n: number = 0
}
export const asyncWider: (wide: { readonly n: number; readonly extra: number }) => Promise<Kept> = async (kept: Kept) => kept
// T-P6-139: an alias of a tagged union with a nil. The parts of the alias hold its nil: a lost read types the parameter, or the field
// of the alias itself, as the union without the nil.
export type LinkNil = { readonly _tag: "l1"; readonly near: LinkNil } | { readonly _tag: "l2"; readonly s: string } | undefined
export const linkGone = (l: LinkNil): boolean => l === undefined
export type BothNil = Both | undefined
export const bothGone = (b: BothNil): boolean => b === undefined
// T-P6-529: two members of a union with one text, `Twin`: their order is that of their properties.
import type { Twin as OtherTwin } from "./twin.ts"
export interface Twin { readonly right: string }
export const twins = (x: Twin | OtherTwin | undefined): boolean => x === undefined

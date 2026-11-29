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

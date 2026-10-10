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

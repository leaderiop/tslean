// T-CHK-04: tagged unions the mapper refuses or reads twice, nested index signatures, empty object types.
export type LoneTag = { readonly _tag: "\uD800"; readonly a: number } | { readonly _tag: "b"; readonly a: number }

export type Nested = { readonly inner: { readonly [k: string]: number } }
export const useNested = (n: Nested): number => n.inner["a"] ?? 0

export const emptyObj = (x: {}): {} => x
export const objObj = (x: object): object => x
export const useLone = (l: LoneTag): number => l.a

export type DupTag = { readonly _tag: "a"; readonly x: number } | { readonly _tag: "a"; readonly y: number }
export const useDup = (d: DupTag): number => d._tag.length

export type Untagged = { readonly _tag: "a"; readonly x: number } | { readonly y: number }
export const useUntagged = (u: Untagged): number => ("x" in u ? u.x : u.y)

export type Inter = { readonly a: number } & { readonly b: string }
export const useInter = (i: Inter): string => `${i.a}${i.b}`

export interface NullableKey { readonly a?: number | null; readonly c: number }
export const useNullableKey = (n: NullableKey): number => n.c
export interface Idx { readonly [k: number]: number }
export const useIdx = (i: Idx): number => i[0] ?? 0
export type Tup = readonly [number, string]
export const useTup = (t: Tup): number => t[0]
export type OptTup = readonly [number, string?]
export const useOptTup = (t: OptTup): number => t[0]
export type Ctor = new (n: number) => number
export const useCtor = (c: Ctor): number => (c ? 1 : 0)
export type U1 = number | string
export type U2 = U1 | boolean
export const useU2 = (u: U2): number => (u ? 1 : 0)
export type Shape = { readonly _tag: "sq"; readonly s: number } | { readonly _tag: "ci"; readonly r: number }
export const area = (s: Shape): number => (s._tag === "sq" ? s.s : s.r)

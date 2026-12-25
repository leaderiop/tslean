// T-P6-210: what a value that holds `unknown` values and may be absent does not admit: what the value itself does not.
export interface Bag { readonly extra?: unknown; readonly items: ReadonlySet<unknown> }
export interface Loose { readonly extra?: unknown }
export type Dict = Readonly<Record<string, unknown>>

export const optionalField = (e: Loose | null | undefined): unknown => e?.extra
export const keyPlain = (d: Dict, k: string): unknown => d[k]
export const keyUndefined = (d: Dict | undefined, k: string): unknown => d?.[k]
export const keyNull = (d: Dict | null, k: string): unknown => d?.[k]
export const keyBoth = (d: Dict | null | undefined, k: string): unknown => d?.[k]
export const nameBoth = (d: Dict | null | undefined): unknown => d?.q
export const setList = (): number | undefined => holders()?.length
export const setElement = (): boolean => holders()?.[0] === undefined
export const setField = (): boolean => holder()?.items === undefined
export const elementUsed = (xs: unknown[] | undefined): number => (xs?.[0] ? 1 : 0)
export const elementCompared = (xs: unknown[] | undefined, v: unknown): boolean => xs?.[0] === v
export const elementText = (xs: unknown[] | undefined): string => `${xs?.[0]}`
export const fieldUsed = (e: { readonly payload: unknown } | undefined): number => (e?.payload ? 1 : 0)
export const orEmpty = (xs: unknown[] | undefined): unknown[] => xs ?? []
export const lengthOfPair = (t: readonly [string, unknown]): number => t.length
export const lengthOfPairBoth = (t: readonly [string, unknown] | null | undefined): number | undefined => t?.length
declare function holders(): Bag[] | undefined
declare function holder(): Bag | undefined

// T-P6-210: the reads of a value that holds `unknown` values and may be `undefined`, `null` or both, admitted as the same read of
// the value itself is.

export interface Item { readonly id: number; readonly payload: unknown }
export type Tagged = { readonly _tag: "A"; readonly payload: unknown } | { readonly _tag: "B"; readonly payload: unknown }

export const elementPlain = (xs: unknown[]): unknown => xs[0]
export const elementUndefined = (xs: unknown[] | undefined): unknown => xs?.[0]
export const elementNull = (xs: unknown[] | null): unknown => xs?.[0]
export const elementBoth = (xs: unknown[] | null | undefined): unknown => xs?.[0]

export const lengthPlain = (xs: unknown[]): number | undefined => xs.length
export const lengthUndefined = (xs: unknown[] | undefined): number | undefined => xs?.length
export const lengthNull = (xs: unknown[] | null): number | undefined => xs?.length
export const lengthBoth = (xs: unknown[] | null | undefined): number | undefined => xs?.length

export const memberPlain = (t: readonly [string, unknown]): unknown => t[1]
export const memberUndefined = (t: readonly [string, unknown] | undefined): unknown => t?.[1]
export const memberNull = (t: readonly [string, unknown] | null): unknown => t?.[1]
export const memberBoth = (t: readonly [string, unknown] | null | undefined): unknown => t?.[1]

export const fieldPlain = (e: Item): unknown => e.payload
export const fieldUndefined = (e: Item | undefined): unknown => e?.payload
export const fieldNull = (e: Item | null): unknown => e?.payload
export const fieldBoth = (e: Item | null | undefined): unknown => e?.payload

export const idPlain = (e: Item): number | undefined => e.id
export const idUndefined = (e: Item | undefined): number | undefined => e?.id
export const idNull = (e: Item | null): number | undefined => e?.id
export const idBoth = (e: Item | null | undefined): number | undefined => e?.id

export const tagPlain = (e: Tagged): string | undefined => e._tag
export const tagUndefined = (e: Tagged | undefined): string | undefined => e?._tag
export const tagNull = (e: Tagged | null): string | undefined => e?._tag
export const tagBoth = (e: Tagged | null | undefined): string | undefined => e?._tag

// The read of an `unknown` field is typed at the kind a test leaves, or at `unknown` itself, whether it is written `.` or `?.`.
export const kindRead = (e: Item | undefined): string => (typeof e?.payload === "string" ? e?.payload : "")
export const presentRead = (e: Item | undefined): unknown => (e?.payload !== undefined && e?.payload !== null ? e?.payload : 0)
export const listRead = (e: Item | undefined): number => (Array.isArray(e?.payload) ? e?.payload.length : 0)
export const mappedRead = (e: Item | undefined): string[] => (Array.isArray(e?.payload) ? e?.payload.map((x) => typeof x) : [])
export const absentRead = (e: Item | undefined): unknown => (e?.payload === undefined ? e?.payload : 0)

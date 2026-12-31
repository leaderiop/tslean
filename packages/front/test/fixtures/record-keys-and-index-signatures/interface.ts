/** T-P6-327: the same declarations as in `literal.ts`, the dictionaries as interfaces. */
export interface D { readonly [key: string]: number }
export interface E { readonly [key: string]: Record1 }
export interface Record1 { readonly value: number }
export interface Holds { readonly inner: D }
export type Named = D
export const read = (d: D, key: string): number => d[key] ?? 0
export const written = (d: D): number => d["a-b"] ?? 0
export const dotted = (d: D): number => d.a ?? 0
export const numbered = (d: D): number => d[1] ?? 0
export const optional = (d: D | undefined): number => d?.["a"] ?? 0
export const has = (d: D, key: string): boolean => key in d
export const entries = (d: D): (readonly [string, number])[] => Object.entries(d)
export const made = (n: number): D => ({ b: n, 10: n, 2: n })
export const fromList = (xs: readonly (readonly [string, number])[]): D => Object.fromEntries(xs)
export const field = (h: Holds, key: string): number => h.inner[key] ?? 0
export const alias = (d: Named, key: string): number => d[key] ?? 0
export const asRecord = (d: D): Readonly<Record<string, number>> => d
export const ofRecords = (d: E, key: string): number => d[key]?.value ?? 0
export const json = (d: D): string => JSON.stringify(d)

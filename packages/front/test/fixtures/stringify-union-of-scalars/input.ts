// T-P6-339: whether a value with no key of its own is exact, and what stays judged as it was.
type Letter = "a" | "b"
type Renamed = Letter
type Mixed = string | number
interface Box { readonly x: Mixed; readonly l: Letter }
interface Small { readonly a: string }

export const texts = (x: Letter): string => JSON.stringify(x)
export const alias = (x: Renamed): string => JSON.stringify(x)
export const mixed = (x: Mixed): string => JSON.stringify(x)
export const nullable = (x: Mixed | null): string => JSON.stringify(x)
export const field = (r: Box): string => JSON.stringify(r.x) + JSON.stringify(r.l)
export const element = (xs: readonly Mixed[]): string => xs.map((x) => JSON.stringify(x)).reduce((a, b) => a + b, "")
export const inRecord = (x: Mixed, l: Letter): string => JSON.stringify({ x, l })
export const inList = (x: Mixed, l: Letter): string => JSON.stringify([x, l])
/** With a replacer or an indent the call has no form: an external. */
export const replaced = (x: Letter): string => JSON.stringify(x, (_k: string, v: string) => v)
export const replacedNullable = (x: Letter | null): string => JSON.stringify(x, (_k: string, v: string | null) => v)
export const indented = (x: Mixed): string => JSON.stringify(x, null, 2)
/** `JSON.stringify` throws for a bigint. */
export const bigint = (x: bigint | string): string => JSON.stringify(x)

export const absent = (x: Mixed | undefined): string => JSON.stringify(x)
export const withRecord = (x: string | Small): string => JSON.stringify(x)
export const box = (r: Box): string => JSON.stringify(r)

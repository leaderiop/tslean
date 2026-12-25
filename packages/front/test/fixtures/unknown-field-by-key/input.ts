// T-P6-214: the reads of a field declared `unknown`, each in every spelling, where a test narrowed the read.
export interface E { readonly v: unknown }
const K = "v"

export const notUndefinedName = (e: E): unknown => (e.v !== undefined ? e.v : 0)
export const notUndefinedKey = (e: E): unknown => (e["v"] !== undefined ? e["v"] : 0)
export const notUndefinedTemplate = (e: E): unknown => (e[`v`] !== undefined ? e[`v`] : 0)
export const notUndefinedConstant = (e: E): unknown => (e[K] !== undefined ? e[K] : 0)
export const notUndefinedChainName = (e: E | undefined): unknown => (e?.v !== undefined ? e?.v : 0)
export const notUndefinedChainKey = (e: E | undefined): unknown => (e?.["v"] !== undefined ? e?.["v"] : 0)
export const notUndefinedChainConstant = (e: E | null | undefined): unknown => (e?.[K] !== undefined ? e?.[K] : 0)

export const notNullName = (e: E): unknown => (e.v !== null ? e.v : 0)
export const notNullKey = (e: E): unknown => (e["v"] !== null ? e["v"] : 0)
export const notNullTemplate = (e: E): unknown => (e[`v`] !== null ? e[`v`] : 0)
export const notNullConstant = (e: E): unknown => (e[K] !== null ? e[K] : 0)
export const notNullChainName = (e: E | undefined): unknown => (e?.v !== null ? e?.v : 0)
export const notNullChainKey = (e: E | undefined): unknown => (e?.["v"] !== null ? e?.["v"] : 0)
export const notNullChainConstant = (e: E | null | undefined): unknown => (e?.[K] !== null ? e?.[K] : 0)

export const textName = (e: E): string => (typeof e.v === "string" ? e.v : "")
export const textKey = (e: E): string => (typeof e["v"] === "string" ? e["v"] : "")
export const textTemplate = (e: E): string => (typeof e[`v`] === "string" ? e[`v`] : "")
export const textConstant = (e: E): string => (typeof e[K] === "string" ? e[K] : "")
export const textChainName = (e: E | undefined): string => (typeof e?.v === "string" ? e?.v : "")
export const textChainKey = (e: E | undefined): string => (typeof e?.["v"] === "string" ? e?.["v"] : "")
export const textChainConstant = (e: E | null | undefined): string => (typeof e?.[K] === "string" ? e?.[K] : "")

export const absentName = (e: E): unknown => (e.v === undefined ? e.v : 0)
export const absentKey = (e: E): unknown => (e["v"] === undefined ? e["v"] : 0)
export const absentTemplate = (e: E): unknown => (e[`v`] === undefined ? e[`v`] : 0)
export const absentConstant = (e: E): unknown => (e[K] === undefined ? e[K] : 0)
export const absentChainName = (e: E | undefined): unknown => (e?.v === undefined ? e?.v : 0)
export const absentChainKey = (e: E | undefined): unknown => (e?.["v"] === undefined ? e?.["v"] : 0)
export const absentChainConstant = (e: E | null | undefined): unknown => (e?.[K] === undefined ? e?.[K] : 0)

export const sizeName = (e: E): number => (Array.isArray(e.v) ? e.v.length : 0)
export const sizeKey = (e: E): number => (Array.isArray(e["v"]) ? e["v"].length : 0)
export const sizeTemplate = (e: E): number => (Array.isArray(e[`v`]) ? e[`v`].length : 0)
export const sizeConstant = (e: E): number => (Array.isArray(e[K]) ? e[K].length : 0)
export const sizeChainName = (e: E | undefined): number => (Array.isArray(e?.v) ? e?.v.length : 0)
export const sizeChainKey = (e: E | undefined): number => (Array.isArray(e?.["v"]) ? e?.["v"].length : 0)
export const sizeChainConstant = (e: E | null | undefined): number => (Array.isArray(e?.[K]) ? e?.[K].length : 0)

export const mappedName = (e: E): string[] => (Array.isArray(e.v) ? e.v.map((x) => typeof x) : [])
export const mappedKey = (e: E): string[] => (Array.isArray(e["v"]) ? e["v"].map((x) => typeof x) : [])
export const mappedTemplate = (e: E): string[] => (Array.isArray(e[`v`]) ? e[`v`].map((x) => typeof x) : [])
export const mappedConstant = (e: E): string[] => (Array.isArray(e[K]) ? e[K].map((x) => typeof x) : [])
export const mappedChainName = (e: E | undefined): string[] => (Array.isArray(e?.v) ? e?.v.map((x) => typeof x) : [])
export const mappedChainKey = (e: E | undefined): string[] => (Array.isArray(e?.["v"]) ? e?.["v"].map((x) => typeof x) : [])
export const mappedChainConstant = (e: E | null | undefined): string[] => (Array.isArray(e?.[K]) ? e?.[K].map((x) => typeof x) : [])

export function looped(e: E): number {
  let n = 0
  if (Array.isArray(e["v"])) for (const x of e["v"]) if (typeof x === "string") n = n + 1
  return n
}
export const values = (e: E): string[] => (typeof e["v"] === "object" && e["v"] !== null ? Object.values(e["v"]).map((x) => typeof x) : [])
/** A numeric key names the property `"0"`. */
export const numeric = (e: { readonly 0: unknown }): string[] => (Array.isArray(e[0]) ? e[0].map((x) => typeof x) : [])

// The type a field is declared at: records with no tag, tested by `in` at a field spelled by a key.
export type Style = { readonly date: string } | { readonly time: string }
export interface Styled { readonly style: Style; readonly pair: readonly [Style, number] }
const whole = (s: Style): boolean => "date" in s
export const styleByKey = (s: Styled): boolean => "date" in s["style"]
export const styleRead = (s: Styled): string => ("date" in s["style"] ? s["style"].date : "")
export const stylePassed = (s: Styled): boolean => ("date" in s["style"] ? whole(s["style"]) : false)
export const styleMember = (s: Styled): boolean => "date" in s["pair"][0]

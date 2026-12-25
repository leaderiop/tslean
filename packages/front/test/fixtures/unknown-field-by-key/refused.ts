// T-P6-214: what a field declared `unknown` does not admit when it is read by a name, nor by a key.
export interface E { readonly v: unknown; readonly extra?: unknown }
export interface A { readonly v: any }
const isNumbers = (v: unknown): v is number[] => true
const isTextOrNumber = (v: unknown): v is string | number => true
export const numbersByName = (e: E): number[] => (isNumbers(e.v) ? e.v : [])
export const numbersByKey = (e: E): number[] => (isNumbers(e["v"]) ? e["v"] : [])
export const unionByName = (e: E): string | number => (isTextOrNumber(e.v) ? e.v : 0)
export const unionByKey = (e: E): string | number => (isTextOrNumber(e["v"]) ? e["v"] : 0)
export const truthyByName = (e: E): number => (e.v ? 1 : 0)
export const truthyByKey = (e: E): number => (e["v"] ? 1 : 0)
export const optionalByName = (e: E): unknown => (e.extra !== undefined ? e.extra : 0)
export const optionalByKey = (e: E): unknown => (e["extra"] !== undefined ? e["extra"] : 0)
export const anyByName = (e: A): number => (Array.isArray(e.v) ? e.v.length : 0)
export const anyByKey = (e: A): number => (Array.isArray(e["v"]) ? e["v"].length : 0)
export const optionalMappedByName = (e: E): string[] => (Array.isArray(e.extra) ? e.extra.map((x) => typeof x) : [])
export const optionalMappedByKey = (e: E): string[] => (Array.isArray(e["extra"]) ? e["extra"].map((x) => typeof x) : [])
export const optionalValuesByName = (e: E): string[] => (typeof e.extra === "object" && e.extra !== null ? Object.values(e.extra).map((x) => typeof x) : [])
export const optionalValuesByKey = (e: E): string[] => (typeof e["extra"] === "object" && e["extra"] !== null ? Object.values(e["extra"]).map((x) => typeof x) : [])

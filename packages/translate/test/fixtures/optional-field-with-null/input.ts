/* T-P6-766: an optional field that also admits `null`. Each function takes the number of a case: no key, `null`, 5, 0. */
export interface P { readonly precision?: number | null; readonly local?: boolean }
export interface R { readonly n: number }
export interface Q { readonly r?: R | null; readonly s?: string | null }
export interface Wide { readonly precision?: number | null; readonly more: string }
export interface Slim { readonly precision?: number }
export interface Full { readonly precision: number | null }

const make = (k: number): P => (k === 0 ? {} : k === 1 ? { precision: null } : k === 2 ? { precision: 5 } : { precision: 0 })
const show = (p: P): string => (p.precision === undefined ? "absent" : p.precision === null ? "null" : p.precision === 5 ? "five" : "zero")
const slot = (k: number): number | null => (k === 1 ? null : k === 2 ? 5 : 0)

export const shown = (k: number): string => show(make(k))
export const isNull = (k: number): boolean => make(k).precision === null
export const isUndefined = (k: number): boolean => make(k).precision === undefined
export const notNull = (k: number): boolean => make(k).precision !== null
export const looseNull = (k: number): boolean => { const p = make(k); return p.precision == null }
export const looseUndefined = (k: number): boolean => { const p = make(k); return undefined == p.precision }
export const looseNot = (k: number): number => { const p = make(k); return p.precision != null ? p.precision + 1 : -1 }
export const looseThen = (k: number): number => { const p = make(k); if (p.precision == null) return p.precision === null ? -1 : -2; return p.precision }
export const looseLocal = (k: number): number => { const n = make(k).precision; if (n == null) return -1; return n }
export const looseBoth = (k: number): number => { const p = make(k); const q = make(2); return p.precision != null && q.precision != null ? p.precision + q.precision : -1 }
export const looseOfNull = (k: number): number => { const n = slot(k); return n == undefined ? -1 : n }
export const looseOfUndefined = (k: number): number => { const n: number | undefined = k === 0 ? undefined : k; return n != null ? n : -1 }
export const truthy = (k: number): string => (make(k).precision ? "yes" : "no")
export const orElse = (k: number): number => make(k).precision ?? 7
export const orZero = (k: number): number => make(k).precision || 7
export const pattern = (k: number): string => { const { precision } = make(k); return precision === undefined ? "absent" : precision === null ? "null" : "value" }
export const chained = (k: number): number => { const q: Q = k === 0 ? {} : k === 1 ? { r: null } : { r: { n: k } }; return q.r?.n ?? -1 }
export const words = (k: number): string => { const q: Q = k === 0 ? {} : k === 1 ? { s: null } : { s: "x" }; if (q.s === null) return "null"; if (q.s === undefined) return "absent"; return q.s }
export const literal = (k: number): string => show({ precision: slot(k) })
export const updated = (k: number): string => { const p: P = k === 0 ? {} : { precision: 5 }; return show({ ...p, precision: slot(k) }) }
export const kept = (k: number): string => show({ precision: 5, ...(k === 0 ? {} : { precision: null }) })
export const conditional = (k: number): string => show({ ...(k > 1 ? { precision: null } : {}) })
export const conditionalValue = (k: number): string => show({ local: true, ...(k > 1 ? { precision: k === 2 ? 5 : 0 } : {}) })
export const conditionalSlot = (k: number): string => show({ ...(k > 0 ? { precision: slot(k) } : {}) })

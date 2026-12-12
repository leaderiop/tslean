// T-P2-110: a module-level constant named like a type alias (a type and a
// value may share a name) is typed by its value, never by the alias.
export type T = { readonly q: number }
export const T = 3
export const useT = (n: number): number => n + T

// The constant declared before the alias, and an interface sharing a name.
export const U = 2
export type U = { readonly u: string }
export const useU = (n: number): number => n * U

export interface I { readonly i: number }
export const I = "i"
export const useI = (s: string): string => s + I

// The alias itself still names the record, beside the constant it shares a name with.
export const mkT = (n: number): T => ({ q: n + T })
export const readT = (t: T): number => t.q - T
export const roundT = (n: number): number => readT(mkT(n))

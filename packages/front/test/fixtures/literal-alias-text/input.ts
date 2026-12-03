// T-P2-78: a string literal (or an expression) whose text equals a type alias
// name is typed by its own type, never by the alias of that name.
export type x = number
export const g = (s: string): boolean => s === "x"
export const tpl = (s: string): boolean => s === `x`
export const ret = (n: number): string => (n > 0 ? "x" : "y")

export type A = { readonly p: string }
export type S = { readonly kind: "a" } | { readonly kind: "A" }
export const mk = (n: number): S => (n > 0 ? { kind: "a" } : { kind: "A" })
export const kindOf = (n: number): string => mk(n).kind

// A value named like a type alias: a parameter or a local `T` and its uses
// in expressions are the number, never the record.
export type T = { readonly q: number }
export const useT = (T: number): number => T + 1
export const pickT = (T: number, s: string): string => (T > 0 ? s : "T")
export const viaLocal = (T: number): number => {
  const v = T
  return v + 1
}
export const localT = (n: number): number => {
  const T = n * 2
  return T + 1
}

// T-P6-761: `===` between two types. TypeScript accepts each form without a comment.
type A = { readonly n: number }
type B = { readonly s: string }
type Way = "up" | "down"

export function twoAbsent(a: number | undefined, b: string | undefined): boolean { return a === b }
export function twoNotAbsent(a: number | undefined, b: string | undefined): boolean { return a !== b }
export function twoNull(a: number | null, b: string | null): boolean { return a === b }
export function truthOrText(a: boolean | undefined, b: string | undefined): boolean { return a === b }
export function bigOrNumber(a: bigint | undefined, b: number | undefined): boolean { return a === b }
export function wayOrNumber(a: Way | undefined, b: number | undefined): boolean { return a === b }
export function twoLiterals(a: 1 | undefined, b: "a" | undefined): boolean { return a === b }
export function throughChains(a: A | undefined, b: B | undefined): boolean { return a?.n === b?.s }
export function neverThere(a: string, b: number): boolean {
  if (typeof a === "string") return true
  return a === b
}
export function bothNils(a: number | null | undefined, b: string | null): boolean { return a === b }

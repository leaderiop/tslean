// The initialisers a real project writes, and the ones the verified model cannot compute: each of the latter used to make
// the whole module fail to elaborate in Lean (the `rfl` proof of completion fails), and is a located `TSL-E502` now.
export const PRICE = 100
export const TAX = 0.2
export const QUANTITY = 3
export const MAX_ITEMS = 2 * 8

// ---- inside the model: a value
export const SUBTOTAL: number = PRICE * QUANTITY
export const HALF: number = 1 / 2
export const SHARE: number = 7 / 2
export const CAPPED: number = Math.min(MAX_ITEMS, 10)
export const LABEL: string = "total=" + (PRICE + QUANTITY)
export const IDS: ReadonlyArray<number> = [1, 2, 3].map((n) => n * PRICE)

// ---- outside the model: a located refusal
export const GROSS: number = PRICE * (1 - TAX)
export const SUM_OF_FRACTIONS: number = 0.1 + 0.2
export const FLOORED: number = Math.floor(1.5)
export const BEYOND_SAFE: number = Number.MAX_SAFE_INTEGER + 1
export const DIVIDED_BY_ZERO: number = 1 / 0
export const SHARE_PLUS_ONE: number = SHARE + 1
export const LABEL_OF_FRACTION: string = "tax=" + TAX
export function product(a: number, b: number): number {
  return a * b
}
export const OVERFLOW: number = product(134217728, 134217728)
export const FITS: number = product(1000, 1000)
export function total(xs: ReadonlyArray<number>): number {
  let sum = 0
  for (const x of xs) {
    sum = sum + x
  }
  return sum
}
export const SHORT_TOTAL: number = total([1, 2, 3])
export const LONG_TOTAL: number = total([0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0])

// ---- a reader of a refused constant is refused with it (TSL-E507), whatever its own initialiser
export const NET: number = GROSS + 1
export function withTax(n: number): number {
  return n + SUM_OF_FRACTIONS
}
export function plain(n: number): number {
  return n + SUBTOTAL
}
// ---- a value since T-P6-683
export const DIVIDED_BY_MINUS_ZERO: number = 1 / -0

// T-P6-321: state that code the model does not run reads, beside writes that cannot change it. The test runs those functions
// and the store of `platform.ts` in Node, then compares each reader with the emitted Lean.

export const LIMITS = { low: 1, high: 9 }
const RETURNED = { low: 1 }
const STYLES = ["full", "long", "short"]
const UNITS: [string, number][] = [["day", 24], ["hour", 1]]
const DIGITS = /^[0-9]+$/
const WORD = new RegExp("a" + "b")
export const INVALID = Object.freeze({ status: "aborted", code: 7 })
const cache = new Map<string, number>()
let current: number[] = [1]

export class Cart {
  private total = 0
  add(n: number): void {
    this.total = this.total + n
  }
}
export function fill(cart: Cart): number {
  cart.add(LIMITS.high)
  return LIMITS.low
}
export function matches(text: string): number {
  return WORD.test(text) ? LIMITS.low : INVALID.code
}
export function remember(key: string): number {
  cache.set(key, 1)
  return LIMITS.low
}
export function rebind(next: number[]): number {
  current = next
  return current.length > 1 ? LIMITS.low : INVALID.code
}
export function give(): object {
  cache.set("given", 1)
  return RETURNED
}
export function restyle(part: { type: string; value: string }): number {
  if (STYLES.includes(part.type)) part.value = "z"
  let n = 0
  for (const s of STYLES) n += s.length
  for (const [unit, size] of UNITS) n += unit.length * size
  return n + [...STYLES].length + STYLES.map((s) => s + "!").length + STYLES.slice(1).length
}
export const limits = (n: number): number => LIMITS.low * 10 + LIMITS.high + n
export const styles = (n: number): number => STYLES.length + (STYLES[1] === "long" ? 10 : 20) + n
export const units = (n: number): number => UNITS.length + n
export const digits = (n: number): number => (DIGITS.test("12") ? 1 : 2) + (DIGITS.test("x") ? 10 : 20) + n
export const invalid = (n: number): number => INVALID.code + INVALID.status.length + n
export const returned = (n: number): number => RETURNED.low + n

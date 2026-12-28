/** T-P6-462: what is not written as one literal for each side. */
import type { C, U } from "./input.ts"
const twice = (n: number): number => n * 2
/** A source that calls would be written twice. */
export const callAfter = (n: number): U => {
  const u: C = { k: "c", x: n }
  return { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), x: twice(n) }
}
export const callBefore = (n: number): U => ({ k: "c", x: twice(n), ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) })
/** The test would run before the record is read. */
export const testAfterRead = (n: number): U => {
  const u: C = { k: "c", x: n }
  return { ...u, ...(twice(n) > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
}
/** So would a call inside a conditional, a list or a record. */
export const testOfAnother = (n: number): U => {
  const u: C = { k: "c", x: n }
  return { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(twice(n) > 1 ? { x: 1 } : {}) }
}
export const armOfAnother = (n: number): U => {
  const u: C = { k: "c", x: n }
  return { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(n > 0 ? { x: twice(n) } : {}) }
}
type Held = { readonly k: "c"; readonly xs: readonly number[]; readonly o: { readonly x: number } } | { readonly k: "d"; readonly xs: readonly number[]; readonly o: { readonly x: number }; readonly y: number }
export const inItem = (n: number): Held => ({ ...(n > 1 ? { k: "c" as const } : { k: "d" as const, y: 4 }), xs: [twice(n)], o: { x: 1 } })
export const inField = (n: number): Held => ({ ...(n > 1 ? { k: "c" as const } : { k: "d" as const, y: 4 }), xs: [1], o: { x: twice(n) } })
/** On one way the value has a key `y` that its member `C` does not declare. */
export const keyTooMany = (n: number): U => {
  const u: C = { k: "c", x: n }
  return { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }), ...(n > 0 ? { k: "d" as const, y: 9 } : { k: "c" as const }) }
}
/** The literals double with each conditional. */
type Doubling = { readonly k: "c"; readonly x: number } | { readonly k: "d"; readonly x: number; readonly y?: number }
export const tooMany = (n: number): number => {
  const v: Doubling = { k: "c" as const, x: n, ...(n > 0 ? (n > 3 ? { k: "d" as const } : { x: 1 }) : (n < -2 ? { k: "c" as const } : { x: 20 })), ...(n > 1 ? (n > 4 ? { k: "d" as const } : { x: 2 }) : (n < -1 ? { k: "c" as const } : { x: 21 })), ...(n > 2 ? (n > 5 ? { k: "d" as const } : { x: 3 }) : (n < 0 ? { k: "c" as const } : { x: 22 })), ...(n > 3 ? (n > 6 ? { k: "d" as const } : { x: 4 }) : (n < 1 ? { k: "c" as const } : { x: 23 })), ...(n > 4 ? (n > 7 ? { k: "d" as const } : { x: 5 }) : (n < 2 ? { k: "c" as const } : { x: 24 })) }
  return v.k === "c" ? v.x : v.x + 100
}

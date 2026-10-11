// Function declarations are hoisted: every constant here is initialised at its place in the module while the functions
// below it already exist, so Node loads the module and Lean computes the same values (T-OUT-16).
export const A: number = later(1)
// a hoisted function that calls another hoisted function declared further down
export const B: number = outer(2)
// a hoisted function that reads a constant declared BEFORE the constant that calls it
export const BASE: number = 5
export const C: number = readBase(3)
// a function that is not exported
export const D: number = hidden(4)
// the same function reached twice, and a chain three declarations deep
export const E: number = later(later(1)) + chain1(0)
// a hoisted function whose result is a record, an option and a string
export const F: Pair = pair(7)
export const G: number | undefined = maybe(0)
export const H: string = label(2)

type Pair = { readonly lo: number; readonly hi: number }

export function later(n: number): number {
  return n + 1
}
export function outer(n: number): number {
  return inner(n) * 2
}
export function inner(n: number): number {
  return n + 10
}
export function readBase(n: number): number {
  return BASE + n
}
function hidden(n: number): number {
  return n * n
}
export function chain1(n: number): number {
  return chain2(n) + 1
}
function chain2(n: number): number {
  return chain3(n) + 1
}
function chain3(n: number): number {
  return n + 1
}
export function pair(n: number): Pair {
  return { lo: n - 1, hi: n + 1 }
}
export function maybe(n: number): number | undefined {
  return n > 0 ? n : undefined
}
export function label(n: number): string {
  return n > 1 ? "big" : "small"
}

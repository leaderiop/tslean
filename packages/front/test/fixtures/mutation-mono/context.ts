// T-P2-148: a defaulted parameter that TypeScript infers from the call's context (packages/front/src/mono.ts returnTypeAgrees).
// The checker's type for the call is compared with the declared return type under the default, literals widened.

// T = 5 from the context; the default `number` agrees once the literal is widened.
export function gn<T = number>(): T {
  return 0 as T
}
export const useGn = (): 5 => gn()

// Below the top level: an array of a literal, a tuple of a literal.
export function ga<T = number>(): T[] {
  return []
}
export const useGa = (): 5[] => ga()
export function gt<T = string>(): [T] {
  return ["" as T]
}
export const useGt = (): ["s"] => gt()
export function gb<T = boolean>(): T[] {
  return []
}
export const useGb = (): true[] => gb()

// The context names another primitive than the default: refused, naming the defaulted parameter.
export function cr<T = number>(): T[] {
  return []
}
export const useCr = (): string[] => cr()

// A default that names no earlier parameter carries no substitution.
export function dz<T = string>(): number {
  return 0
}
export const useDz = (): number => dz()

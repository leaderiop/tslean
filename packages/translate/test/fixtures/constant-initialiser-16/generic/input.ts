// A generic function declaration is hoisted in every monomorphic instance the program uses.
export const A: number = pick<number>(1, 2)
export const B: string = pick<string>("a", "b")
export function pick<T>(a: T, b: T): T {
  return a === b ? a : b
}

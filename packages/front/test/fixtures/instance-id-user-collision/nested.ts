// T-P6-35: a name bound inside a nested destructuring pattern is a declaration of the module too. (In its own module:
// two destructuring declarations of one module would both have the outcome row `#anonymous`.)
export function p<T>(x: T): T {
  return x
}

export const { a: { p__str } } = { a: { p__str: "nested" } }

export function useNested(s: string): string {
  return p(s)
}

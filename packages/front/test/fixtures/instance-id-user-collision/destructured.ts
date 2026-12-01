// T-P6-35: a name bound by a destructuring declaration is a declaration of the module too.
export function d<T>(x: T): T {
  return x
}

export const { d__str } = { d__str: "user" }

export function useDestructured(s: string): string {
  return d(s)
}

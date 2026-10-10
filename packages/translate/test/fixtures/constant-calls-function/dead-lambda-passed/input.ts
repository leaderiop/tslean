// A lambda passed to a module function may be called by it: `apply` calls it at load, before `LATER` exists.
export function apply(f: (x: number) => number, x: number): number {
  return f(x)
}
export const C: number = apply((x) => x + LATER, 1)
export const LATER = 5

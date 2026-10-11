// The arrow is declared BEFORE the constant: initialised when `C` runs, so the hoisted `later` below may use it.
export const step = (n: number): number => n + 1
export const C: number = later(1)
export function later(n: number): number {
  return step(n)
}

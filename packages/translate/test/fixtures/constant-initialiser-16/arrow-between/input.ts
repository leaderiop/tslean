// The arrow `step` sits BETWEEN the constant and the hoisted function: it is declared after `C` (not initialised), so
// `C` fails to load although `later` itself is hoisted.
export const C: number = true ? later(1) : 0
export const step = (n: number): number => n + 1
export function later(n: number): number {
  return step(n)
}

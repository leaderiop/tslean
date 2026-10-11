// Two hoisted functions deep: `a` calls `b`, `b` reads the constant `LATER` declared after `C`.
export const C: number = a(1)
export function a(n: number): number {
  return b(n) + 1
}
export function b(n: number): number {
  return n + LATER
}
export const LATER: number = 5

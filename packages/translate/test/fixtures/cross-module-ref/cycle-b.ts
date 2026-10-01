import { K, f } from "./cycle-a.ts"

export function g(n: number): number {
  return f(n) + 1
}
export function readK(): number {
  return K
}
export function own(n: number): number {
  return n * 2
}
export function viaG(n: number): number {
  return g(n)
}

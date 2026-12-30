import { again } from "./again.ts"
import { add, half, same, step } from "./half.ts"

export function quarter(n: number): number {
  return half(half(n))
}

export function sum(n: number): number {
  return add(n, 1)
}

export function next(n: number): number {
  return step(n)
}

export function throughConstant(n: number): number {
  return same(n)
}

export function renamed(n: number): number {
  return again(n)
}

//@ ensures __result === n
export function claimed(n: number): number {
  const ignored = half(n)
  return n
}

//@ ensures __result === n
export function wrong(n: number): number {
  return n + 1
}

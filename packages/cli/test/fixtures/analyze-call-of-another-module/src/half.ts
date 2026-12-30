export function half(n: number): number {
  return n / 2
}

export function add(a: number, b: number): number {
  return a + b
}

export type Step = (n: number) => number
export const step: Step = (n) => n + 1
export const same: Step = step

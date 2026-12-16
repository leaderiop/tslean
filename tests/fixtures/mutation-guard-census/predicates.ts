// T-P2-155 selector fixture: a predicate one level deep, and a module-level TSL-E constant.
export function isNegative(n: number): boolean {
  return n < 0 && isTiny(n)
}

function isTiny(n: number): boolean {
  return n > -1
}

export const REFUSAL = "TSL-E106"

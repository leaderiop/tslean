import { Effect } from "effect"

export const cmp = (a: number, b: number): string => {
  if (a === b) {
    return "eq"
  }
  if (a < b && a + 1 <= b) {
    return "next"
  }
  if (a > b && a >= b - 1) {
    return "down"
  }
  return "far"
}

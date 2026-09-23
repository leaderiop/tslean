import { Effect } from "effect"

export const unwrapOr = (hit: number | undefined, fallback: number): number => {
  if (!(hit === undefined)) {
    return hit
  }
  return fallback
}

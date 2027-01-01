// `EARLY` runs `readLate` while `LATE` is still in its temporal dead zone: a ReferenceError at load in JavaScript.
export function readLate(): number {
  return LATE
}
export const EARLY: number = true ? readLate() : 0
export const LATE = 5

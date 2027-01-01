// `C` runs `readLater` (hoisted, fine) while `LATER` is not initialised: a ReferenceError at load.
export const C: number = true ? readLater() : 0
export function readLater(): number {
  return LATER
}
export const LATER: number = 5

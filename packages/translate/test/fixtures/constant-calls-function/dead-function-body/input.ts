// `readLater` is called by `C` at load, while `LATER` (declared after `C`) is in its dead zone.
export function readLater(): number {
  return LATER
}
export const C: number = readLater()
export const LATER = 5

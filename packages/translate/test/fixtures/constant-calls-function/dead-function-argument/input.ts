// A function passed to `map` runs at load: its body reads `LATER`, declared after `C`.
export function addLater(x: number): number {
  return x + LATER
}
export const C: number[] = [1].map(addLater)
export const LATER = 5

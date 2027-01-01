// The same through a function called at load.
function readLater(): number {
  return LATER
}
export const C: number = true ? readLater() : 0, LATER: number = 5

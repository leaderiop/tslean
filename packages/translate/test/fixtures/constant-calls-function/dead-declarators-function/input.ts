// The same through a function called at load.
function readLater(): number {
  return LATER
}
export const C: number = readLater(), LATER: number = 5

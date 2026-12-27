/** T-P6-350: Node never finishes loading this module, and the translator says which call it is. */
type Step = (n: number) => number

function spin(n: number): number {
  return n < 0 ? 1 : spin(n + 1)
}
const heldSpin: Step = spin
export const cSpin: number = heldSpin(1) + 1

import { fractionParts } from "../../packages/tsir/src/fraction.ts"

/** A finite Number that is no integer, as the grids write it in Lean: `.frac ⟨negative, half, scale⟩`, the value of the double. */
export function fractionLiteral(value) {
  const { negative, half, scale } = fractionParts(value)
  return `.frac ⟨${negative}, ${half}, ${scale}⟩`
}

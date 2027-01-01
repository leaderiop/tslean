// A file of its own: the tables of scripts/grids/ are made with it, and a change elsewhere in value.ts asks for none of them (T-P6-838).

/** A finite `x` that is no integer, as `±(2 * half + 1) / 2 ^ (scale + 1)`: the one form `TsLean.Fraction` has for it (lean/TsLean/Num.lean). */
export function fractionParts(x: number): { readonly negative: boolean; readonly half: bigint; readonly scale: number } {
  if (!Number.isFinite(x) || Number.isInteger(x)) throw new Error(`ts-lean internal error: ${x} is no fraction`)
  let whole = Math.abs(x)
  let k = 0
  for (; !Number.isInteger(whole); k += 1) whole *= 2 // Exact: a fraction is below 2^53, and a double takes a factor of two without a loss.
  return { negative: x < 0, half: (BigInt(whole) - 1n) / 2n, scale: k - 1 }
}

/** The exact value of a fraction as a decimal, `36e-1`: `TsLean.TslValue.fractionText` writes the same text. */
export function fractionText(x: number): string {
  const { negative, half, scale } = fractionParts(x)
  return `${negative ? "-" : ""}${(2n * half + 1n) * 5n ** BigInt(scale + 1)}e-${scale + 1}`
}

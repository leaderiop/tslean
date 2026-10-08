// review (T-BLT-14): an array whose elements may be `undefined` keeps the opaque external. The row's Lean result would be
// `Option (Option number)` (an element `undefined` and a missing index are one JavaScript value), which silently reads
// `xs.at(i) === undefined` as "out of range" only. T-BLT-15 owns the flatten.
export function optionalElements(xs: (number | undefined)[], i: number): boolean {
  return xs.at(i) === undefined
}

export function plainElements(xs: number[], i: number): boolean {
  return xs.at(i) === undefined
}

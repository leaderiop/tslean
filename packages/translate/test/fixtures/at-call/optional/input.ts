// review (T-BLT-14): an array whose elements may be `undefined` was kept opaque while the row's Lean result was
// `Option (Option number)` (an element `undefined` and a missing index are one JavaScript value, so `xs.at(i) === undefined`
// was silently "out of range" only). T-BLT-15 joins the nested option and the form is recorded; its Node-vs-Lean rows are
// in `nested-option.test.ts`.
export function optionalElements(xs: (number | undefined)[], i: number): boolean {
  return xs.at(i) === undefined
}

export function plainElements(xs: number[], i: number): boolean {
  return xs.at(i) === undefined
}

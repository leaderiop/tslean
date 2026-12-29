/** T-P6-283: a value that is replaced, may fail and does not fit the field has no place in the record; and the key order of a
 * literal that evaluates both values of a field is not known, so its `JSON.stringify` is not that of the model. */
type R = { readonly a: number; readonly b: boolean }
function text(n: number): string {
  if (n === 1) throw `text ${n}`
  return "x"
}
function next(n: number): number { return n + 1 }
export function otherType(o: R, n: number): R { return { ...o, ...{ a: text(n) }, a: n } }
export function otherTypePlain(n: number): R { return { ...{ a: text(n), b: true }, a: n } }
export function keyOrder(n: number): string { return JSON.stringify({ ...{ b: next(n), a: 2 }, b: 3 }) }
/** A list is not merged with a record. */
export function noRecord(xs: readonly number[], n: number): { readonly length: number } { return { ...xs, ...{ length: next(n) }, length: 1 } }
/** Control. */
export function keyOrderKept(n: number): string { return JSON.stringify({ ...{ b: n, a: 2 }, b: 3 }) }

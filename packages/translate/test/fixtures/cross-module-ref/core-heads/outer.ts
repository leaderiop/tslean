// T-P6-211: the namespace `<Parent>.Outer` encloses the one of outer/inner.ts, so Lean reads a name inner.ts writes with
// one component in it first. `Except` is the result type of a record's decoder,
// `Repr` and `BEq` are the classes a structure and a union derive.
export function Except(n: number): number {
  return n + 4000
}
export function Repr(n: number): number {
  return n + 8000
}
export function BEq(n: number): number {
  return n + 16000
}

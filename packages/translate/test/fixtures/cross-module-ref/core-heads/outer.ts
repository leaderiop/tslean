// T-P6-211: the namespace `<Parent>.Outer` encloses the one of outer/inner.ts, so Lean reads a name inner.ts writes with
// one component in it first. `Except` is the result type of a record's decoder.
export function Except(n: number): number {
  return n + 4000
}

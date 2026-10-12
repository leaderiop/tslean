// A rest callback handed to a library call (`sort`'s comparator takes two numbers, so a rest `...p: number[]` accepts both). The call is
// signature-keyed (an opaque external in Lean), so the test pins the ADAPTED callback in the emitted text, not a Lean value.
export function sortRest(ys: number[]): number[] {
  return ys.slice().sort((...p: number[]) => (p[1] ?? 0) - (p[0] ?? 0))
}

export function sortRestNamed(ys: number[]): number[] {
  return ys.slice().sort(descending)
}

export function descending(...p: number[]): number {
  return (p[1] ?? 0) - (p[0] ?? 0)
}

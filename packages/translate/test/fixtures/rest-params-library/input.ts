// A rest callback handed to a library call (`sort`'s comparator takes two numbers, so a rest `...p: number[]` accepts both). The
// test pins the ADAPTED callback in the emitted text; the values are in `callback-without-parameters.test.ts` (T-P6-261).
export function sortRest(ys: number[]): number[] {
  return ys.slice().sort((...p: number[]) => (p[1] ?? 0) - (p[0] ?? 0))
}

export function sortRestNamed(ys: number[]): number[] {
  return ys.slice().sort(descending)
}

export function descending(...p: number[]): number {
  return (p[1] ?? 0) - (p[0] ?? 0)
}

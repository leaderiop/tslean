// T-BUG-06: calls the facade does not model stay OPAQUE extCalls, and the
// externals register lists every one of them.
export function sliceIt(s: string): string {
  return s.slice(1)
}

// T-P3-10: the callback is a lambda; a function value of unknown body handed
// to `map` is refused (TSL-E309: `map` hands it the receiver).
export function mapWithThis(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map((n) => f(n), undefined)
}

export function isOne(n: number): boolean {
  return n.toLocaleString() === "1"
}

export function mapModelled(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map((n) => f(n))
}

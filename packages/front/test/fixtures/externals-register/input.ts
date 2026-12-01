// T-BUG-06: calls the facade does not model stay OPAQUE extCalls, and the
// externals register lists every one of them.
export function sliceIt(s: string): string {
  return s.slice(1)
}

export function mapWithThis(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map(f, undefined)
}

export function isInt(n: number): boolean {
  return Number.isSafeInteger(n)
}

export function mapModelled(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map(f)
}

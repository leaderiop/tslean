// Functions whose result has a place of type `void` that holds a value in Node (T-P6-262).

const next: (n: number) => void = (n) => n
const adder: (n: number) => void = (n) => (m: number) => n + m
const nothing: (n: number) => void = () => {}

export function number(n: number): void {
  return next(n)
}

export function aFunction(n: number): void {
  return adder(n)
}

export function field(n: number): { v: void; n: number } {
  return { v: next(n), n }
}

export function element(n: number): void[] {
  return [next(n), nothing(n)]
}

export async function awaited(n: number): Promise<void> {
  return next(n)
}

export function undefinedOnly(n: number): void {
  return nothing(n)
}

// Not run, as no value is made up for a `void`, but the oracle that is built has to decode one.
export function given(x: void, xs: readonly void[]): number {
  return [x].length + xs.length
}

export function neverThere(n: number): void {
  if (n > 0 && n < 0) return next(n)
}

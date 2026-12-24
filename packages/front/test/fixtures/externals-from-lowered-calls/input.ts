// T-P0-57: a modelled library entry whose call SHAPE the facade does not model
// (`map` with a `thisArg`) falls back to the opaque external; the module that
// emits that `extCall` declares the external, in a function, in a nested call,
// and in a constant's initializer.
// The callback is a lambda (its body is in the program): `map` hands a function
// value of unknown body its receiver, which T-P3-10 refuses (`TSL-E309`), as
// `mapWithThisValue`, private and never called (D-30), states.
export function mapWithThis(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map((n) => f(n), undefined)
}

function mapWithThisValue(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map(f, undefined)
}

export function nested(s: string): number {
  return Number.isSafeInteger(s.slice(1).length) ? 1 : 0
}

export const sliced: string = "abcdef".slice(1)

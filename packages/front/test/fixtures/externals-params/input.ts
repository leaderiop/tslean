// T-CHK-08: an external's `params` are the checker-resolved parameter types of the signature at the call.
import { expect } from "vitest"

export function sliceIt(s: string): string {
  return s.slice(1)
}

// The form takes a plain number: over `undefined` the call is an external.
export function isSafeInt(n: number | undefined): boolean {
  return Number.isSafeInteger(n)
}

export function concatMany(s: string, a: string, b: string): string {
  return s.concat(a, b)
}

// T-P3-10: the callback is a lambda; a function value of unknown body handed
// to `map` is refused (TSL-E309: `map` hands it the receiver).
export function mapWithThis(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map((n) => f(n), undefined)
}

export function pin(n: number): void {
  expect.assertions(n)
}

// T-CHK-17 (C09.15): a fixed parameter followed by a rest parameter,
// `String.raw(template, ...substitutions)`: the rest entry is LAST, not first.
export function viaRaw(t: { raw: readonly string[] }): string {
  return String.raw(t, 1, 2)
}

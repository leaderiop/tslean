// T-CHK-08: an external's `params` are the checker-resolved parameter types of the signature at the call.
import { expect } from "vitest"

export function sliceIt(s: string): string {
  return s.slice(1)
}

export function isSafeInt(n: number): boolean {
  return Number.isSafeInteger(n)
}

export function concatMany(s: string, a: string, b: string): string {
  return s.concat(a, b)
}

export function mapWithThis(xs: readonly number[], f: (n: number) => number): readonly number[] {
  return xs.map(f, undefined)
}

export function pin(n: number): void {
  expect.assertions(n)
}

// T-CHK-17 (C09.15): a fixed parameter followed by a rest parameter,
// `String.raw(template, ...substitutions)`: the rest entry is LAST, not first.
export function viaRaw(t: { raw: readonly string[] }): string {
  return String.raw(t, 1, 2)
}

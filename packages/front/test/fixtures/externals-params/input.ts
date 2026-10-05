// T-CHK-08: an external's `params` are the checker-resolved parameter types of the signature at the call.
import { expect } from "vitest"

export function sliceIt(s: string): string {
  return s.slice(1)
}

export function isInt(n: number): boolean {
  return Number.isInteger(n)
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

import { Infinity } from "./consts.ts"

// T-P0-54: a library constant or built-in is recognized by the checker's symbol,
// never by its spelling: each of these names is a local or an import.
export function localMath(): number {
  const Math = { PI: 3 }
  return Math.PI
}

export function paramNumber(Number: { readonly MAX_SAFE_INTEGER: number }): number {
  return Number.MAX_SAFE_INTEGER
}

export function localArray(xs: readonly number[]): boolean {
  const Array = { isArray: (x: readonly number[]): boolean => x.length > 5 }
  return Array.isArray(xs)
}

export function importedInf(): number {
  return Infinity
}

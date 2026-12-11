// T-P6-24: reflection on a module-level `const` object literal that no code writes: extracted, the list computed from
// the literal in ECMA-262 OrdinaryOwnPropertyKeys order.
import { IMPORTED } from "./table.ts"

// The task's integer-like case: Node lists "1", "2", then "b", "a".
const mixed = { b: 1, 2: 0, a: 1, 1: 0 }

// Numeric names are their canonical strings; "007" and 2^32 - 1 are not array indices.
const spelled = { 0x10: "a", 1_0: "b", "007": "c", z: "d", 4294967295: "e", 4294967294: "f" }

// A shorthand member and a `satisfies` wrapper keep the literal's keys.
const shared = 5
const short = { shared, last: 6 } satisfies { readonly shared: number; readonly last: number }

export const mixedKeys = (): string[] => Object.keys(mixed)
export const mixedValues = (): number[] => Object.values(mixed)
export const mixedEntries = (): [string, number][] => Object.entries(mixed)
export const spelledKeys = (): string[] => Object.keys(spelled)
export const shortKeys = (): string[] => Object.keys(short)
export const importedKeys = (): string[] => Object.keys(IMPORTED)
export const importedEntries = (): [string, number][] => Object.entries(IMPORTED)
export const keysConstant = Object.keys(mixed)

// The module constant is an exact origin for the other reflective reads too (R-Exact, no list): a spread copy and
// an own-key test stay the opaque operations they are on an exact local.
export const copy = (): { b: number; 2: number; a: number; 1: number } => ({ ...mixed })
export const hasKey = (k: string): boolean => Object.hasOwn(mixed, k)

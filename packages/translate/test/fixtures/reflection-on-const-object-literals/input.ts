// T-P6-24: `Object.keys` / `values` / `entries` of a module-level `const` object literal that no code writes. The
// lowering lists the literal's keys in ECMA-262 OrdinaryOwnPropertyKeys order (array indices ascending first, then the
// other strings in creation order); the test runs every function in Node and in the emitted Lean.
// compare-versions@497a7e0 src/compare.ts (MIT), the table `allowedOperators` reflects on.
const operatorResMap = {
  ">": [1],
  ">=": [0, 1],
  "=": [0],
  "<=": [-1, 0],
  "<": [-1],
  "!=": [-1, 1],
}

// The task's integer-like case: Node lists "1", "2", then "b", "a".
const mixed = { b: 1, 2: 0, a: 1, 1: 0 }

// Numeric names are their canonical strings (`0x10` is "16", `1_0` is "10"); "007" and 2^32 - 1 are not array indices.
const spelled = { 0x10: "a", 1_0: "b", "007": "c", z: "d", 4294967295: "e", 4294967294: "f" } as const

export function operators(n: number): string[] {
  return n > 0 ? Object.keys(operatorResMap) : []
}

export function operatorResults(n: number): number[][] {
  return n > 0 ? Object.values(operatorResMap) : []
}

export function operatorEntries(n: number): [string, number[]][] {
  return n > 0 ? Object.entries(operatorResMap) : []
}

export function mixedKeys(n: number): string[] {
  return n > 0 ? Object.keys(mixed) : []
}

export function mixedValues(n: number): number[] {
  return n > 0 ? Object.values(mixed) : []
}

export function mixedEntries(n: number): [string, number][] {
  return n > 0 ? Object.entries(mixed) : []
}

export function spelledKeys(n: number): string[] {
  return n > 0 ? Object.keys(spelled) : []
}

// A module constant holding the key list (compare-versions' `allowedOperators`).
export const allowedOperators = Object.keys(operatorResMap)

export function isAllowed(op: string): boolean {
  for (const allowed of allowedOperators) {
    if (allowed === op) return true
  }
  return false
}

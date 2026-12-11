// T-P6-24: everything else keeps R-Exact (TSL-E305), or is refused before it.

const base = { a: 1, b: 2 }

// Built by a spread: the spread is a reflective copy, not a literal with static keys.
const spreadBuilt = { ...base, c: 3 }
export const keysOfSpreadBuilt = (): string[] => Object.keys(spreadBuilt)

// A computed name.
const KEY = "k"
const computed = { [KEY]: 1, z: 2 }
export const keysOfComputed = (): string[] => Object.keys(computed)

// A parameter: structural typing admits excess keys.
export const keysOfParam = (p: { a: number; b: number }): string[] => Object.keys(p)

// A local `const` literal stays the opaque, exact operation it was (no list: out of T-P6-24's scope).
export function keysOfLocal(): string[] {
  const local = { x: 1, y: 2 }
  return Object.keys(local)
}

// Written: `Object.assign` adds a key; the writer is refused (TSL-E313), the state it can write TSL-E244, and every
// declaration whose source names it TSL-E217.
const written = { a: 1 }
export function addKey(): void {
  Object.assign(written, { b: 2 })
}
export const keysOfWritten = (): string[] => Object.keys(written)

// A `__proto__: x` member sets the prototype instead of creating a key.
const proto = { __proto__: base, own: 1 }
export const keysOfProto = (): string[] => Object.keys(proto)

// A quoted "__proto__" too (only a computed name creates an own key of that name).
const quotedProto = { "__proto__": base, own: 1 }
export const keysOfQuotedProto = (): string[] => Object.keys(quotedProto)

// A method member.
const withMethod = { a: 1, m(): number { return 2 } }
export const keysOfMethod = (): string[] => Object.keys(withMethod)

// A module `let`: its value can change.
let rebound = { a: 1 }
export const keysOfLet = (): string[] => Object.keys(rebound)
export function rebind(): void { rebound = { a: 2 } }

// An `as const` initializer is a retyped value (an `assumeCast`): R-Exact stops there.
const asConst = { a: 1, b: 2 } as const
export const keysOfAsConst = (): string[] => Object.keys(asConst)

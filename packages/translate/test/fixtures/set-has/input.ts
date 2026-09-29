// T-P2-22: `Set.prototype.has` (and the read-only set's) lowers to the `TsLean.JsSet` row
// instead of an opaque external.
export const hasStr = (s: ReadonlySet<string>, k: string): boolean => s.has(k)
export const hasNum = (s: ReadonlySet<number>, k: number): boolean => s.has(k)
export const hasBool = (s: ReadonlySet<boolean>, k: boolean): boolean => s.has(k)
export const builtStr = (xs: ReadonlyArray<string>, k: string): boolean => new Set(xs).has(k)
export const builtNum = (xs: ReadonlyArray<number>, k: number): boolean => new Set(xs).has(k)

// Element types without a key row keep the opaque external.
export interface Role {
  readonly name: string
}
export const hasRole = (s: ReadonlySet<Role>, r: Role): boolean => s.has(r)

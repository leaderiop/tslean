/** T-P6-328: what still has no model. `Number.isSafeInteger` answers `false` for a value that is no number, whose type the form does not take. An object is a key by its reference, and `JsKey` has no reference. */
export const safeUnknown = (x: unknown): boolean => Number.isSafeInteger(x)
export const safeText = (s: string): boolean => Number.isSafeInteger(s)

interface User {
  readonly id: string
}

export const hasUser = (m: ReadonlyMap<User, number>, u: User): boolean => m.has(u)
export const hasEither = (m: ReadonlyMap<string | number, number>, k: string | number): boolean => m.has(k)

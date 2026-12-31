/** T-P6-328: what still has no model. An object is a key by its reference, and `JsKey` has no reference. */
interface User {
  readonly id: string
}

export const hasUser = (m: ReadonlyMap<User, number>, u: User): boolean => m.has(u)
export const hasEither = (m: ReadonlyMap<string | number, number>, k: string | number): boolean => m.has(k)

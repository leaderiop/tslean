import type { HasId } from "./input.ts"

/** T-P6-843: the other ways in which the language gives a name a value. Each is refused, so none is missing from the rule. */
export const loopOfName = (os: readonly HasId[]): boolean => {
  let q: HasId = { id: 1 }
  for (q of os) if (q.id > 3) break
  return Array.isArray(q)
}
export const lambdaParameter = (o: HasId, b: boolean): boolean => {
  const f = (p: HasId): boolean => {
    if (b) p = { id: 1 }
    return Array.isArray(p)
  }
  return f(o)
}
export const fieldPattern = (o: { readonly of: HasId }): boolean => {
  let q: HasId = { id: 1 };
  ({ of: q } = o)
  return Array.isArray(q)
}
export const listPattern = (os: readonly [HasId]): boolean => {
  let q: HasId = { id: 1 };
  [q] = os
  return Array.isArray(q)
}
export const restOfFields = (o: { readonly a: number; readonly id: number }): boolean => {
  const { a, ...rest } = o
  return Array.isArray(rest) && a > 0
}
export const writtenByClosure = (o: HasId): boolean => {
  let q: HasId = { id: 1 }
  const f = (): void => { q = o }
  f()
  return Array.isArray(q)
}
let current: HasId = { id: 1 }
export const setCurrent = (o: HasId): void => { current = o }
export const moduleVariable = (): boolean => Array.isArray(current)
export const calledAtOnce = (o: HasId): boolean => Array.isArray((() => o)())
export const frozen = (o: HasId): boolean => Array.isArray(Object.freeze(o))
export const assignedInto = (o: HasId): boolean => Array.isArray(Object.assign({}, o))
export const castThroughUnknown = (o: unknown): boolean => Array.isArray(o as HasId)
export const defaultInParameter = ({ of = { id: 1 } }: { readonly of?: HasId }): boolean => Array.isArray(of)

/**
 * Realm assumptions 1 and 2 (spec 007 §10): a reflected realm operation.
 *
 * JS: `Object.defineProperty` can turn `v` into a getter or a non-writable property, and
 * `Reflect.get` goes through a Proxy trap when one is installed. A naive translation treats both as
 * plain field updates and reads; `redefined()` returns 2 in JS, and a model that drops the
 * definition returns 1.
 */

export interface Box {
  readonly v: number
}

export const redefined = (): number => {
  const o = { v: 1 }
  Object.defineProperty(o, "v", { value: 2 })
  return o.v
}

export const reflectRead = (b: Box): unknown => Reflect.get(b, "v")

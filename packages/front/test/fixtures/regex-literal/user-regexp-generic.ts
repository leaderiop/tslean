// A generic user interface named `RegExp`, read through its instance: a record, never the engine value.
interface RegExp<T> {
  readonly value: T
}
export function userGenericValue(r: RegExp<number>): number {
  return r.value
}

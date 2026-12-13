// A user class named `RegExp`: its instance type is a record, never the engine value.
class RegExp {
  readonly count: number = 1
}
export function userClassCount(r: RegExp): number {
  return r.count
}

// A user class named `RegExp`: its instance type is a record, never the engine value. The class is
// in the shape the class lowering admits (a readonly field without an initialiser, T-P6-05), so the
// parameter maps to the class's record and is not refused TSL-E107 for the class's own shape.
class RegExp {
  readonly count!: number
}
export function userClassCount(r: RegExp): number {
  return r.count
}

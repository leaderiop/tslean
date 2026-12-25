// T-P6-57: a module's own generic type named `Date`: its union with a string has the instantiated record as its member
// (T-P6-206).
interface Date<T> {
  readonly held: T
}

export function genericUnion(x: string | Date<number>): boolean {
  return typeof x === "string"
}

// T-P6-57: a module's own generic type named `Date`: its union with a string is refused, and the mapping tried for the
// `Date` member leaves no instantiated record behind.
interface Date<T> {
  readonly held: T
}

export function genericUnion(x: string | Date<number>): boolean {
  return typeof x === "string"
}

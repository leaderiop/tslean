// T-P6-57: a module's own type named `Date` is not the ES-lib one (ADR-EL-005): its union with a string has no `Date` member.
interface Date {
  readonly t: number
}

export function localUnion(x: string | Date): boolean {
  return typeof x === "string"
}

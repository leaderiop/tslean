// T-P6-52: a program that augments the global `Date` interface declares a type that is no longer the ES-lib `Date`
// alone. Realm assumption 7 speaks of the ES-lib `Date` by origin only (every declaration in a lib file): this one is
// refused, never the modelled cell.
declare global {
  interface Date {
    readonly tag: string
  }
}

export function timeOf(d: Date): number {
  return d.getTime()
}

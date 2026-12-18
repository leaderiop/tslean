// T-P6-52: a module's own type named `Date` shadows the global one. Realm assumption 7 speaks of the ES-lib `Date` by
// origin only: this one is a plain record.
interface Date { readonly t: number }

export function localDate(d: Date): number {
  return d.t
}

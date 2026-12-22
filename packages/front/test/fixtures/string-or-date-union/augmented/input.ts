// T-P6-57: a program that augments the global `Date` declares a type that is no longer the ES-lib `Date` alone, which
// realm assumption 7 does not cover: its union with a string has no `Date` member.
declare global {
  interface Date {
    readonly tag: string
  }
}

export function isDate(x: string | Date): boolean {
  return x instanceof Date
}

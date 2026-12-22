import { Local as Date } from "./local.ts"

// T-P6-57: a module's own binding named `Date` is not the ES-lib constructor.
export function shadowedConstructor(x: string | globalThis.Date): boolean {
  return x instanceof Date
}

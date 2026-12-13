// A user interface named `RegExp` (a module's own declaration shadows the library's): a record, never the engine value.
interface RegExp {
  readonly source: string
}
export function userSource(r: RegExp): string {
  return r.source
}

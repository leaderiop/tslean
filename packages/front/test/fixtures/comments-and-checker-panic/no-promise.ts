/** Without `Promise` the library writes no type `[]`, so the panic stays one, and the declaration is refused. */
export function count(s: string): number {
  return (s.match(/a/g) || []).length
}
export function ok(s: string): number {
  return s.length
}

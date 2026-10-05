export function either(o: { a: number[] } | { a: string[] }): number {
  return o.a.length
}

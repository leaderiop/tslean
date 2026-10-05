// T-CHK-11: two anonymous object types with the same field names and different field types.
export function sumNums(o: { readonly a: number[] }): number {
  let total = 0
  for (const x of o.a) total += x
  return total
}

export function joinStrs(o: { readonly a: string[] }): string {
  let out = ""
  for (const x of o.a) out += x
  return out
}

export function countNums(u: { kind: "x"; v: number[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : -1
}

export function countStrs(u: { kind: "x"; v: string[] } | { kind: "y" }): number {
  return u.kind === "x" ? u.v.length : -2
}

export function sumPair(o: { a: number } & { b: number }): number {
  return o.a + o.b
}

export function joinPair(o: { a: string } & { b: number }): string {
  return o.a
}

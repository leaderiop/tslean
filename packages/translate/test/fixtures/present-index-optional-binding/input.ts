/** T-P6-129: a present array element (the checker excluded `undefined`) bound to a local declared at a type that admits a
 * nil. */

export type Maybe = string | undefined
export type Row = { readonly n: number }

function orNone(x: string | undefined): string {
  return x === undefined ? "none" : x
}

// The declared type is the element's or `undefined`.
export function bound(xs: readonly string[]): string | undefined {
  if (xs[0] === undefined) return "absent"
  const y: string | undefined = xs[0]
  return y
}
export function boundAlias(xs: readonly string[]): string {
  if (xs[0] === undefined) return "absent"
  const y: Maybe = xs[0]
  return y
}
export function boundArgument(xs: readonly string[]): string {
  if (xs[0] === undefined) return "absent"
  const y: string | undefined = xs[0]
  return orNone(y)
}
export function boundAt(xs: readonly string[], i: number): string | undefined {
  if (xs[i] === undefined) return "absent"
  const y: string | undefined = xs[i]
  return y
}
export function boundUnit(s: string): string | undefined {
  if (s[0] === undefined) return "absent"
  const y: string | undefined = s[0]
  return y
}
export function boundOptional(xs: readonly (string | undefined)[]): string | undefined {
  if (xs[0] === undefined) return "absent"
  const y: string | undefined = xs[0]
  return y
}
export function boundChained(xs: readonly string[] | undefined): string | undefined {
  if (xs?.[0] === undefined) return "absent"
  const y: string | undefined = xs[0]
  return y
}
export function boundRecord(xs: readonly Row[]): number {
  if (xs[0] === undefined) return 100
  const y: Row | undefined = xs[0]
  return y.n
}
export function boundProperty(m: Readonly<Record<string, string>>): string | undefined {
  if (m["a"] === undefined) return "absent"
  const y: string | undefined = m["a"]
  return y
}

// The local is written, or read again after a join: it holds the option, and a later test narrows it.
export function rewritten(xs: readonly string[], drop: boolean): string | undefined {
  if (xs[0] === undefined) return "absent"
  let y: string | undefined = xs[0]
  if (drop) y = undefined
  return y
}
export function narrowedLater(xs: readonly string[], drop: boolean): number {
  if (xs[0] === undefined) return 100
  let y: string | undefined = xs[0]
  if (drop) y = undefined
  if (y === undefined) return 200
  return y.length
}

// No annotation, and an annotation without a nil: the local keeps the read's own option.
export function unannotated(xs: readonly string[]): string | undefined {
  if (xs[0] === undefined) return "absent"
  const y = xs[0]
  return y
}
export function exact(xs: readonly string[]): string | undefined {
  if (xs[0] === undefined) return "absent"
  const y: string = xs[0]
  return y
}

// `null` in the annotation, alone and beside `undefined`.
export function orNull(xs: readonly string[], drop: boolean): string | null {
  if (xs[0] === undefined) return "absent"
  let y: string | null = xs[0]
  if (drop) y = null
  return y
}
export function orBoth(xs: readonly string[], to: number): string | null | undefined {
  if (xs[0] === undefined) return "absent"
  let y: string | null | undefined = xs[0]
  if (to === 1) y = null
  if (to === 2) y = undefined
  return y
}
export function constBoth(xs: readonly string[]): string {
  if (xs[0] === undefined) return "absent"
  const y: string | null | undefined = xs[0]
  return y
}

// A tuple member.
export function member(t: readonly [number, string]): string | undefined {
  const y: string | undefined = t[1]
  return y
}
export function memberOptional(t: readonly [number, string | undefined]): string | undefined {
  if (t[1] === undefined) return "absent"
  const y: string | undefined = t[1]
  return y
}

// An element of a union: whole, narrowed to one kind, and bound to a wider union.
export function unionWhole(xs: readonly (string | number)[], drop: boolean): string | number | undefined {
  if (xs[0] === undefined) return "absent"
  let y: string | number | undefined = xs[0]
  if (drop) y = undefined
  return y
}
export function unionKind(xs: readonly (string | number)[]): string | undefined {
  if (xs[0] === undefined || typeof xs[0] === "number") return "absent"
  const y: string | undefined = xs[0]
  return y
}
export function unionWider(xs: readonly string[], drop: boolean): string | number | undefined {
  if (xs[0] === undefined) return "absent"
  let y: string | number | undefined = xs[0]
  if (drop) y = undefined
  return y
}

// The read may still be absent: the local takes the read's own option.
export function untested(xs: readonly string[]): string | undefined {
  const y: string | undefined = xs[0]
  return y
}

// A predicate that lies about an absent element: Node returns `undefined`, the model fails.
function claims(x: string | undefined): x is string {
  return x === undefined || x.length >= 0
}
export function lied(xs: readonly string[]): string | undefined {
  if (!claims(xs[0])) return "absent"
  const y: string | undefined = xs[0]
  return y
}

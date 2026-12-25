// T-P6-192: an optional chain under `??`, and a left operand of `||` that lands in a union of primitive members.
type Text = string | number | boolean
interface P { readonly z: string; readonly w?: string }
interface O { readonly a: string; readonly n: number; readonly t: Text; readonly q?: string; readonly xs: readonly string[]; readonly p: P }

export function left(o: O | null, i: Text): number { if ((o?.n ?? 0) || i) return 1; return 0 }
export function leftValue(o: O | null, i: Text): Text { return (o?.n ?? 0) || i }
export function nested(o: O | null, p: O | null): string { return o?.a ?? p?.a ?? "" }
export function nestedHead(o: string | null, p: O | null): string { return o ?? p?.a ?? "" }
export function nestedLength(o: O | null, p: O | null): number { return (o?.a ?? p?.a ?? "").length }
export function nestedNumber(o: O | null, p: O | null): number { if (o?.n ?? p?.n ?? 0) return 1; return 0 }
export function nestedUnion(o: O | null, p: O | null, i: Text): number { if (o?.t ?? p?.t ?? i) return 1; return 0 }

// The left operand of a `||` at a union, with no chain in it, and of the union's own type.
export function plain(n: number | null, i: Text): Text { return (n ?? 0) || i }
export function plainTest(n: number | null, i: Text): number { if ((n ?? 0) || i) return 1; return 0 }
export function leftUnion(o: O | null, i: Text): Text { return (o?.t ?? 0) || i }
export function leftUnionPlain(t: Text | null, i: Text): Text { return (t ?? 0) || i }
export function leftUnionAnd(o: O | null, i: Text): Text { return (o?.t ?? 0) && i }
export function leftString(o: O | null, i: Text): Text { return (o?.a ?? "") || i }
export function leftBound(o: O | null, i: Text): number {
  const c = (o?.n ?? 0) || i
  if (c) return 1
  return 0
}
export function leftNested(o: O | null, p: O | null, i: Text): Text { return (o?.n ?? p?.n ?? 0) || i }
export function leftMaybe(o: O | null, i: Text | undefined): Text | undefined { return (o?.n ?? 0) || i }
export function leftFallible(o: O | null, xs: readonly Text[]): Text { return (o?.n ?? 0) || xs[0]! }
export function leftLoop(o: O | null, i: Text): number {
  let n = 0
  while ((o?.n ?? 0) || i) {
    n = n + 1
    if (n > 2) break
  }
  return n
}

// Other chains under `??`, and other readers of its value.
export function three(o: O | null, p: O | null, q: O | null): string { return o?.a ?? p?.a ?? q?.a ?? "d" }
export function grouped(o: O | null, p: O | null, q: O | null): string { return o?.a ?? (p?.a ?? q?.a) ?? "d" }
export function noDefault(o: O | null, p: O | null): string | undefined { return o?.a ?? p?.a }
export function noDefaultBound(o: O | null, p: O | null): number {
  const c = o?.a ?? p?.a
  if (c === undefined) return 7
  return c.length
}
export function noDefaultEq(o: O | null, p: O | null): boolean { return (o?.a ?? p?.a) === "x" }
export function noDefaultOr(o: O | null, p: O | null): string { return (o?.a ?? p?.a) || "d" }
export function nullLast(o: O | null, p: O | null): boolean { return (o?.a ?? p?.a ?? null) === null }
export function oneNull(o: O | null): boolean { return (o?.a ?? null) === null }
export function template(o: O | null, p: O | null): string { return `${o?.a ?? p?.a ?? ""}!` }
export function record(o: O | null, p: O | null, d: string): string { return (o?.p ?? p?.p ?? { z: d }).z }
export function deepOptional(o: O | null, p: O | null): string { return o?.p.w ?? p?.p.w ?? "" }
export function element(o: O | null, p: O | null): string { return o?.xs[0] ?? p?.xs[0] ?? "" }
export function call(o: O | null, p: O | null): string { return o?.a.trim() ?? p?.a.trim() ?? "" }
export function undef(o: O | undefined, p: O | undefined): string { return o?.a ?? p?.a ?? "" }
export function bothNils(o: O | null | undefined, p: O | null | undefined): string { return o?.a ?? p?.a ?? "" }
export function bothHead(o: string | null | undefined, p: O | null): string { return o ?? p?.a ?? "" }
export function bothTail(o: O | null, d: string | null | undefined): string { return o?.a ?? d ?? "e" }
export function bothResult(o: O | null, d: string | null | undefined): string | null | undefined { return o?.a ?? d }
export function bothOther(d: string | null | undefined, o: O | null | undefined): boolean { return (d ?? o?.a ?? null) === null }
export function fallible(o: O | null, p: O | null, xs: readonly string[]): string { return o?.a ?? p?.a ?? xs[0]! }
export function widened(o: O | null, p: O | null): Text { return o?.a ?? p?.n ?? true }
export function loop(o: O | null, p: O | null): number {
  let n = 0
  while (o?.n ?? p?.n ?? 0) {
    n = n + 1
    if (n > 2) break
  }
  return n
}

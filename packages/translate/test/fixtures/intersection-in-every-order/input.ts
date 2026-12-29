/** T-P6-492: the narrowest type of a field and its strictest presence can be of two members, and each order of the members is one type. */
interface P { readonly f: { readonly n?: number } }
interface Q { readonly f?: { readonly n: number | undefined } }
interface R { readonly f: { readonly n: number | undefined } }
export function records(n: number): number {
  const a: P & Q & R = { f: { n: n > 1 ? n : undefined } }
  const b: P & R & Q = a
  const c: Q & P & R = b
  const d: Q & R & P = c
  const e: R & P & Q = d
  const g: R & Q & P = e
  const q: Q = g
  return (a.f.n ?? 1) + 2 * (b.f.n ?? 1) + 3 * (c.f.n ?? 1) + 4 * (d.f.n ?? 1) + 5 * (e.f.n ?? 1) + 6 * (g.f.n ?? 1) + 100 * (q.f === undefined ? 7 : (q.f.n ?? 8))
}
/** Two of them are enough. */
export function two(n: number): number {
  const v: P & Q = { f: { n } }
  const w: Q & P = v
  return (v.f.n ?? 1) * 10 + (w.f.n ?? 2)
}

interface A { readonly f: "a" }
interface S { readonly f: string }
interface O { readonly f?: "a" }
export function texts(n: number): number {
  const a: A & S & O = { f: "a" }
  const b: A & O & S = a
  const c: S & A & O = b
  const d: S & O & A = c
  const e: O & A & S = d
  const g: O & S & A = e
  const o: O = g
  return n + (a.f + b.f + c.f + d.f + e.f + g.f).length + (o.f === "a" ? 10 : 20)
}
/** Nobody but the wide member says that the field is there. */
export function there(n: number): number {
  const v: O & S = { f: "a" }
  const w: S & O = v
  return n + v.f.length + (w.f === "a" ? 10 : 20)
}

/** A required field that every member lets be `undefined`, and one that a member does not. */
export function held(n: number): number {
  const v: { readonly f?: 1 } & { readonly f: number | undefined } = { f: n > 1 ? 1 : undefined }
  const w: { readonly f: number | undefined } & { readonly f?: 1 } = v
  return (v.f ?? 5) * 10 + (w.f ?? 7)
}
export function absentOrNull(n: number): number {
  const v: { readonly f?: number } & { readonly f: number | null } = { f: n }
  const w: { readonly f: number | null } & { readonly f?: number } = v
  return v.f * 10 + w.f
}

/** An optional record, a list, a function. */
interface Pair { readonly l: number; readonly r: number }
export function optionalRecord(n: number): number {
  const v: { readonly p?: Pair } & { readonly p?: { readonly l: number } } & { readonly p: Pair | undefined } = { p: n > 1 ? { l: n, r: 1 } : undefined }
  const w: { readonly p: Pair | undefined } & { readonly p?: { readonly l: number } } & { readonly p?: Pair } = v
  return (v.p?.r ?? 5) * 10 + (w.p?.l ?? 7)
}
export function list(n: number): number {
  const v: { readonly t?: readonly ("x" | "y")[] } & { readonly t: readonly string[] } = { t: n > 1 ? ["x", "y"] : ["y"] }
  const w: { readonly t: readonly string[] } & { readonly t?: readonly ("x" | "y")[] } = v
  return v.t.length * 10 + w.t.length
}
export function called(n: number): number {
  const v: { readonly f?: (x: number) => number } & { readonly f: (x: number) => number | null } = { f: (x) => x + 1 }
  const w: { readonly f: (x: number) => number | null } & { readonly f?: (x: number) => number } = v
  const a: { readonly f: (x: number) => number } = v
  const b: { readonly f: (x: number) => number } = w
  const [f, g] = [a.f, b.f]
  return f(n) * 10 + g(n)
}
/** Four members, of which one is of each kind. */
export function four(n: number): number {
  const v: { readonly q?: number | undefined } & { readonly q: string | number } & { readonly q?: 1 | 2 } & { readonly q: number } = { q: n > 1 ? 1 : 2 }
  const w: { readonly q: number } & { readonly q?: 1 | 2 } & { readonly q: string | number } & { readonly q?: number | undefined } = v
  return v.q * 10 + w.q
}

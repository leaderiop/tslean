/** T-P6-296: a field write on a `let` that the emission does not carry: each is refused at its place (`TSL-E314`), or by
 * the ownership rule it breaks. */

type Sh = { kind: "c"; r: number; n: number } | { kind: "sq"; side: number; n: number } | { kind: "dot"; n: number }

// No name but the local's, and no variant known: the checker lets a field the members share be written.
export function sharedUnknown(b: boolean): Sh { let s: Sh = b ? { kind: "c", r: 1, n: 0 } : { kind: "sq", side: 2, n: 1 }; s.n = 4; return s }
export function sharedByKey(b: boolean): Sh { let s: Sh = b ? { kind: "c", r: 1, n: 0 } : { kind: "sq", side: 2, n: 1 }; s["n"] += 4; return s }
export function sharedByCast(): Sh { let s = { kind: "c", r: 1, n: 0 } as Sh; s.n = 4; return s }
export function severalLeft(b: boolean): Sh { let s = (b ? { kind: "c", r: 1, n: 0 } : { kind: "sq", side: 2, n: 1 }) as Sh; if (s.kind !== "dot") s.n = 4; return s }
export function sharedInLambda(xs: readonly boolean[]): Sh[] { return xs.map((b) => { let s: Sh = b ? { kind: "c", r: 1, n: 0 } : { kind: "dot", n: 1 }; s.n = 4; return s }) }
export const SHARED_IN_CONSTANT: readonly number[] = [1, 2].map((x) => { let s: Sh = x > 1 ? { kind: "c", r: 1, n: 0 } : { kind: "dot", n: 1 }; s.n = x; s.n += 1; return x })

// Another name may hold the value: the variant is known, and the rebuild would not reach that name.
export function aliased(): number { let s: Sh = { kind: "c", r: 1, n: 0 }; const p = s; s.r = 4; return p.r }
export function closure(): number { let s: Sh = { kind: "c", r: 1, n: 0 }; const f = (): number => s.n; s.r = 4; return f() + s.r }
export function reassigned(b: boolean): Sh { let s: Sh = { kind: "c", r: 1, n: 0 }; if (b) s = { kind: "dot", n: 2 }; s.n = 4; return s }
export function fixed(): number { const s: Sh = { kind: "c", r: 1, n: 0 }; s.r = 4; return s.r }
export function parameter(s: Sh): number { if (s.kind === "c") { s.r = 4; return s.r } return 0 }
export function nested(): number { let s: { h: Sh } = { h: { kind: "c", r: 1, n: 0 } }; if (s.h.kind === "c") { s.h.r = 4; return s.h.r } return 0 }

// The value is handed out before the write: JavaScript's caller sees 9 (R-Escape, `TSL-E300`), as for a record.
export function handedOut(): Sh { let s: Sh = { kind: "c", r: 1, n: 0 }; try { return s } finally { s.r = 9 } }
export function handedOutRecord(): { n: number } { let o = { n: 1 }; try { return o } finally { o.n = 9 } }

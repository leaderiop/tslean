// T-P6-305: unions whose variants are equal but for the name of the tag, and a member with the tags of two unions. And tags that differ in case alone.
type Io = { readonly ok: false; readonly s: string; readonly kind: "io" }
export function byK(n: number): { readonly k: "a"; readonly n: number } | { readonly k: "b" } { return n > 1 ? { k: "a", n } : { k: "b" } }
export function ofKind(v: { readonly t: { readonly kind: "a"; readonly n: number } | { readonly kind: "b" } }): number { return v.t.kind === "a" ? v.t.n : -2 }
export function io(n: number): Io { return { ok: false, s: String(n), kind: "io" } }
function byOk(n: number): { readonly ok: true; readonly n: number } | Io { return n > 1 ? { ok: true, n } : io(n) }
function byKind(n: number): Io | { readonly kind: "net"; readonly n: number } { return n > 1 ? io(n) : { kind: "net", n } }
export function both(n: number): number { const u = byK(n); return (u.k === "a" ? u.n : 1) + ofKind({ t: { kind: "a", n } }) + ofKind({ t: { kind: "b" } }) }
export function chosen(n: number): number { return ofKind({ t: n > 1 ? { kind: "a", n } : { kind: "b" } }) }
export function firstTag(n: number): number { const u = byKind(n); return u.kind === "io" ? u.s.length + (u.ok ? 5 : 6) : u.n }
export function secondTag(n: number): boolean { return byOk(n).ok }
export function letterCase(n: number): boolean { const v = { k: "A" as const, n }; const u: { readonly k: "a"; readonly n: number } | { readonly k: "A"; readonly n: number } = v; return u.k === "A" && v.k === "A" }
function named(n: number): { readonly _tag: "N"; readonly n: number } | { readonly _tag: "n"; readonly n: number } { return n > 1 ? { _tag: "N", n } : { _tag: "n", n } }
export function untagged(n: number): number { const p: { readonly n: number } = { n }; const u = named(p.n); return u._tag === "N" ? u.n : p.n - 9 }

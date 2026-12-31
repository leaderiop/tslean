/** T-P6-338: a record whose tag is typed as several literals, where a tagged union is asked for. The value of the tag says which variant it is. */
type AB = "A" | "B"
export type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
type OK = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly v: number }
type W = { readonly _tag: "A"; readonly v: number | undefined } | { readonly _tag: "B"; readonly v: number | string } | { readonly _tag: "C"; readonly z: number }
type M = { readonly _tag: "A"; readonly m: "x"; readonly v: number } | { readonly _tag: "B"; readonly m: "x"; readonly v: number }
const show = (u: U): string => (u._tag === "A" ? `a${u.v}` : `b${u.v}`)
const maybe = (u: U | undefined): string => (u === undefined ? "-" : show(u))
const nullable = (u: U | null): string => (u === null ? "-" : show(u))
const either = (u: U | null | undefined): string => (u === null || u === undefined ? "-" : show(u))

// Where the value lands.
export function declared(k: AB): string { const u: U = { _tag: k, v: 1 }; return show(u) }
export function returned(k: AB): string { const f = (): U => { return { _tag: k, v: 2 } }; return show(f()) }
export function argument(k: AB): string { return show({ _tag: k, v: 3 }) }
export function optional(k: AB): string { return maybe({ _tag: k, v: 4 }) }
export function nullish(k: AB): string { return nullable({ _tag: k, v: 5 }) + either({ _tag: k, v: 6 }) }
export function assigned(k: AB): string { let u: U = { _tag: "A", v: 0 }; if (k === "B") u = { _tag: k, v: 7 }; return show(u) }
export function fromVariable(k: AB): string { const r = { _tag: k, v: 8, extra: 5 }; const u: U = r; return show(u) }
export function conditional(k: AB): string { const u: U = k === "A" ? { _tag: k, v: 9 } : { _tag: k, v: 10 }; return show(u) }
export function conditionalMixed(k: AB, c: boolean): string { const u: U = c ? { _tag: k, v: 11 } : { _tag: "A", v: 12 }; return show(u) }
export function narrowed(k: AB, q: boolean): string { const t: AB | "Q" = q ? "Q" : k; if (t === "Q") return k; const u: U = { _tag: t, v: 13 }; return show(u) }

// What the variants have.
export function wider(k: AB): string { const u: W = { _tag: k, v: 1 }; return u._tag === "B" ? (typeof u.v === "number" ? `b${u.v}` : u.v) : u._tag === "A" ? `a${u.v ?? 0}` : "c" }
export function constant(k: AB): string { const u: M = { _tag: k, m: "x", v: 1 }; return u._tag + u.m }
export function boolean(b: boolean): string { const r: OK = { ok: b, v: 1 }; return r.ok ? `yes${r.v}` : `no${r.v}` }
export function booleans(bs: boolean): string { const rs: readonly OK[] = [{ ok: bs, v: 1 }, { ok: !bs, v: 2 }]; let s = ""; for (const r of rs) s += r.ok ? `y${r.v}` : `n${r.v}`; return s }
export function booleanInside(b: boolean): string { const o: { readonly r: OK } = { r: { ok: b, v: 3 } }; return o.r.ok ? `y${o.r.v}` : `n${o.r.v}` }
export function once(k: AB): string { let n = 0; const next = (): number => { return 1 }; const u: U = { _tag: k, v: next() + next() }; n += 1; return show(u) + `${n}` }

// A text that a cast claims is one of them, and that is another: a model failure.
export function castUnion(t: string): string { const u: U = { _tag: t as AB, v: 1 }; return show(u) }
export const constantB: string = show({ _tag: "B" as AB, v: 1 })
export const falseTag: string = show({ _tag: "Q" as string as AB, v: 1 })
export const falseUnion: U = { _tag: "Q" as string as AB, v: 1 }
export const trueUnion: U = { _tag: "B" as string as AB, v: 1 }
export const falseCast: U = { _tag: "Q" as string as AB, v: 1 } as U
export const falseOptional: U | undefined = { _tag: "Q" as string as AB, v: 1 }

// A cast or a type predicate claims one variant of such a record: true of "A" alone, and a model failure for any other.
const isAQ = (r: { readonly _tag: AB | "Q"; readonly v: number }): r is { readonly _tag: "A"; readonly v: number } => r.v > 0
const isAM = (r: { readonly _tag: AB; readonly m: string; readonly v: number }): r is { readonly _tag: "A"; readonly m: "x"; readonly v: number } => r.v > 0
const showM = (m: M): string => (m._tag === "A" ? `a${m.m}` : `b${m.m}`)
export function castVariant(k: AB): string { const r: { readonly _tag: AB; readonly v: number } = { _tag: k, v: 1 }; return show(r as { readonly _tag: "A"; readonly v: number }) }
export function claimedOfThree(k: AB): string { const r: { readonly _tag: AB | "Q"; readonly v: number } = { _tag: k, v: 1 }; return isAQ(r) ? show(r) : "-" }
export function claimedWithConstant(k: AB, x: boolean): string { const r = { _tag: k, m: x ? "x" : "y", v: 1 }; return isAM(r) ? showM(r) : "-" }

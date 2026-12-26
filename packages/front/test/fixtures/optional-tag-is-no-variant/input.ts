/** T-P6-337: a record whose tag may be absent beside the unions `U` and `F`, whose variants have the same other field. Every function
 * of a text runs in Node and in Lean. */
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
type T = { readonly ok: true; readonly v: number }
type F = T | { readonly ok: false; readonly v: number }
interface O { readonly _tag?: "A"; readonly v: number }
interface G<X> { readonly _tag?: "A"; readonly v: X }
type P<X> = { readonly _tag?: "A"; readonly v: X }
type AZ = "A" | "Z"
export const tagOf = (u: U): string => u._tag
export const flagOf = (f: F): boolean => f.ok
export const required = (x: { readonly _tag: "A"; readonly v: number }): string => x._tag
const mk = (t: string): A => ({ _tag: "A", v: t.length })
const flag = (t: string): T => ({ ok: true, v: t.length })

// A record made without the tag, or with it, at each way to write the type.
export function fromInput(x: { readonly _tag?: "A"; readonly v: number }): string { return x._tag ?? "none" }
export function fromFlag(x: { readonly ok?: true; readonly v: number }): string { return x.ok === undefined ? "none" : "yes" }
export function inputParam(t: string): string { return t === "A" ? fromInput({ _tag: "A", v: 1 }) : fromInput({ v: 2 }) }
export function flagParam(t: string): string { return t === "A" ? fromFlag({ ok: true, v: 1 }) : fromFlag({ v: 2 }) }
export function copied(t: string): string { const q: O = t === "A" ? { _tag: "A", v: 1 } : { v: 1 }; const a: O = { ...q, v: t.length }; return a._tag ?? "none" }
export function named(t: string): string { const o: O = t === "A" ? { _tag: "A", v: 1 } : { v: 1 }; return fromInput(o) }
export function narrowed(t: string): string { const o: { readonly _tag?: "A"; readonly v: number } = t === "A" ? mk(t) : { v: 1 }; if (o._tag === "A") return o._tag; return "not" }
export function listed(t: string): string { const xs: readonly { readonly _tag?: "A"; readonly v: number }[] = t === "A" ? [{ _tag: "A", v: 1 }] : [{ v: 1 }]; return xs[0]?._tag ?? "none" }
export function nested(t: string): string { const w: { readonly in: { readonly _tag?: "A"; readonly v: number } } = t === "A" ? { in: mk(t) } : { in: { v: 1 } }; return w.in._tag ?? "none" }
export function returned(t: string): string { const f = (s: string): { readonly _tag?: "A"; readonly v: number } => (s === "A" ? { _tag: "A", v: 1 } : { v: 2 }); return f(t)._tag ?? "none" }
export function kinds(t: string): string { const x: number | { readonly _tag?: "A"; readonly v: number } = t === "A" ? { _tag: "A", v: 1 } : { v: 1 }; return typeof x === "number" ? "number" : (x._tag ?? "none") }
const ofGeneric = (g: G<number>): string => g._tag ?? "none"
const ofAlias = (g: P<number>): string => g._tag ?? "none"
export function genericInterface(t: string): string { return t === "A" ? ofGeneric({ _tag: "A", v: 1 }) : ofGeneric({ v: 2 }) }
export function genericAlias(t: string): string { return t === "A" ? ofAlias({ _tag: "A", v: 1 }) : ofAlias({ v: 2 }) }

// A tag that is `"A" | undefined` and required.
const orUndefined = (x: { readonly _tag: "A" | undefined; readonly v: number }): string => x._tag ?? "none"
export function undefinedParam(t: string): string { return t === "A" ? orUndefined({ _tag: "A", v: 1 }) : orUndefined({ _tag: undefined, v: 2 }) }

// A variant, whose record holds no tag, where a record is asked whose tag may be absent, or is of another type.
export function variantParam(t: string): string { return fromInput(mk(t)) }
export function variantUndefined(t: string): string { return orUndefined(mk(t)) }
export function variantNamed(t: string): string { const a = mk(t); const o: O = a; return o._tag ?? "none" }
export function variantText(t: string): string { const a = mk(t); const o: { readonly _tag?: string; readonly v: number } = a; return o._tag ?? "none" }
export function variantOrText(t: string): string { const a = mk(t); const o: { readonly _tag: string | undefined; readonly v: number } = a; return o._tag ?? "none" }
export function variantEnum(t: string): string { const a = mk(t); const o: { readonly _tag?: AZ; readonly v: number } = a; return o._tag ?? "none" }
export function variantOrEnum(t: string): string { const a = mk(t); const o: { readonly _tag: AZ | undefined; readonly v: number } = a; return o._tag ?? "none" }
export function variantOrNull(t: string): string { const a = mk(t); const o: { readonly _tag: "A" | null; readonly v: number } = a; return o._tag ?? "none" }
export function variantOrNils(t: string): string { const a = mk(t); const o: { readonly _tag: "A" | null | undefined; readonly v: number } = a; return o._tag ?? "none" }
export function variantOrNumber(t: string): string { const a = mk(t); const o: { readonly _tag: string | number; readonly v: number } = a; return typeof o._tag === "string" ? o._tag : "number" }
export function variantUnknown(t: string): string { const a = mk(t); const o: { readonly _tag: unknown; readonly v: number } = a; return typeof o._tag === "string" ? o._tag : "none" }
export function variantFlag(t: string): string { return fromFlag(flag(t)) }
export function variantBoolean(t: string): string { const a = flag(t); const o: { readonly ok: boolean | undefined; readonly v: number } = a; return o.ok === undefined ? "none" : o.ok ? "yes" : "no" }
export function variantOrFlag(t: string): string { const a = flag(t); const o: { readonly ok: string | boolean; readonly v: number } = a; return typeof o.ok === "string" ? "text" : o.ok ? "yes" : "no" }
export function variantSpread(t: string): string { const a = mk(t); const o: O = { ...a, v: 3 }; return o._tag ?? "none" }
export function variantArm(t: string): string { const u: U = t === "A" ? mk(t) : { _tag: "B", v: 2 }; return u._tag === "A" ? fromInput(u) : "other" }
export function variantList(t: string): string { const xs: readonly A[] = [mk(t)]; const os: readonly O[] = xs; return os[0]?._tag ?? "none" }
export function variantFunction(t: string): string { const f = (x: O): string => x._tag ?? "none"; const g: (a: A) => string = f; return g(mk(t)) }

// A cast. The value of a union has its tag; that of a record with an optional one may not.
export function castOut(t: string): string { const u: U = t === "A" ? { _tag: "A", v: 1 } : { _tag: "B", v: 2 }; const o = u as O; return o._tag ?? "none" }

export const constant: string = fromInputOf({ v: 1 })
function fromInputOf(x: { readonly _tag?: "A"; readonly v: number }): string { return x._tag ?? "none" }
export const constantVariant: string = fromInputOf({ _tag: "A", v: 1 })

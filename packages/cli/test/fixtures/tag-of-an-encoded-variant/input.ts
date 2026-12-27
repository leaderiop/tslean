/** T-P6-352: functions that take or give a value at the type of ONE variant of a union. The TSIR record of a variant leaves its tag out, so
 * nothing but the codec says that the value has it. Each exported function is run in Node and in the compiled oracle. */
type A = { readonly _tag: "A"; readonly v: number }
type B = { readonly _tag: "B"; readonly v: number }
type U = A | B
type Ok = { readonly ok: true; readonly v: number }
type No = { readonly ok: false; readonly e: string }
type R = Ok | No
/** A variant of two unions with a tag each: at one union, the value has the tag of the other too. */
type Io = { readonly side: false; readonly kind: "io"; readonly e: string }
type Sides = { readonly side: true; readonly v: number } | Io
type Kinds = { readonly kind: "net"; readonly v: number } | Io
/** No variant: its tag is a field as any other. */
type Plain = { readonly _tag: "P"; readonly v: number }
type Leaf = { readonly _tag: "Leaf" }
type Fork = { readonly _tag: "Fork"; readonly l: Tree; readonly n: number }
type Tree = Fork | Leaf

export function ofU(u: U): string { return u._tag }
export function ofR(r: R): boolean { return r.ok }
export function ofSides(s: Sides): number { return s.side ? s.v : s.e.length }
export function ofKinds(k: Kinds): number { return k.kind === "net" ? k.v : k.e.length }
export function ofTree(t: Tree): number { return t._tag === "Leaf" ? 0 : t.n }

export function tagOf(a: A): string { return a._tag }
export function okOf(r: Ok): boolean { return r.ok }
export function noOf(r: No): boolean { return r.ok }
export function sameA(a: A): A { return a }
export function sameNo(r: No): No { return r }
export function widened(a: A): U { return a }
export function made(n: number): A { return { _tag: "A", v: n } }
export function inField(a: A): { readonly a: A; readonly n: number } { return { a, n: a.v } }
export function inOption(a: A | undefined): A | undefined { return a }
export function inList(xs: readonly A[]): readonly string[] { return xs.map((x) => x._tag) }
export function inTuple(p: readonly [A, B]): readonly [B, A] { return [p[1], p[0]] }
export function inMap(m: ReadonlyMap<string, A>): string { return m.get("a")?._tag ?? "none" }
export function kindOf(x: Io): string { return x.kind }
export function sideOf(x: Io): boolean { return x.side }
export function madeIo(e: string): Kinds { return { side: false, kind: "io", e } }
export function sameIo(x: Io): Io { return x }
export function asSides(x: Io): Sides { return x }
export function plainOf(p: Plain): string { return p._tag }
export function leafOf(l: Leaf): string { return l._tag }
export function forkOf(f: Fork): string { return f.l._tag + f._tag }
export function thrown(a: A): number { if (a.v === 0) throw a; return a.v }
export function extracted(a: Extract<U, { readonly _tag: "B" }>): string { return a._tag }

/** Two unions equal but for the name of the tag, and one whose tags differ in case alone: each function is at a variant of its own union. */
type ByKind = { readonly kind: "a"; readonly v: number }
type Low = { readonly t: "a"; readonly v: number }
export function kindOnly(x: ByKind | { readonly kind: "b"; readonly v: string }): ByKind | undefined { return x.kind === "a" ? x : undefined }
export function typeU(x: { readonly type: "a"; readonly v: number } | { readonly type: "b"; readonly v: string }): string { return x.type }
export function low(x: Low | { readonly t: "A"; readonly v: number }): Low | undefined { return x.t === "a" ? x : undefined }
export function madeLow(v: number): Low { return { t: "a", v } }
export function num(x: Low): number { return x.v }

/** False at one value each: `analyze` calls Node and Lean with the variant it makes from the counterexample, or by default. */
//@ ensures __result !== 4
export function refuted(a: A): number { return a.v === 3 ? 4 : a.v }
//@ ensures __result !== 4
export function refutedInside(h: { readonly a: A; readonly n: number }): number { return h.n === 3 ? 4 : 5 }
//@ ensures __result !== 4
export function refutedBeside(n: number, no: No): number { return n === 3 ? 4 : 5 }

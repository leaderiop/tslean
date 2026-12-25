/** T-P6-223: a type predicate adds a field to a record, and the function uses only what the record it is stored as declares: each
 * is emitted, and gives Node's value. A predicate is false of the value 5, and its claim is false of every other. */
export interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isAdded = (b: B): b is B & { readonly z: number } => b.v !== 5
const isExtra = (b: B): b is Extra => b.v !== 5
const isMaybe = (b: B | undefined): b is Extra | undefined => b === undefined || b.v !== 5
const isBoth = (b: B | null | undefined): b is Extra | null | undefined => b === undefined || b === null || b.v !== 5
const takesB = (b: B): number => b.v ?? 7
export function field(b: B): number { return isAdded(b) ? b.v ?? 1 : 9 }
export function passed(b: B): number { return isAdded(b) ? takesB(b) : 9 }
export function returned(b: B): B { return isExtra(b) ? b : { v: 9 } }
export function branch(b: B): B | null { return isExtra(b) ? b : null }
export function kind(b: B, f: boolean): boolean { let x: boolean | B = f; if (isExtra(b)) x = b; return typeof x === "boolean" }
export function kindReturned(b: B): boolean | B { if (isExtra(b)) return b; return false }
// A name holds the record the value is stored as, whatever the value is made of.
export function named(b: B): number { if (isExtra(b)) { const c = b; const d = c; return d.v ?? 1 } return 9 }
export function annotated(b: B): number { if (isExtra(b)) { const c: Extra = b; return takesB(c) } return 9 }
export function namedBack(b: B): B | null { if (isExtra(b)) { const c = b; return c } return null }
export function orNull(b: B): number { const c = isExtra(b) ? b : null; return c?.v ?? 1 }
export function orUndefined(b: B): number { const c = isExtra(b) ? b : undefined; return c !== undefined ? c.v ?? 1 : 9 }
export function either(b: B, d: B): number { if (isExtra(b) && isExtra(d)) { const c = b.v === 1 ? b : d; return c.v ?? 1 } return 9 }
export function eitherField(b: B, d: B): number { return isExtra(b) && isExtra(d) ? (b.v === 1 ? b : d).v ?? 1 : 9 }
export function nullish(b: B | undefined, d: B): number { if (isMaybe(b) && isExtra(d)) { const c = b ?? d; return c.v ?? 1 } return 9 }
export function either2(b: B | undefined, d: B): number { if (isMaybe(b) && isExtra(d)) { const c = b || d; return c.v ?? 1 } return 9 }
export function both(b: B | undefined): number { if (isMaybe(b)) { const c = b && b; return c?.v ?? 1 } return 9 }
export function asserted(b: B | undefined): number { if (b !== undefined && isMaybe(b)) { const c = b!; return c.v ?? 1 } return 9 }
export function chain(b: B | undefined): number { return isMaybe(b) ? b?.v ?? 1 : 9 }
export function nilable(b: B | null | undefined): number { if (isBoth(b)) { const c = b; return c?.v ?? 1 } return 9 }
export function element(xs: readonly B[]): number { if (xs[0] !== undefined && isExtra(xs[0])) { const c = xs[0]; return c.v ?? 1 } return 9 }
export function loop(xs: readonly B[]): number { let n = 0; for (const x of xs) if (isExtra(x)) { const c = x; n += c.v ?? 1 } return n }
export function nested(h: { readonly i: { readonly b: B } }): number { return isExtra(h.i.b) ? h.i.b.v ?? 1 : 9 }
// An assigned value lands at the record the name holds.
export function assigned(b: B, n: number): number { if (isExtra(b)) { let c = b; if (n > 1) c = { v: n, z: 1 }; return c.v ?? 1 } return 9 }
export function assignedClaim(b: B, d: B): number { if (isExtra(b)) { let c = b; for (const x of [1, 2]) if (isExtra(d) && x > 1) c = d; return c.v ?? 1 } return 9 }
export function assignedTry(b: B, d: B): number { if (isExtra(b)) { let c = b; try { if (isExtra(d)) c = d; if (d.v === 1) throw new Error("x") } catch { c = b } return c.v ?? 1 } return 9 }
// The spread gives each field the record lacks.
export function spread(b: B): number { if (isExtra(b)) { const c = { ...b, w: 1, z: 2 }; return c.z + (c.v ?? 1) } return 9 }
export function spreadName(b: B): number { if (isExtra(b)) { const c = b; const o = { ...c, z: 3 }; return o.z + (o.v ?? 1) } return 9 }
// A record whose tag is any string, claimed to be a variant, or the union: the tag it holds is read.
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
export interface S { readonly _tag: string; readonly v: number | undefined }
const isA = (s: S): s is A => s.v !== 5
const isU = (s: S): s is U => s.v !== 5
const isMaybeA = (s: S | undefined): s is A | undefined => s === undefined || s.v !== 5
export function tag(s: S): string { return isA(s) ? s._tag : "none" }
export function tagTest(s: S): boolean { return isA(s) ? s._tag === "A" : false }
export function tagName(s: S): string { if (isA(s)) { const c = s; return c._tag } return "none" }
export function tagChain(s: S | undefined): string { return isMaybeA(s) ? s?._tag ?? "absent" : "none" }
export function tagChainTest(s: S | undefined): boolean { return isMaybeA(s) ? s?._tag === "A" : false }
export function tagOfUnion(s: S): string { return isU(s) ? s._tag : "none" }
export function tagOfUnionTest(s: S): boolean { return isU(s) && s._tag === "A" }
export function tagSwitch(s: S): number { if (isU(s)) { switch (s._tag) { case "A": return 1; case "B": return 2 } } return 0 }
export function besideTag(s: S): number { return isU(s) ? s.v ?? 1 : 9 }
export function unionBack(s: S): S | null { return isU(s) ? s : null }
export function unionName(b: B): number { const q = (x: B): x is U => x.v !== 5; if (q(b)) { const c = b; return c.v ?? 1 } return 9 }
// A variant that gains a field keeps its own tag.
const isMore = (a: A): a is A & { readonly z: number } => a.v !== 5
const tagOf = (a: A): string => a._tag
export function variantTag(a: A): string { return isMore(a) ? a._tag : "none" }
export function variantTagTest(a: A): boolean { return isMore(a) ? a._tag === "A" : false }
export function variantPassed(a: A): string { return isMore(a) ? tagOf(a) : "none" }
// A string and an array that gain a field.
export function length(s: string): number { const q = (x: string): x is string & { readonly z: number } => true; return q(s) ? s.length : 9 }
// A tag that may be absent.
export interface O { readonly _tag?: string; readonly v: number | undefined }
const isOptionalA = (o: O): o is O & A => o.v !== 5
const isPlainA = (o: { readonly _tag?: string; readonly v: number | undefined }): o is A => o.v !== 5
export function optionalTagTest(o: O): boolean { return isPlainA(o) ? o._tag === "A" : false }
export function optionalTagTestBoth(o: O): boolean { return isOptionalA(o) ? o._tag === "A" : false }
export function optionalTag(o: O): string { return isPlainA(o) ? o._tag : "none" }
// The union has a variant with a field that nothing claims.
type W = A | { readonly _tag: "C"; readonly q: number }
const sizeOf = (w: W): number => (w._tag === "A" ? w.v ?? 1 : w.q)
export function variantWidened(a: A): number { return isMore(a) ? sizeOf(a) : 9 }

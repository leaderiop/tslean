/** T-P6-161: `xs.find(p)` whose callback is a type predicate, true or false of the element it finds. The value found is an
 * element of `xs`; its uses are typed at the claimed variant, whose tag a read of it would give without looking. */

type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
type Flag = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly e: string }
interface Held { readonly xs: readonly S[] }
interface Slot { readonly xs?: readonly S[]; readonly ys: readonly (S | undefined)[] }

/** The claim is false of a `B`. */
export function claims(x: S): x is A { return x !== undefined }
export function claimsPresent(x: S | undefined): x is A { return x !== undefined }
export function isA(x: S): x is A { return x._tag === "A" }

// The functions of the task.
export function tag(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : f._tag }
export function tested(xs: readonly S[]): boolean { const f = xs.find(claims); return f !== undefined && f._tag === "A" }
export function chained(xs: readonly S[]): string | undefined { return xs.find(claims)?._tag }
export function indexed(xs: readonly S[]): string { const f = xs.find((x, i): x is A => i >= 0); return f === undefined ? "none" : f._tag }
export function data(xs: readonly S[]): string { const f = xs.find((x) => x._tag === "A"); return f === undefined ? "none" : f.a }
export function kind(xs: readonly (string | number)[]): number { const f = xs.find((x) => typeof x === "string"); return f === undefined ? 0 : f.length }

// The same with a claim that is true, and the other two with one that is false.
export function tagTrue(xs: readonly S[]): string { const f = xs.find(isA); return f === undefined ? "none" : f._tag }
export function testedTrue(xs: readonly S[]): boolean { const f = xs.find(isA); return f !== undefined && f._tag === "A" }
export function chainedTrue(xs: readonly S[]): string | undefined { return xs.find(isA)?._tag }
export function indexedTrue(xs: readonly S[]): string { const f = xs.find((x, i): x is A => x._tag === "A" && i > 0); return f === undefined ? "none" : f._tag }
export function dataClaimed(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : f.a }
export function kindClaimed(xs: readonly (string | number)[]): number { const f = xs.find((x): x is string => x !== ""); return f === undefined ? 0 : f.length }

// Other uses of the value found.
export function returned(xs: readonly S[]): S | undefined { return xs.find(claims) }
export function switched(xs: readonly S[]): number { const f = xs.find(claims); if (f === undefined) return 0; switch (f._tag) { case "A": return f.a.length } }
export function flag(xs: readonly Flag[]): boolean | undefined { return xs.find((x): x is Extract<Flag, { readonly ok: true }> => x !== undefined)?.ok }
export function passed(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : name(f) }
function name(a: A): string { return a._tag }
export function reassigned(xs: readonly S[]): string { let f: S | undefined = xs[0]; f = xs.find(claims); return f === undefined ? "none" : f._tag }

// A receiver that may be absent.
export function chain(o: Held | undefined): string { const f = o?.xs.find(claims); return f === undefined ? "none" : f._tag }
export function chainTag(o: Held | undefined): string | undefined { return o?.xs.find(claims)?._tag }
export function chainIndexed(o: Held | undefined): string | undefined { return o?.xs.find((x, i): x is A => i >= 0)?._tag }
export function chainTrue(o: Held | undefined): string | undefined { return o?.xs.find((x) => x._tag === "A")?.a }
export function slot(o: Slot): string | undefined { return o.xs?.find(claims)?._tag }
export function slotOptions(o: Slot | undefined): string | undefined { return o?.ys.find(claimsPresent)?._tag }

// Elements that may be absent.
export function options(xs: readonly (S | undefined)[]): string { const f = xs.find(claimsPresent); return f === undefined ? "none" : f._tag }
export function optionsTrue(xs: readonly (S | undefined)[]): string { const f = xs.find((x) => x?._tag === "A"); return f === undefined ? "none" : f._tag }
/** The predicate finds the absent element and claims an `A`: the value found is `undefined`, as when nothing is. */
export function absentClaimed(xs: readonly (S | undefined)[]): string { const f = xs.find((x): x is A => x === undefined); return f === undefined ? "none" : f._tag }

// One Lean type on both sides: the value found is read as it is, also where the claim is false.
export function literal(xs: readonly ("a" | "b")[]): string { const f = xs.find((x): x is "a" => x.length > 0); return f === undefined ? "none" : f }
export function literalIs(xs: readonly ("a" | "b")[]): boolean { const f = xs.find((x): x is "a" => x.length > 0); return f === "a" }

// A `find` that narrows nothing.
export function plain(xs: readonly S[]): string { const f = xs.find((x) => x !== undefined); return f === undefined ? "none" : f._tag }
export function plainOf(o: Held | undefined): string | undefined { return o?.xs.find((x) => x !== undefined)?._tag }
export function plainOption(xs: readonly (S | undefined)[]): string | undefined { return xs.find((x, i) => i > 0)?._tag }

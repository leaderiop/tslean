// T-P6-269, with `noUncheckedIndexedAccess` off: an element inside a literal or a conditional where the checker reads its own type of
// what holds it, which says that the element is there. Each is refused TSL-E246.

interface B { readonly v: string | undefined }
type P = readonly [string | undefined, number]
type Either = { readonly v: string } | { readonly v: undefined }
type Tagged = { readonly kind: "a"; readonly v: string | undefined } | { readonly kind: "b"; readonly v: string }
type Three = { readonly kind: "a"; readonly v: string | undefined } | { readonly kind: "b"; readonly v: string } | { readonly kind: "c"; readonly v: string | undefined }
type Flagged = { readonly ok: true; readonly v: string } | { readonly ok: false; readonly v: string | undefined }
type Around = { readonly ok: true; readonly held: { readonly v: string | undefined } } | { readonly ok: false; readonly held: { readonly v: string | undefined }; readonly n?: number }
const WORDS: string[] = ["q"]
function same<T>(v: T): T { return v }
function held<T>(b: { readonly v: T }): T { return b.v }
function bound<T extends B>(b: T): T { return b }

// The place needs the element, here the third of the tuple.
export function armNeeded(xs: string[], b: boolean): string { return b ? xs[0] : "d" }
export function afterSpread(xs: string[], two: readonly [string, string | undefined]): readonly [string, string | undefined, string] { return [...two, xs[0]] }
// A name declared at a union is narrowed by what is stored in it.
export function eitherRecord(xs: string[]): string { const o: Either = { v: xs[0] }; return o.v === undefined ? "none" : o.v }
export function eitherReturned(xs: string[]): Either { return { v: xs[0] } }
export function otherTag(xs: string[]): number { const o: Tagged = { kind: "b", v: xs[0] }; return o.v.length }
export function tagOfBoth(xs: string[], b: boolean): Flagged { return { ok: b, v: xs[0] } }
export function tagOfAnArm(xs: string[], b: boolean): number { const o: Tagged = { kind: b ? "a" : "b", v: xs[0] }; return o.kind === "b" ? o.v.length : 0 }
export function tagOfAName(xs: string[], kind: "a" | "b"): Tagged { return { kind: kind, v: xs[0] } }
export function tagShort(xs: string[], kind: "a" | "b"): Tagged { return { kind, v: xs[0] } }
export function taggedOfAUnion(xs: string[], kind: "a" | "c"): string { const o: Three = { kind: kind, v: xs[0] }; return o.v ?? "none" }
export function tagAround(xs: string[], b: boolean): Around { return { ok: b, held: { v: xs[0] } } }
export function eitherList(xs: string[]): number { const l: string[] | (string | undefined)[] = [xs[0]]; return l[0]!.length }
export function armDeclared(xs: string[], b: boolean): number { const o: string | undefined = b ? xs[0] : "d"; return o.length }
export function armCopied(xs: string[], b: boolean): number { const o: string | undefined = b ? xs[0] : "d"; const p = o; return p.length }
export const armConstant: string | undefined = WORDS.length > 3 ? WORDS[7] : "d"
export function armAssigned(xs: string[], b: boolean): number { let o: string | undefined; o = b ? xs[0] : "d"; return o.length }
// A pattern reads the literal beside it.
export function pattern(xs: string[]): number { const { v }: B = { v: xs[0] }; return v.length }
export function patternList(xs: string[]): number { const [v]: P = [xs[0], 1]; return v.length }
export function patternAssigned(xs: string[]): number { let v: string | undefined; ({ v } = { v: xs[0] }); return v.length }
// The value of an assignment, and what a type parameter stands for, are typed by the literal.
export function assignedRead(xs: string[]): number { let o: B = { v: "a" }; return (o = { v: xs[0] }).v.length + (o.v ?? "").length }
export function assignedArrow(xs: string[], b: boolean): number { let f: () => string | undefined = () => "a"; const g = (f = () => (b ? xs[0] : "d")); return g().length + (f() ?? "").length }
export function inferred(xs: string[]): number { const o = { v: xs[0] }; return o.v.length }
export function argument(xs: string[]): number { const r: string | undefined = held({ v: xs[0] }); return r.length }
export function argumentWhole(xs: string[]): B { return same({ v: xs[0] }) }
export function argumentBound(xs: string[]): number { return bound({ v: xs[0] }).v.length }
export function callbackResult(xs: string[], is: number[]): B[] { return is.map((i) => ({ v: xs[i] })) }
// `satisfies` and `as const` leave the literal its own type.
export function satisfied(xs: string[]): number { const o = { v: xs[0] } satisfies B; return o.v.length }
export function constant(xs: string[]): number { const o: { readonly p: P } = { p: [xs[0], 1] as const }; return o.p.length }
export function defaulted(xs: string[], b: B | undefined): B { return b ?? { v: xs[0] } }

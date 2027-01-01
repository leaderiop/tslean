// T-P6-269, with `noUncheckedIndexedAccess` off: an element inside a literal or a conditional on its way to a place typed
// `T | undefined`. Each function is lowered as with the flag on, where the checker itself says that the element may be absent.

interface B { readonly v: string | undefined }
interface N { readonly b: B; readonly n: number }
type P = readonly [string | undefined, number]
type Tagged = { readonly kind: "a"; readonly v: string | undefined } | { readonly kind: "b"; readonly v: string }
class K { readonly b: B; constructor(b: B) { this.b = b } }
function box(b: B): string { return b.v ?? "none" }
function opt(s: string | undefined): string { return s ?? "none" }
function held<T>(b: { readonly v: T }): T { return b.v }

// --- an item of an object
export function passed(xs: string[]): string { return box({ v: xs[0] }) }
export function returned(xs: string[]): B { return { v: xs[0] } }
export function declared(xs: string[]): string { const o: B = { v: xs[0] }; return o.v ?? "none" }
export function assigned(xs: string[]): B { let o: B = { v: "a" }; o = { v: xs[0] }; return o }
export function nested(xs: string[]): N { return { b: { v: xs[0] }, n: 1 } }
export function spread(xs: string[], n: N): N { return { ...n, b: { ...n.b, v: xs[0] } } }
export function spreadLiteral(xs: string[]): B { return { ...{ v: xs[0] } } }
export function named(xs: string[]): B { const v = xs[0]; return { v } }
export function tagged(xs: string[]): string { const o: Tagged = { kind: "a", v: xs[0] }; return o.v ?? "none" }
export function built(xs: string[]): K { return new K({ v: xs[0] }) }
export function cast(xs: string[]): string { return ({ v: xs[0] } as B).v ?? "none" }
export function unit(s: string): B { return { v: s[0] } }
export function mapped(d: Record<string, string>, k: string): B { return { v: d[k] } }
export function plainObject(xs: string[]): Record<string, string | undefined> { return { a: xs[0] } }
export function typeArgument(xs: string[]): string | undefined { return held<string | undefined>({ v: xs[0] }) }

// --- an item of a list or a tuple
export function list(xs: string[]): (string | undefined)[] { return [xs[0], "b"] }
export function listDeclared(xs: string[]): string { const l: (string | undefined)[] = [xs[0]]; return l[0] ?? "none" }
export function listSpread(xs: string[], r: (string | undefined)[]): (string | undefined)[] { return [...r, xs[0]] }
export function tuple(xs: string[]): P { return [xs[0], 1] }
export function tupleOrNot(xs: string[], b: boolean): P | undefined { return b ? [xs[0], 1] : undefined }

// --- an arm
export function arm(xs: string[], b: boolean): string | undefined { return b ? xs[0] : "d" }
export function armPassed(xs: string[], b: boolean): string { return opt(b ? "d" : xs[0]) }
export function armDeclared(xs: string[], b: boolean): string { const o: string | undefined = b ? xs[0] : "d"; return o ?? "none" }
export function armOfArms(xs: string[], b: boolean): string | undefined { return b ? "d" : xs.length > 1 ? xs[1] : xs[0] }
export function armOfBoxes(xs: string[], b: boolean): B { return b ? { v: xs[0] } : { v: "d" } }
export function armInABox(xs: string[], b: boolean): string { const o: B = { v: b ? xs[0] : "d" }; return o.v ?? "none" }

// --- what a function returns
export function arrow(xs: string[], b: boolean): () => string | undefined { return () => (b ? xs[0] : "d") }
export function arrowDeclared(xs: string[], b: boolean): string { const f: () => string | undefined = () => (b ? xs[0] : "d"); return f() ?? "none" }
export function arrowBox(xs: string[]): string { const f: () => B = () => ({ v: xs[0] }); return f().v ?? "none" }
export function block(xs: string[]): string { const f: () => B = () => { if (xs.length > 1) return { v: "two" }; return { v: xs[0] } }; return f().v ?? "none" }
export function callback(xs: string[], is: number[]): B[] { return is.map((i): B => ({ v: xs[i] })) }

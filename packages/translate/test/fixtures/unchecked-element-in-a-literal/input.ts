// T-P6-269, with `noUncheckedIndexedAccess` off (and `exactOptionalPropertyTypes` off): an element inside a literal or a conditional on
// its way to a place typed `T | undefined`. Every exported function is called with an empty list, a list of one and a list of two.

interface B { readonly v: string | undefined }
interface N { readonly b: B; readonly n: number }
interface O { readonly v?: string }
type P = readonly [string | undefined, string]
type Tagged = { readonly kind: "a"; readonly v: string | undefined } | { readonly kind: "b"; readonly v: string }
class K { readonly b: B; constructor(b: B) { this.b = b } }
function show(s: string | undefined): string { return s === undefined ? "absent" : s }
function box(b: B): string { return show(b.v) }
function items(l: readonly (string | undefined)[]): string { let all = `${l.length}`; for (const x of l) all += `,${show(x)}`; return all }
function pair(p: P | undefined): string { return p === undefined ? "no pair" : `${show(p[0])}-${p[1]}` }
function held<T>(b: { readonly v: T }): T { return b.v }
function joined(xs: string[]): string { let all = ""; for (const x of xs) all += x; return all }

function boxOf(xs: string[]): B { return { v: xs[1] } }
function nestedOf(xs: string[]): N { return { b: { v: xs[0] }, n: 1 } }
function listOf(xs: string[]): (string | undefined)[] { return [xs[0], "b", xs[1]] }
function pairOf(xs: string[]): P { return [xs[0], "p"] }
function armOf(xs: string[], b: boolean): string | undefined { return b ? xs[0] : xs.length > 1 ? "d" : xs[1] }
function pushedOf(xs: string[]): B[] { const l: B[] = []; l.push({ v: xs[0] }); l.push({ v: xs[1] }); return l }
function arrowOf(xs: string[]): () => string | undefined { return () => (xs.length === 1 ? "one" : xs[1]) }

export function passed(xs: string[]): string { return box({ v: xs[0] }) }
export function returned(xs: string[]): string { return box(boxOf(xs)) }
export function declared(xs: string[]): string { const o: B = { v: xs[0] }; return show(o.v) + typeof o.v }
export function declaredTested(xs: string[]): string { const o: B = { v: xs[0] }; return o.v === undefined ? "none" : o.v + "!" }
export function assigned(xs: string[]): string { let o: B = { v: "q" }; const before = box(o); o = { v: xs[0] }; return before + box(o) }
export function looped(xs: string[]): string { let o: B = { v: "q" }; for (let i = 0; i < 2; i++) { o = { v: xs[i] } } return box(o) }
export function nested(xs: string[]): string { return box(nestedOf(xs).b) }
export function spread(xs: string[]): string { const n = nestedOf(["z"]); const m: N = { ...n, b: { ...n.b, v: xs[0] } }; return box(m.b) }
export function spreadLiteral(xs: string[]): string { return box({ ...{ v: xs[0] } }) }
export function named(xs: string[]): string { const v = xs[1]; return box({ v }) + box({ v: v }) }
export function tagged(xs: string[]): string { const o: Tagged = { kind: "a", v: xs[0] }; return o.kind + show(o.v) }
export function optional(xs: string[]): string { const o: O = { v: xs[0] }; return show(o.v) }
export function built(xs: string[]): string { return box(new K({ v: xs[0] }).b) }
export function cast(xs: string[]): string { return show(({ v: xs[0] } as B).v) }
export function unit(xs: string[]): string { return box({ v: joined(xs)[1] }) }
export function mapped(xs: string[]): string { const d: Record<string, string> = { a: "x" }; return box({ v: d[joined(xs)] }) + box({ v: d["a"] }) }
export function plainObject(xs: string[]): string { const d: Record<string, string | undefined> = { a: xs[0] }; return show(d["a"]) }
export function typeArgument(xs: string[]): string { return show(held<string | undefined>({ v: xs[0] })) }
export function pushed(xs: string[]): string { return items(pushedOf(xs).map((b) => b.v)) }
export function list(xs: string[]): string { return items(listOf(xs)) }
export function listDeclared(xs: string[]): string { const l: (string | undefined)[] = [xs[0]]; return items([...l, xs[1]]) }
export function tuple(xs: string[]): string { return pair(pairOf(xs)) }
export function tupleOrNot(xs: string[]): string { const p: P | undefined = xs.length > 1 ? undefined : pairOf(xs); return pair(p) + pair(xs.length === 1 ? undefined : [xs[1], "r"]) }
export function arm(xs: string[]): string { return show(armOf(xs, xs.length === 0)) + show(armOf(xs, true)) + show(armOf(xs, false)) }
export function armDeclared(xs: string[]): string { const o: string | undefined = xs.length === 1 ? "one" : xs[1]; return show(o) + (o === undefined ? "none" : o + "!") }
export function armOfBoxes(xs: string[]): string { return box(xs.length === 1 ? { v: "one" } : { v: xs[0] }) }
export function armInABox(xs: string[]): string { const o: B = { v: xs.length === 1 ? "one" : xs[1] }; return box(o) }
export function arrow(xs: string[]): string { const f = arrowOf(xs); return show(f()) }
export function arrowBox(xs: string[]): string { const f: () => B = () => ({ v: xs[0] }); return box(f()) }
export function block(xs: string[]): string { const f: () => B = () => { if (xs.length > 1) return { v: "two" }; return { v: xs[0] } }; return box(f()) }
export function callback(xs: string[]): string { return items([0, 1].map((i): B => ({ v: xs[i] })).map((b) => b.v)) }
export function folded(xs: string[]): string { return box([0, 1].reduce<B>((a, i) => ({ v: xs[i] }), { v: "z" })) }

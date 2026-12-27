/** T-P6-308: a `!` inside an optional chain. A nil of the receiver of a `?.` skips the chain; a nil under the `!` does not. Each function is
 * called in Node and in Lean with the receiver absent, the claim true, and the claim false. */
interface C { readonly c: number }
interface B { readonly b?: C; readonly xs: readonly C[]; readonly s: string; readonly full: C }
interface Deep { readonly b?: { readonly c?: { readonly d?: C; readonly e: number } } }
interface Nul { readonly b: C | null }
interface Opt { readonly b: C | undefined }
interface Lists { readonly b?: readonly number[] }
interface Wide { readonly t?: readonly [number, C]; readonly u?: { readonly k: "x"; readonly v: number } | { readonly k: "y" }; readonly d?: Date }
interface Fns { readonly pick: (n: number) => C | undefined; readonly maybe?: (n: number) => C | undefined }

export function middle(a: B | undefined): number | undefined { return a?.b!.c }
export function twiceClaimed(a: B | undefined): number | undefined { return a?.b!!.c }
export function ended(a: B | undefined): number { return (a?.b)!.c }
export function outside(a: B | undefined): number | undefined { return a!.b?.c }
export function atEnd(a: Deep | undefined): number | undefined { return a?.b!.c!.d!.c }
export function laterLink(a: Deep | undefined): number | undefined { return a?.b?.c!.e }
export function bothLinks(a: Deep | undefined): number | undefined { return a?.b!.c?.d!.c }
export function indexed(a: readonly C[] | undefined, i: number): number | undefined { return a?.[i]!.c }
export function under(a: B | undefined, i: number): number | undefined { return a?.xs[i]!.c }
export function charAt(a: B | undefined, i: number): number | undefined { return a?.s[i]!.length }
export function byCall(a: readonly C[] | undefined, n: number): number | undefined { return a?.find((x) => x.c > n)!.c }
export function byMap(a: ReadonlyMap<string, C> | undefined, k: string): number | undefined { return a?.get(k)!.c }
export function byKey(a: Readonly<Record<string, C>> | undefined, k: string): number | undefined { return a?.[k]!.c }
export function calledField(a: Fns | undefined, n: number): number | undefined { return a?.pick(n)!.c }
export function calledMaybe(f: ((n: number) => C | undefined) | undefined, n: number): number | undefined { return f?.(n)!.c }
export function calledLink(a: Fns | undefined, n: number): number | undefined { return a?.maybe?.(n)!.c }
export function noNil(a: B | undefined): number | undefined { return a?.full!.c }
export function ofNull(a: B | null): number | undefined { return a?.b!.c }
export function ofBoth(a: B | null | undefined): number | undefined { return a?.b!.c }
export function nullUnder(a: Nul | undefined): number | undefined { return a?.b!.c }
export function undefUnder(a: Opt | undefined): number | undefined { return a?.b!.c }
export function fallback(a: B | undefined, d: number): number { return a?.b!.c ?? d }
export function typeOf(a: B | undefined): string { return typeof a?.b!.c }
export function tested(a: B | undefined): string { return a?.b!.c ? "yes" : "no" }
export function compared(a: B | undefined): boolean { return a?.b!.c === undefined }
const same = (x: number | undefined): number => x ?? -1
export function argument(a: B | undefined): number { return same(a?.b!.c) }
export function callArg(a: Lists | undefined, bs: readonly C[]): readonly number[] | undefined { return a?.b!.slice(bs[0]!.c) }
export function effects(xs: number[], a: readonly C[] | undefined): number | undefined { const next = (): number => { return xs.length }; return a?.[next()]!.c }
export function madeOnce(f: () => B | undefined): number | undefined { return f()?.b!.c }
export function narrowedLink(a: B | undefined): number | undefined { return a === undefined ? 7 : a?.b!.c }
export function inLambda(as: readonly (B | undefined)[]): readonly (number | undefined)[] { return as.map((a) => a?.b!.c) }
export function statement(a: B | undefined): number { a?.b!.c; return 1 }
export function negated(a: B | undefined): boolean { return !a?.b!.c }
export function guarded(a: B | undefined): number { if (a?.b!.c !== undefined) return a.b!.c; return 0 }
export function switched(a: Wide | undefined): number { switch (a?.u!.k) { case "x": return 1; case "y": return 2; default: return 0 } }
export function member(a: Wide | undefined): number | undefined { return a?.t![1].c }
export function time(a: Wide | undefined): number | undefined { return a?.d!.getTime() }
export function spread(a: Lists | undefined): readonly number[] { return [0, ...(a?.b!.slice(1) ?? [])] }
export function caught(a: B | undefined): number { try { return a?.b!.c ?? 0 } catch { return 5 } }
export function present(a: B): number | undefined { const o: B | undefined = a; return o?.b!.c }
export function closed(): number | undefined { return middle({ xs: [], s: "", full: { c: 0 } }) }
export function plain(a: B): number { return a.b!.c }
type Two = { readonly k: "x"; readonly v?: C } | { readonly k: "yy"; readonly w: number }
interface Small { readonly b?: C }
interface Wider { readonly b?: C; readonly z: number }
const isWider = (x: Small | undefined): x is Wider => x !== undefined
const isX = (x: Two): x is Extract<Two, { readonly k: "x" }> => x.k === "x"
/** The receiver is read at another type than the chain gives it: as the union it is stored in, or as the record a predicate widens. */
export function tag(a: Two | undefined): number | undefined { return a?.k!.length }
export function widened(xs: readonly (Small | undefined)[]): number | undefined { return xs.find(isWider)?.b!.c }
export function variant(xs: readonly Two[]): number | undefined { return xs.find(isX)?.v!.c }
export function either(p: boolean, a: B | undefined): number | undefined { return (p ? a : undefined)?.b!.c }
/** A chain with a `!` inside the argument of a link of another. */
export function inner(a: readonly C[] | undefined, b: B | undefined): number | undefined { return a?.[b?.b!.c ?? 0]!.c }
export function innerCall(a: ReadonlyMap<string, C> | undefined, b: B | undefined): number | undefined { return a?.get(b?.b!.c === 3 ? "k" : "z")!.c }
/** No `!`: the text of these chains stays as it is. */
export function noClaim(a: Deep | undefined): number | undefined { return a?.b?.c?.e }

const TABLE: { readonly p: C | undefined; readonly q: C | undefined } | undefined = { p: { c: 1 }, q: undefined }
/** A cast of the member claims nothing of a chain that has one: a nil is the value. */
export function cast(a: B | undefined): number | undefined { return (a?.b as C | undefined)?.c }
/** The read is a choice between the members, and the `!` is of each of them. */
export function chosen(k: "p" | "q"): number | undefined { return TABLE?.[k]!.c }
const NUMBERED: Readonly<Record<1 | 2, C | undefined>> | undefined = { 1: { c: 1 }, 2: undefined }
export function chosenByNumber(k: 1 | 2): number { return NUMBERED?.[k]!.c ?? 4 }
/** The link is a call of a built-in that the model holds no body of. */
export function byExternal(a: B | undefined, i: number): number | undefined { return a?.s.codePointAt(i)!.toString().length }
/** Two `!` in a row are one. */
export function twiceCalled(f: ((n: number) => C | undefined) | undefined, n: number): number | undefined { return f?.(n)!!.c }
export function twiceChosen(k: "p" | "q"): number | undefined { return TABLE?.[k]!!.c }
export function thriceMiddle(a: B | undefined): number | undefined { return a?.b!!!.c }

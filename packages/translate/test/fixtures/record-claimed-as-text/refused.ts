/** T-P6-251: each exported function reads a value at the kind a type predicate, or a `typeof` test, takes it to, where the place holds a
 * record, a union of kinds with one, a value of a library, or `{}`: refused, whatever reads it. `kept`, `keptCarrier`,
 * `keptAny` and `keptAnyOption` are emitted beside them. */
import { Effect } from "effect"
interface Len { readonly length: number }
interface Opt { readonly length?: number }
interface Sized { readonly size: number }
interface Empty {}
const isText = (x: Len): x is string => true
const isMaybe = (x: Len | undefined): x is string | undefined => true
const takesText = (s: string): number => s.length
export function kept(x: Len): number { return isText(x) ? 1 : x.length }
export function keptCarrier(x: unknown): number { return Array.isArray(x) ? x.length : 0 }
// Returned where a `{}` is wanted, it is the value that is stored.
export function keptAny(x: {}): {} { const q = (y: {}): y is Date => true; if (q(x)) return x; return x }
export function keptAnyOption(x: {} | undefined): {} | undefined { const q = (y: {} | undefined): y is string | undefined => true; if (q(x)) return x; return x }
export function length(x: Len): number { return isText(x) ? x.length : 0 }
export function returned(x: Len): string { return isText(x) ? x : "" }
export function passed(x: Len): number { return isText(x) ? takesText(x) : 0 }
export function named(x: Len): number { if (isText(x)) { const y = x; return y.length } return 0 }
export function unusedName(x: Len): number { if (isText(x)) { const y = x; return 1 } return 0 }
export function path(h: { readonly l: Len }): number { return isText(h.l) ? h.l.length : 0 }
export function pathReturned(h: { readonly l: Len }): string { return isText(h.l) ? h.l : "" }
export function chain(x: Len | undefined): number { return isMaybe(x) ? x?.length ?? 1 : 0 }
export function optional(x: Len | undefined): string | undefined { return isMaybe(x) ? x : "" }
export function optionPresent(x: Len | undefined): string { return x !== undefined && isText(x) ? x : "" }
export function coalesced(x: Len | undefined): string { return isMaybe(x) ? x ?? "" : "" }
export function element(xs: readonly Len[]): number { const x = xs[0]; return x !== undefined && isText(x) ? x.length : 0 }
export function elementRead(xs: readonly Len[]): string { return xs[0] !== undefined && isText(xs[0]) ? xs[0] : "" }
export function member(p: readonly [Len, number]): string { return isText(p[0]) ? p[0] : "" }
export function loop(xs: readonly Len[]): number { let n = 0; for (const x of xs) if (isText(x)) n += x.length; return n }
export function closure(x: Len): number { if (isText(x)) { const f = (): number => x.length; return f() } return 0 }
export function compared(x: Len): boolean { return isText(x) ? x === "a" : false }
export function template(x: Len): string { return isText(x) ? `${x}!` : "" }
export function concat(x: Len): string { return isText(x) ? x + "!" : "" }
export function unit(x: Len): string { return isText(x) ? x[0] ?? "" : "" }
export function method(x: Len): string { return isText(x) ? x.toUpperCase() : "" }
export function inList(x: Len): readonly string[] { return isText(x) ? [x] : [] }
export function inRecord(x: Len): { readonly s: string } { return isText(x) ? { s: x } : { s: "" } }
export function either(x: Len, f: boolean): string { return isText(x) ? (f ? x : "b") : "" }
export function orElse(x: Len): string { return isText(x) ? x || "b" : "" }
export function andThen(x: Len): string { return isText(x) ? x && "b" : "" }
export function assigned(x: Len): string { let s = ""; if (isText(x)) s = x; return s }
export function iterated(x: Len): number { let n = 0; if (isText(x)) for (const c of x) n += c.length; return n }
export function spreadText(x: Len): readonly string[] { return isText(x) ? [...x] : [] }
export function thrown(x: Len): number { if (isText(x)) throw x; return 0 }
export function switched(x: Len): number { if (isText(x)) { switch (x) { case "a": return 1; default: return 2 } } return 0 }
export function asserted(x: Len | undefined): number { return isMaybe(x) ? x!.length : 0 }
export function asLiteral(x: Len): string { const q = (y: Len): y is "a" | "b" => true; return q(x) ? x : "" }
export function asOneLiteral(x: Len): string { const q = (y: Len): y is "a" => true; return q(x) ? x : "" }
export function asOneLiteralLength(x: Len): number { const q = (y: Len): y is "a" => true; return q(x) ? x.length : 0 }
export function asList(x: Len): number { const q = (y: Len): y is readonly number[] => true; return q(x) ? x.length : 0 }
export function asUnion(x: Len): string { const q = (y: Len): y is string | readonly string[] => true; return q(x) ? (typeof x === "string" ? x : "l") : "" }
export function asUnionLength(x: Len): number { const q = (y: Len): y is string | readonly string[] => true; return q(x) ? x.length : 0 }
export function optText(x: Opt): string { const q = (y: Opt): y is string => true; return q(x) ? x : "" }
export function optLength(x: Opt): number { const q = (y: Opt): y is string => true; return q(x) ? x.length : 0 }
export function sizedSet(x: Sized): number { const q = (y: Sized): y is ReadonlySet<string> => true; return q(x) ? x.size : 0 }
export function emptyText(x: Empty): string { const q = (y: Empty): y is string => true; return q(x) ? x : "" }
export function emptyNumber(x: Empty): number { const q = (y: Empty): y is number => true; return q(x) ? x : 0 }
export function emptyBool(x: Empty): boolean { const q = (y: Empty): y is boolean => true; return q(x) ? x : false }
export function emptyDate(x: Empty): number { const q = (y: Empty): y is Date => true; return q(x) ? x.getTime() : 0 }
export function kinds(x: boolean | Len): string { const q = (y: boolean | Len): y is string => true; return q(x) ? x : "" }
export function kindsLength(x: boolean | Len): number { const q = (y: boolean | Len): y is string => true; return q(x) ? x.length : 0 }
export function kindsRest(x: boolean | Len): string { return typeof x !== "boolean" && isText(x) ? x : "" }
export function kindsRestLength(x: boolean | Len): number { return typeof x !== "boolean" && isText(x) ? x.length : 0 }
export function kindsToKinds(x: boolean | Len): string { const q = (y: boolean | Len): y is boolean | string => true; return q(x) ? (typeof x === "string" ? x : "b") : "" }
export function typeofNarrowed(x: Len): number { return typeof x === "string" ? x.length : 0 }
export function typeofNarrowedText(x: Len): string { return typeof x === "string" ? x : "" }
export function asFnNoArg(x: Len): number { const q = (y: Len): y is () => number => true; return q(x) ? x() : 0 }
export function asFnPassed(xs: readonly number[], x: Len): readonly number[] { const q = (y: Len): y is (n: number) => number => true; return q(x) ? xs.map(x) : [] }
export function asserts(x: Len): number { const q: (y: Len) => asserts y is string = () => {}; q(x); return x.length }
export function fieldClaim(h: { readonly l: Len }): string { const q = (y: { readonly l: Len }): y is { readonly l: string } => true; return q(h) ? h.l : "" }
export function sizedMap(x: Sized): number { const q = (y: Sized): y is ReadonlyMap<string, number> => true; return q(x) ? x.size : 0 }
export function kindsList(x: boolean | Len): number { const q = (y: boolean | Len): y is readonly string[] => true; return q(x) ? x.length : 0 }
export function asFnOption(x: Len | undefined): number { const q = (y: Len | undefined): y is () => number => true; return q(x) ? x() : 0 }
export function asFnKinds(x: boolean | Len): number { const q = (y: boolean | Len): y is () => number => true; return q(x) ? x() : 0 }
const K: Len = { length: 3 }
export const constant: number = isText(K) ? K.length : 0
export const constantText: string = isText(K) ? K : ""
/** `{}` holds any value, and the model does not see into it. */
export function anyTypeof(x: {}): string { const q = (y: {}): y is string => true; return q(x) ? typeof x : "no" }
export function anyTypeofTest(x: {}): boolean { const q = (y: {}): y is string => true; return q(x) ? typeof x === "string" : false }
export function anyPathTest(h: { readonly v: {} }): boolean { const q = (y: {}): y is string => true; return q(h.v) ? typeof h.v === "string" : false }
export function anyIsArray(x: {}): boolean { const q = (y: {}): y is readonly number[] => true; return q(x) ? Array.isArray(x) : false }
export function anyInstanceof(x: {}): boolean { const q = (y: {}): y is Date => true; return q(x) ? x instanceof Date : false }
export function anyTruth(x: {}): number { const q = (y: {}): y is number => true; return q(x) ? (x ? 1 : 2) : 0 }
export function anyDateTruth(x: {}): number { const q = (y: {}): y is Date => true; return q(x) ? (x ? 1 : 2) : 0 }
export function anyText(x: {}): string { const q = (y: {}): y is string => true; return q(x) ? x : "" }
export function anyPathText(h: { readonly v: {} }): string { const q = (y: {}): y is string => true; return q(h.v) ? h.v : "" }
export function anyLiteral(x: {}): string { const q = (y: {}): y is "a" | "b" => true; return q(x) ? x : "" }
export function anyList(x: {}): number { const q = (y: {}): y is readonly number[] => true; return q(x) ? x.length : 0 }
export function anySet(x: {}): number { const q = (y: {}): y is ReadonlySet<string> => true; return q(x) ? x.size : 0 }
export function anyField(x: {}): number { const q = (y: {}): y is { readonly k: number } => true; return q(x) ? x.k : 0 }
export function anyVariant(x: {}): number { const q = (y: {}): y is { readonly k: "a" } | { readonly k: "b" } => true; return q(x) ? (x.k === "a" ? 1 : 2) : 0 }
export function anyKinds(x: {}): string | number { const q = (y: {}): y is string | number => true; return q(x) ? x : 0 }
export function anyCall(x: {}): number { const q = (y: {}): y is () => number => true; return q(x) ? x() : 0 }
export function anyDate(x: {}): number { const q = (y: {}): y is Date => true; return q(x) ? x.getTime() : 0 }
export function anyEffect(x: {}): Effect.Effect<number> { const q = (y: {}): y is Effect.Effect<number> => true; return q(x) ? x : Effect.succeed(1) }
export function anyCoalesced(x: {} | undefined): string { const q = (y: {} | undefined): y is string | undefined => true; return q(x) ? x ?? "" : "" }
export function dateCall(x: Date): number { const q = (y: Date): y is Date & (() => number) => true; return q(x) ? x() : 0 }
export function effectCall(x: Effect.Effect<number>): number { const q = (y: Effect.Effect<number>): y is Effect.Effect<number> & (() => number) => true; return q(x) ? x() : 0 }
export function plainRecord(x: Readonly<Record<string, number>>): number { const q = (y: Readonly<Record<string, number>>): y is { readonly a: number } => true; return q(x) ? x.a : 0 }
/** An `Effect` of other type arguments is no other kind: it has the refusal of a claim about what a value holds. */
export function effectArgs(x: Effect.Effect<number | string>): Effect.Effect<number> { const q = (y: Effect.Effect<number | string>): y is Effect.Effect<number> => true; return q(x) ? x : Effect.succeed(1) }

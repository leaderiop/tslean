type E = { readonly n?: number }
type O = { readonly n?: number | undefined }
const made = (s: string): E => (s === "" ? {} : { n: 1 })
/* A value whose keys are known, read at the type that differs from its own by the `undefined` alone. */
export function local(s: string): string { const a: E = { n: 1 }; const b: O = a; return s + JSON.stringify(b) }
export function result(s: string): string { const b: O = made(s); return JSON.stringify(b) }
export function keys(s: string): number { const b: O = made(s); return Object.keys(b).length }
export function named(s: string): string { const a: Named = { p: s, q: s }; const b: Twin = a; return JSON.stringify(b) }
export function list(s: string): string { const a: readonly E[] = [{ n: 1 }]; const b: readonly O[] = a; return s + JSON.stringify(b) }
export function tuple(s: string): string { const a: readonly [E, string] = [{ n: 1 }, s]; const b: readonly [O, string] = a; return JSON.stringify(b) }
export function nilable(s: string): string { const a: { readonly i?: E } = { i: { n: 1 } }; const b: { readonly i?: O } = a; return s + JSON.stringify(b) }
export function union(s: string): string { const a: readonly VarE[] = [{ k: "a", n: 1 }]; const b: readonly VarO[] = a; return s + JSON.stringify(b) }
export function kinds(s: string): string { const a: readonly (string | E)[] = [{ n: 1 }, s]; const b: readonly (string | O)[] = a; return JSON.stringify(b) }
export function mapped(s: string): number { const a: { readonly m: ReadonlyMap<string, E> } = { m: new Map([[s, { n: 1 }]]) }; const b: { readonly m: ReadonlyMap<string, O> } = a; return Object.keys(b).length }
export function tree(s: string): string { const a: TreeE = { v: 1, sub: [{ v: 2 }] }; const b: TreeO = a; return s + JSON.stringify(b) }
export function instanceKeys(s: string): number { const b: Fields = new Held(s); return Object.keys(b).length }
export interface Named { readonly p?: string; readonly q: string }
export interface Twin { readonly p?: string | undefined; readonly q: string }
type VarE = { readonly k: "a"; readonly n?: number } | { readonly k: "b"; readonly s: string }
type VarO = { readonly k: "a"; readonly n?: number | undefined } | { readonly k: "b"; readonly s: string }
export interface TreeE { readonly v?: number; readonly sub?: readonly TreeE[] }
export interface TreeO { readonly v?: number | undefined; readonly sub?: readonly TreeO[] }
export interface Fields { readonly w: string }
export class Held { readonly w: string; constructor(w: string) { this.w = w } toJSON(): string { return "held" } }
/* The own keys alone: what a field holds does not count. */
export function outerKeys(s: string): number { const a: { readonly i: Named } = { i: { p: s, q: s } }; const b: { readonly i: Turned } = a; return Object.keys(b).length }
/* Variants are paired by their tag, and the other union may have more. */
export function widerUnion(s: string): string { const a: readonly TagA[] = [{ k: "a", s }]; const b: readonly TagB[] = a; return JSON.stringify(b) }

/* Refused: the other record has not the keys of the value, or not in this order, or says nothing of a `toJSON`. */
export function refusedMore(s: string): string { const a: TreeX = { v: 1, sub: [{ v: 2, x: s }] }; const b: TreeO = a; return JSON.stringify(b) }
export function refusedFewer(s: string): string { const a: Fields = { w: s }; const b: Longer = a; return JSON.stringify(b) }
export function refusedName(s: string): string { const a: Named = { p: s, q: s }; const b: Renamed = a; return JSON.stringify(b) }
export function refusedOrder(s: string): string { const a: Named = { p: s, q: s }; const b: Turned = a; return JSON.stringify(b) }
export function refusedRequired(s: string): string { const a: Always = { p: s, q: s }; const b: Twin = a; return JSON.stringify(b) }
export function refusedInner(s: string): string { const a: { readonly i: Named } = { i: { p: s, q: s } }; const b: { readonly i: Turned } = a; return JSON.stringify(b) }
export function refusedTuple(s: string): string { const a: readonly [Named, string] = [{ p: s, q: s }, s]; const b: readonly [Turned, string] = a; return JSON.stringify(b) }
export function refusedVariant(s: string): string { const a: readonly TagA[] = [{ k: "a", s }]; const b: readonly TagR[] = a; return JSON.stringify(b) }
export function refusedInstance(s: string): string { const b: Fields = new Held(s); return JSON.stringify(b) }
export interface TreeX { readonly v?: number; readonly sub?: readonly TreeX[]; readonly x?: string }
export interface Longer { readonly w: string; readonly x?: string }
export interface Renamed { readonly r?: string; readonly q: string }
export interface Turned { readonly q: string; readonly p?: string | undefined }
export interface Always { readonly p: string; readonly q: string }
type TagA = { readonly k: "a"; readonly s: string } | { readonly k: "b"; readonly i: string }
type TagB = { readonly k: "b"; readonly i: string } | { readonly k: "a"; readonly s: string } | { readonly k: "c" }
type TagR = { readonly k: "b"; readonly i: string } | { readonly k: "a"; readonly s: string; readonly t?: string }

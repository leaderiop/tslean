// T-P6-27 (ADR-EL-006 clause (e)): the clause-(e) constructs of packages/front/test/flag-dependent-types.test.ts, as a project
// with noUncheckedIndexedAccess and exactOptionalPropertyTypes off, so the lower-panic sweep reaches the contained reads
// of the clause (the use of an index read, the optional properties of a key-presence operand).
export function needsElement(xs: number[], i: number): number { return xs[i] }
export function unannotatedLocal(xs: number[], i: number): number { const x = xs[i]; return x }
export function strNeedsChar(s: string, i: number): string { return s[i] }
export function elementInArithmetic(xs: number[], i: number): number { return xs[i] + 1 }
export function returnsOption(xs: number[], i: number): number | undefined { return xs[i] }
export function nullish(xs: number[], i: number): number { return xs[i] ?? 0 }
export function nullishParen(xs: number[], i: number): number { return (xs[i]) ?? 0 }
export function isUndefined(xs: number[], i: number): boolean { return xs[i] === undefined }
export function comparesElement(xs: string[], s: string): boolean { return xs.every((x, i) => x === s[i]) }
export function notEqual(xs: number[], i: number, v: number): boolean { return v !== xs[i] }
export function nonNull(xs: number[], i: number): number { return xs[i]! }
export function annotatedLocal(xs: number[], i: number): number | undefined { const y: number | undefined = xs[i]; return y }
export function assignedLocal(xs: number[], i: number): number | undefined { let y: number | undefined; y = xs[i]; return y }
export function strOption(s: string, i: number): string | undefined { return s[i] }
export function optionalArgument(xs: number[], i: number): number { return take(xs[i]) }
function take(v?: number): number { return v ?? -1 }
export function optionElement(xs: (number | undefined)[], i: number): number | undefined { return xs[i] }
export function tupleMember(t: [number, string]): number { return t[0] }
export interface P { readonly a?: number; readonly b: number }
export interface R { readonly a: number; readonly b: number }
export function valueRead(p: P): boolean { return p.a === undefined }
//@ exact p
export function keysOfOptional(p: P): number { return Object.keys(p).length }
//@ exact p
export function valuesOfOptional(p: P): number { return Object.values(p).length }
//@ exact p
export function entriesOfOptional(p: P): number { return Object.entries(p).length }
//@ exact p
export function hasOwnOfOptional(p: P): boolean { return Object.hasOwn(p, "a") }
//@ exact p
export function hasOwnPropertyOfOptional(p: P): boolean { return p.hasOwnProperty("a") }
//@ exact p
export function keysOfRequired(p: R): number { return Object.keys(p).length }
//@ exact p
export function spreadMerge(p: P, q: P): P { return { ...q, ...p } }
//@ exact p
export function spreadUpdate(p: P): P { return { ...p, b: 1 } }
export function inOperator(p: P): boolean { return "a" in p }
export function nullishRight(d: number | undefined, xs: number[], i: number): number { return d ?? xs[i] }
export interface RK { readonly kind: "r"; readonly b: number }
export interface ZK { readonly kind: "z"; readonly z?: number }
//@ exact p
export function keysOfUnion(p: RK | ZK): number { return Object.keys(p).length }

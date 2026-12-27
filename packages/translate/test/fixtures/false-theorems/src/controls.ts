// The neighbour of each unsound program for which the same statement is true in Node, with the same operations where that is
// possible. Its proof is the proof of the false statement.
import { tick } from "../../unsound-programs/src/lib.ts"
import { b6, b7, b8 } from "../../unsound-programs/src/r3.ts"
import { chainFind } from "../../unsound-programs/src/n01.ts"
import { hasBfalse, hasC, lenB } from "../../unsound-programs/src/s03.ts"
interface P { readonly a: number; readonly b: number }
interface Q { readonly a: number }
interface OU { readonly a?: number | undefined }
const zero = 0
const inc1 = (x: number): number => x + 1
const inc2 = (x: number): number => x + 1
export function tupleLength(): number { const t: [number[]] = [[1, 2]]; return t.length }
export function tupleElement(): number { const t: [number[]] = [[1]]; return t[0].length }
export function tupleUndefined(): boolean { const t: [number[]] = [[1, 2]]; return t[0] === undefined }
export function tagPredicate(): string { return b6("A") }
export function tagAsserts(): string { return b7("A") }
export function tagSatisfies(): string { return b8("A") }
export function keyMissing(): boolean { return hasBfalse() }
export function keyMissingLength(): number { return lenB({ a: 0 }) }
export function optionalMissing(): boolean { return hasC({ a: 0 }) }
export function toFixedSame(): boolean { const a = 1; const b = 1; return a.toFixed(2) === b.toFixed(2) }
export function toStringSame(): boolean { const a = 1; const b = 1; return a.toString() === b.toString() }
export function joinSame(): boolean { return [1].join() === [1].join() }
export function jsonIndentSame(): boolean { return JSON.stringify({ a: 1 }, null, 2) === JSON.stringify({ a: 1 }, null, 2) }
function isHalf(x: number): x is 0.5 { return x !== 0 }
function isOne(x: number): x is 1 { return x !== 0 }
const sine = (x: number): boolean => isHalf(x) && Math.sin(x) < Math.sin(x)
const sameText = (x: number, y: number): boolean => (isOne(x) && isOne(y) ? [x].join() === [y].join() : true)
export function sineSame(): boolean { return Math.sin(1) < Math.sin(1) }
export function sinePredicate(): boolean { return sine(200 / 7) }
export function joinPredicate(): boolean { return sameText(0.25, 0.25) }
export function localeSame(): boolean { const a = 1; const b = 1; return a.toLocaleString() === b.toLocaleString() }
export function jsonSame(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { a: 1, b: 2 }; return JSON.stringify(p) === JSON.stringify(q) }
export function jsonIndentRecordSame(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { a: 1, b: 2 }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export function keysSame(): boolean { const p: P = { a: 1, b: 2 }; const q: P = { a: 1, b: 2 }; return Object.keys(p).join() === Object.keys(q).join() }
export function functionTextSame(): boolean { return inc1.toString() === inc2.toString() }
export function frozenSame(): boolean { const b: Q = Object.freeze({ a: 1 }); return Object.isFrozen(b) === Object.isFrozen(b) }
export function hasOwnSame(): boolean { const o: OU = { a: 1 }; const p: OU = { a: 1 }; return Object.hasOwn(o, "a") === Object.hasOwn(p, "a") }
export function missingOf(): number { const xs: string[] = Array.from("ab"); let n = 0; for (const x of xs) if (x === undefined) n++; return n }
export function everyText(): boolean { return Array.from("ab").every((x) => typeof x === "string") }
export function ownAcrossCall(f: (n: number) => void): boolean { const o = { v: 1 }; const a = o.v; f(1); return o.v === a }
export async function ownAcrossAwait(): Promise<number> { const o = { v: 1 }; const a = o.v; await tick(); return o.v - a }
export async function constAcrossAwait(): Promise<number> { const a = zero; await tick(); return zero - a }
export async function narrowedAcrossAwait(v: number | undefined): Promise<string> { if (v !== undefined) { await tick(); return typeof v } return "no" }
export function readZero(): number { return zero }
export function voidDropped(f: () => void): boolean { f(); return true }
export function mapSame(): readonly number[] { return [5, 5].map((x) => x + 1) }
export function chainNil(): string | undefined { return chainFind(undefined) }
const noop = (): void => {}
export function voidKnown(): boolean { return noop() === undefined }
const nothing = (): number | undefined => undefined
export function undefinedOr(): number { return nothing() ?? 3 }

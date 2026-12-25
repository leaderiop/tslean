// T-P6-108: unions of primitive members, with or without a `Date`, and one record. What maps, what each run-time test
// relies on, and what stays refused. The functions run against Node are the translate package's fixture.
import { Far } from "./local.ts"

export interface Opts {
  readonly text: string
  readonly size?: number
}
export interface Mutable {
  text: string
}
export interface Wider {
  readonly text: string
  readonly size?: number
  readonly extra: boolean
}
export interface Narrower {
  readonly text: string
}

// --- mapped ---
export function textFirst(x: string | Opts): boolean {
  return typeof x === "string"
}
export function recordFirst(x: Opts | string): boolean {
  return typeof x === "string"
}
export function dated(x: Date | Opts | string): boolean {
  return x instanceof Date
}
export function dateOnly(x: Date | Mutable): boolean {
  return x instanceof Date
}
export function flag(x: boolean | Opts | bigint): string {
  return typeof x
}
export function inline(x: number | { readonly days?: number }): boolean {
  return typeof x === "number"
}
export function absent(x: string | Opts | null): boolean {
  return Array.isArray(x)
}
/** A record class, of this module and of another. */
export class Near {
  readonly near: number
  constructor(near: number) {
    this.near = near
  }
}
export function classes(x: string | Near, y: number | Far): boolean {
  return typeof x === "string" && typeof y === "number"
}
export interface Even {
  readonly next: string | Odd
}
export interface Odd {
  readonly back: Even
}
export function mutual(x: Even): boolean {
  return typeof x.next === "string"
}
// Two unions whose records differ, and a name the module declares itself.
export function sameKinds(x: string | Opts, y: string | Narrower): boolean {
  return typeof x === typeof y
}
export type NumberOrOpts = string
export function takenName(x: number | Opts, y: NumberOrOpts): boolean {
  return typeof x === "number" && y === ""
}

// --- the located reliances ---
export function threeTests(x: string | Date | Opts): boolean {
  if (typeof x === "string") return true
  if (x instanceof Date) return false
  return x.text === ""
}
export function noTest(x: string | Opts): boolean {
  return x ? true : false
}
export function callsOne(x: string): boolean {
  return textFirst(x)
}
export function isAbsent(x: string | Opts | undefined): boolean {
  return x === undefined
}
export function plainTests(x: string | Date, y: string | number): boolean {
  return typeof x === "string" && typeof y === "string"
}

// --- a record a member is assignable to, and other object members ---
export function lengthOf(x: string | { readonly length: number }): boolean {
  return typeof x === "string"
}
export function optionalLength(x: string | { readonly length?: number }): boolean {
  return typeof x === "string"
}
export function emptyRecord(x: number | {}): boolean {
  return typeof x === "number"
}
export function fixedOf(x: number | { toFixed(): string }): boolean {
  return typeof x === "number"
}
export function timeOf(x: string | Date | { getTime(): number }): boolean {
  return x instanceof Date
}
export function twoRecords(x: string | Opts | Mutable): boolean {
  return typeof x === "string"
}
export function dateTwoRecords(x: Date | Opts | { readonly text: string }): boolean {
  return x instanceof Date
}
export function besideArray(x: string | string[] | Opts): boolean {
  return typeof x === "string"
}
export function besideMap(x: string | Map<string, number>): boolean {
  return typeof x === "string"
}
export function besideFunction(x: string | (() => number)): boolean {
  return typeof x === "string"
}
export function besideDictionary(x: string | Record<string, number>): boolean {
  return typeof x === "string"
}
export interface Callable {
  (): number
  readonly text: string
}
export function besideCallable(x: string | Callable): boolean {
  return typeof x === "string"
}
export function besideLiteral(x: "auto" | Opts): boolean {
  return typeof x === "string"
}
export function besideNumberLiteral(x: string | 1 | 2 | Opts): boolean {
  return typeof x === "string"
}
export function besideBigintLiteral(x: 1n | Opts): boolean {
  return typeof x === "bigint"
}
/** The mapping tried for the member is rolled back: no record of the map's values stays declared. */
export function besideRecordMap(x: string | Map<string, { readonly undone: number }>): boolean {
  return typeof x === "string"
}
/** A member that is neither a primitive kind of the union nor an object. */
export function besideSymbol(x: string | symbol): boolean {
  return typeof x === "string"
}
/** The record's own refusal is the union's. */
export interface Broken {
  readonly bad: symbol
}
export function besideBroken(x: string | Broken): boolean {
  return typeof x === "string"
}

/** A record refused after it is declared (it recurses through a function) takes the union with it. */
export interface Loop {
  readonly again: (x: Loop) => number
}
export type TextOrLoop = string | Loop

// --- uses that need an identity, one kind, or a write ---
export function same(x: string | Opts, y: string | Opts): boolean {
  return x === y
}
export function shown(x: string | Opts): string {
  return `${x}`
}
export function less(x: number | Opts, y: number | Opts): boolean {
  return x < y
}
export function member(xs: readonly (string | Opts)[], x: string | Opts): boolean {
  return xs.includes(x)
}
export function asKey(x: string | Opts): Set<string | Opts> {
  return new Set([x])
}
export function notADate(x: string | Opts): boolean {
  return x instanceof Date
}
export function sharedRead(x: string | Opts): string {
  return x.toString()
}
export function setField(x: string | Mutable): void {
  if (typeof x === "object") x.text = "changed"
}
export function setAlias(x: string | Mutable): string {
  if (typeof x === "string") return x
  const y = x
  y.text = "changed"
  return x.text
}
export function setLocal(m: Mutable): string {
  const u: string | Mutable = m
  m.text = "changed"
  return typeof u === "string" ? u : u.text
}

// --- flows into the record member ---
export function intoRecord(xs: string[]): string {
  return kind(xs as readonly string[])
}
function kind(x: number | { readonly length: number }): string {
  return typeof x
}
export function functionInto(f: (a: number) => number): string {
  return kind(f)
}
export function stringInto(s: string): string {
  return kind(s)
}
export function dateInto(d: Date): string {
  return timed(d)
}
function timed(x: string | { getTime(): number }): string {
  return typeof x
}
export function elementsInto(xs: string[][]): number {
  const ys: (number | { readonly length: number })[] = xs
  return ys.length
}
export function unionInto(x: number | string): string {
  return kind(x)
}
export function widened(n: Narrower): string {
  return sized(n)
}
export function widenedUnion(n: string | Narrower): string {
  return sized(n)
}
export function sized(x: string | Opts): string {
  return typeof x === "string" ? x : `${x.size ?? 0}`
}
export function fresh(b: boolean, s: string): string {
  return sized(b ? s : { text: s })
}
export function narrowedRecord(w: Wider): string {
  return sized(w)
}
export function classInto(w: { readonly near: number; readonly more: string }): string | Near {
  return w
}
export function classUnionInto(w: string | { readonly near: number; readonly more: string }): string | Near {
  return w
}
export function classesInto(ws: { readonly near: number; readonly more: string }[]): (string | Near)[] {
  return ws
}
export function classUnionsInto(ws: (string | { readonly near: number; readonly more: string })[]): (string | Near)[] {
  return ws
}
/** An array of strings where the union has a `Date`: their `typeof` is one, and the array lands at the record. */
export function popped(x: string | Date | { readonly pop: () => string | undefined }): boolean {
  return x instanceof Date
}
export function arrayBesideDate(x: string | string[]): boolean {
  return popped(x)
}
/** A supplied function hands its callback a value of any type, which would land at the union's record. */
export function replaced(s: string): string {
  return s.replace("a", (m: string, at: string | Opts) => (typeof at === "string" ? m : at.text))
}
export function castIn(w: unknown): string | Opts {
  return w as string | Opts
}
export function castOut(x: string | Opts): Opts {
  return x as Opts
}
/** Every member of the union is assignable to the target, whose record is not the union's own. */
export function unionIntoRecord(x: string | { readonly length: number; readonly a: number }): number {
  return lengthRecord(x)
}
export function lengthRecord(x: { readonly length: number }): number {
  return x.length
}
/** One arm is a literal, the other a value from elsewhere. */
export function freshOrGiven(b: boolean, n: Narrower): string {
  return sized(b ? n : { text: "t" })
}
export function emptyLiteral(): boolean {
  return inline({})
}
/** One arm is the string member, the other a value from elsewhere: the conditional is typed `string | Narrower`. */
export function textOrGiven(b: boolean, s: string, n: Narrower): string {
  return sized(b ? s : n)
}
/** A value that is no object record, below the record member. */
export interface Sz {
  readonly l: { readonly length: number }
}
export function nested(x: string | Sz): boolean {
  return typeof x === "string"
}
export function arrayBelow(p: { readonly l: string[] }): boolean {
  return nested(p)
}
export function arrayBelowUnion(p: string | { readonly l: string[] }): boolean {
  return nested(p)
}
/** A cast to a tagged union that holds the record: the string member is none of its variants. */
export interface VA {
  readonly tag: "a"
}
export interface VB {
  readonly tag: "b"
}
export function castToTagged(x: string | VA): VA | VB {
  return x as VA | VB
}

// --- a record that holds an `unknown` value ---
export interface Bag {
  readonly text: string
  readonly value: unknown
}
export function bagText(x: string | Bag): string {
  return typeof x === "string" ? x : x.text
}
export function bagValue(x: string | Bag): boolean {
  return typeof x === "string" ? false : x.value ? true : false
}
export const LOADED_BAG: string | Bag = { text: "a", value: 1 }
/** A set of `unknown` values has no admitted shape, whichever member of the union holds it. */
export function bagSet(x: string | { readonly s: Set<unknown> }): boolean {
  return typeof x === "string"
}

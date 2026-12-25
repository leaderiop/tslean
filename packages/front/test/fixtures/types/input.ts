import { Schema } from "effect"
import type { Gone } from "./gone-module.ts"

export interface Point {
  readonly x: number
  readonly y: number
}

export interface User {
  id: number
  nick?: string
}

export type Color = "red" | "green" | "blue"

export type MaybePoint = Point | undefined

export type Pair = [string, number]

export type Lookup = Record<string, number>

export type NumSet = Set<number>

export type StringList = ReadonlyArray<string>

export type Handler = (x: number, y: string) => boolean

export type Merged = Point & { readonly z: number }

export interface SelfRef {
  value: number
  next?: SelfRef
}

export type SelfMap = Map<string, SelfRef>

// T-P0-29: recursion THROUGH a Map value / a function type is refused
// (TSL-E109); an alias that merely holds a recursive interface in a Map is not
// part of a cycle and maps.
export interface MapTree {
  readonly kids: ReadonlyMap<string, MapTree>
}
export interface FnChain {
  readonly next: (n: number) => FnChain
}

export interface BadKeyMap {
  m: Map<Point, number>
}

export type BadUnion = string | Point | readonly Point[]

export type Tpl = `id-${number}`

export type Never2 = never

export type NoRest = [string, ...number[]]

// T-CHK-03: a fixed tuple parameter and a tuple with optional and rest
// members, mapped through the adapter's decoded element kinds.
export function firstOf(p: [number, string]): number {
  return p[0]
}
export function lastOf(p: [number, string?, ...boolean[]]): number {
  return p[0]
}

// T-CHK-03: `Record<string, number>` is a mapped type with no target; the
// mapper reads the `mapped` type fact.
export interface Counts {
  readonly counts: Record<string, number>
}
export function useCounts(m: Record<string, number>): number {
  return m["a"] ?? 0
}

export const RuleEffect = Schema.Literals(["Permit", "Deny"])
export type RuleEffect = typeof RuleEffect.Type

export enum Color2 {
  Red = "red",
  Green = "green",
}

/** Refused TSL-E107: a mutable field is outside the record+methods shape (T-P6-09 admits `readonly tag = "x"`). */
export class WithHeritage {
  tag = "x"
}

export interface TakesAny {
  a: any
}

export interface TakesUnknown {
  a: unknown
}

export interface TakesSymbol {
  s: symbol
}

export enum Mixed {
  A = 1,
}

export interface MixedEnumUser {
  m: Mixed
}

export const Obligation = Schema.Struct({
  id: Schema.String,
  amount: Schema.Number,
})
export type Obligation = typeof Obligation.Type

export function takesAny(a: any): void {}
export function takesUnknown(a: unknown): void {}
export function takesSymbol(s: symbol): void {}

export interface NumIndex {
  [key: number]: string
}

export type BadIntersection = Point & string

export type Cond<T> = T extends string ? "yes" : "no"
export function condReturn<T>(x: T): Cond<T> {
  throw new Error("unreachable")
}

export type Ids<T> = { [K in keyof T]: number }
export function mappedReturn<T>(x: T): Ids<T> {
  throw new Error("unreachable")
}

export type Wrapped<T> = { value: T }
export function wrapReturn<T>(): Wrapped<T> {
  throw new Error("unreachable")
}

export type Deep = { a: { a: { a: { a: { a: { a: { a: { a: { a: { a: { a: number } } } } } } } } } } }

// T-CHK-03 (review R1/R2): types carrying the checker's `Any` bit, and the three
// shapes of enum type that reach the mapper without having been collected.
export function takesGone(g: Gone): void {
  void g
}
// @ts-ignore -- `intrinsic` is compiler-provided only inside the lib
export type Intr = intrinsic
export function takesIntr(i: Intr): void {
  void i
}
export enum Pair2 {
  A = "a",
  B = "b",
}
export enum Computed {
  A = "x".length,
}
export function takesUnionEnum(e: Pair2): void {
  void e
}
export function takesEnumMember(e: Pair2.A): void {
  void e
}
export function takesComputedEnum(e: Computed): void {
  void e
}

// T-CHK-26: non-string enums declared in the project are refused at
// collection (TSL-E114); every reference to one — a record field, a function
// parameter, a union member (here a parameter union) — re-refuses by kind and never becomes a `ref` to
// the absent declaration. A string enum and a single-member numeric enum are
// the controls.
export enum Many {
  A = 1,
  B = 2,
  C = 3,
}
export enum Hetero {
  N = 1,
  S = "s",
}
export const enum Konst {
  X = 1,
  Y = 2,
}
export enum Single {
  Only = 7,
}
export interface ManyUser {
  readonly many: Many
  readonly hetero: Hetero
  readonly konst: Konst
  readonly single: Single
  readonly text: Color2
}
export function takesMany(e: Many): void {
  void e
}
export function takesHetero(e: Hetero): void {
  void e
}
export function takesKonst(e: Konst): void {
  void e
}
export function takesSingle(e: Single): void {
  void e
}
export function takesText(e: Color2): void {
  void e
}
export function takesManyUnion(e: Many | undefined): void {
  void e
}
export function takesHeteroUnion(e: Hetero | string): void {
  void e
}
export function takesKonstUnion(e: Konst | null): void {
  void e
}
export function takesSingleUnion(e: Single | undefined): void {
  void e
}
export function takesTextUnion(e: Color2 | undefined): void {
  void e
}
// T-CHK-26: an interface that shares its name with a refused enum's member
// (`Konst.Y`) is no enum member: inside a union it still maps.
export interface Y {
  readonly kind: "y"
  readonly v: number
}
export interface Z {
  readonly kind: "z"
}
export function takesYOrZ(e: Y | Z): void {
  void e
}

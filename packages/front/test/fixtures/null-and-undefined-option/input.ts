// T-P6-56: a value whose type holds both `null` and `undefined` (`x?: T | null`, `T | null | undefined`).
// Each function is run by packages/translate/test/null-and-undefined-option.test.ts against Node, over
// `undefined`, `null` and present values.

export type Maybe = number | null

// `===` / `!==` against both nils (`==` stays refused, TSL-E200).
export function isUndef(x?: number | null): boolean {
  return x === undefined
}
export function isNull(x?: number | null): boolean {
  return x === null
}
export function notUndef(x?: number | null): boolean {
  return x !== undefined
}
export function notNull(x?: number | null): boolean {
  return undefined !== x && null !== x
}
// Truthiness: both nils are falsy, a present value as itself.
export function truthy(x?: number | null): boolean {
  return x ? true : false
}
export function falsy(x?: string | null): boolean {
  return !x
}
export function branch(x?: Maybe): number {
  if (x) return 1
  return 0
}

// `??`: both nils select the right operand, a present value is kept (`0` included).
export function orZero(x?: number | null): number {
  return x ?? 0
}
export function orName(x: string | null | undefined): string {
  return x ?? "anon"
}

// Which nil: narrowing by each test in turn.
export function which(x?: number | null): string {
  if (x === undefined) return "undefined"
  if (x === null) return "null"
  return "value"
}
export function plusOne(x?: number | null): number {
  if (x === undefined || x === null) return -1
  return x + 1
}
export function nullOr(x?: number | null): number | null {
  if (x === undefined) return null
  return x
}
export function undefOr(x?: number | null): number | undefined {
  if (x === null) return undefined
  return x
}

// Building one: from a present value, `null`, `undefined`, a `T | null` and a `T | undefined`.
export function pick(k: number): number | null | undefined {
  if (k === 0) return undefined
  if (k === 1) return null
  return k
}
export function relay(x?: number | null): number | null | undefined {
  return x
}
export function fromNull(x: number | null): string {
  return which(x)
}
export function fromUndef(x: number | undefined): string {
  return which(x)
}
export function omitted(): string {
  return which()
}
export function passNull(): string {
  return which(null)
}
export function passValue(n: number): string {
  return which(n)
}
export function roundTrip(k: number): string {
  return which(pick(k))
}

// `?.` on a record that may be either nil.
export interface Box {
  readonly n: number
}
export function boxN(b?: Box | null): number | undefined {
  return b?.n
}
export function boxOr(b?: Box | null): number {
  return b?.n ?? -1
}

// Default-parameter interaction (T-P6-31): `null` never selects the default, `undefined` does.
export function withDefault(x: number | null = 5): string {
  return x === null ? "null" : `${x}`
}
export function withDefaultOmit(): string {
  return withDefault()
}
export function withDefaultNull(): string {
  return withDefault(null)
}

// Callers that build each case in TypeScript (`k`: 0 is `undefined`, 1 is `null`, any other number a present value).
export function boxNOf(k: number): number | undefined {
  return boxN(k === 0 ? undefined : k === 1 ? null : { n: k })
}
export function boxOrOf(k: number): number {
  const b: Box | null | undefined = k === 0 ? undefined : k === 1 ? null : { n: k }
  return boxOr(b)
}
export function withDefaultGiven(n: number): string {
  return withDefault(n)
}

// `??` with a right operand that may fail (a call), and `||` over the both-option.
export function fallback(n: number): number {
  if (n < 0) throw new Error("negative")
  return n * 2
}
export function orCall(x?: number | null): number {
  return x ?? fallback(3)
}
export function orFive(x?: number | null): number {
  return x || 5
}

// Falling off the end of a `T | null | undefined` function returns `undefined`.
export function fallsOff(k: number): number | null | undefined {
  if (k === 1) return null
  if (k > 1) return k
}

// A callee that may be either nil, called where the checker narrowed both away.
export function callOr(f: ((n: number) => number) | null | undefined, n: number): number {
  return f ? f(n) : -1
}
export function double(n: number): number {
  return n * 2
}
export function callOrOf(k: number): number {
  return callOr(k === 0 ? undefined : k === 1 ? null : double, k)
}

// A field declared `T | null | undefined` (not optional) read where the checker narrowed it (review F1): the field
// holds the three-case carrier whatever type the read is narrowed to, as a local declared both does.
export interface Slot {
  readonly f: number | null | undefined
}
export interface Outer {
  readonly s: Slot
}
export function fieldIsNull(x?: number | null): boolean {
  const r: Slot = { f: x }
  return r.f !== undefined && r.f === null
}
export function fieldIsUndef(x?: number | null): boolean {
  const r: Slot = { f: x }
  return r.f !== null && r.f === undefined
}
export function fieldPlusOne(x?: number | null): number {
  const r: Slot = { f: x }
  return r.f !== undefined && r.f !== null ? r.f + 1 : 0
}
export function fieldTruthy(x?: number | null): number {
  const r: Slot = { f: x }
  if (r.f) return r.f
  return -1
}
export function fieldNotUndef(x?: number | null): number | null {
  const r: Slot = { f: x }
  return r.f !== undefined ? r.f : 0
}
export function fieldNotNull(x?: number | null): number | undefined {
  const r: Slot = { f: x }
  return r.f !== null ? r.f : 0
}
export function fieldNested(x?: number | null): number {
  const o: Outer = { s: { f: x } }
  if (o.s.f === undefined) return -2
  if (o.s.f === null) return -1
  return o.s.f * 2
}
export function fieldWhole(x?: number | null): number | null | undefined {
  const r: Slot = { f: x }
  return r.f
}
export function fieldNullArm(x?: number | null): number | null {
  const r: Slot = { f: x }
  return r.f === null ? r.f : 0
}
export function fieldUndefArm(x?: number | null): number | undefined {
  const r: Slot = { f: x }
  return r.f === undefined ? r.f : 1
}
// A tuple member declared `T | null | undefined`, read at a literal index where the checker narrowed it.
export function memberPlusOne(x?: number | null): number {
  const t: [string, number | null | undefined] = ["a", x]
  return t[1] !== undefined && t[1] !== null ? t[1] + 1 : -1
}
export function memberNotUndef(x?: number | null): number | null {
  const t: [string, number | null | undefined] = ["a", x]
  return t[1] !== undefined ? t[1] : 7
}
export function memberIsNull(x?: number | null): boolean {
  const t: [string, number | null | undefined] = ["a", x]
  return t[1] !== undefined && t[1] === null
}
// A field declared as a union of records or nils, read at one of its variants once both nils are narrowed away
// (review F3): the variant is extracted from the carrier's payload (`val?`), never from the carrier itself.
export interface VariantA {
  readonly _tag: "A"
  readonly a: number
}
export interface VariantB {
  readonly _tag: "B"
  readonly b: number
}
export interface VariantSlot {
  readonly f: VariantA | VariantB | null | undefined
}
export function tagField(k: number): number {
  const r: VariantSlot = { f: k === 0 ? undefined : k === 1 ? null : k === 2 ? { _tag: "A", a: 5 } : { _tag: "B", b: 6 } }
  if (r.f === undefined) return -2
  if (r.f === null) return -1
  return r.f._tag === "A" ? r.f.a : r.f.b
}
// A field declared as a union of primitives or nils, read at one of its `typeof` members once both nils are narrowed
// away (review F3): the member is extracted from the carrier's payload (`val?`).
export interface PrimSlot {
  readonly f: string | number | null | undefined
}
export function typeofAfterNils(x?: string | number | null): number {
  const r: PrimSlot = { f: x }
  if (r.f === undefined || r.f === null) return -1
  return typeof r.f === "number" ? r.f + 1 : r.f.length
}

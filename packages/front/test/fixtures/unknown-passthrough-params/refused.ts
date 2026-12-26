// T-P0-46: the uses of a passed-through `unknown` value that stay refused.
import type { CustomPolicy, Envelope } from "./input.ts"

// The read of an optional `unknown` field: an absent key and a key present with `undefined` read alike.
export const paramsOf = (c: CustomPolicy): unknown => c.params

// A field the ES library declares (`Error`'s `cause?: unknown`).
export interface Failure extends Error {
  readonly code: number
}

export const failureCode = (f: Failure): number => f.code

// A property no declaration spells (a mapped type's).
export type Keyed = Record<"a" | "b", unknown>

export const keyedA = (k: Keyed): unknown => k.a

// A generic instance holding `unknown`.
export interface Box<T> {
  readonly value: T
}

export const unbox = (b: Box<unknown>): unknown => b.value

// A set of `unknown` values (SameValueZero over the carrier is not decided for an object).
export const setSize = (s: ReadonlySet<unknown>): number => s.size

// A module constant holding an `unknown` value.
export const defaultEnvelope: Envelope = { id: 0, payload: 1 }

// A read of the bag.
export const attribute = (bag: Readonly<Record<string, unknown>>): unknown => bag["k"]

// An array literal of bare `unknown` values: extracted since T-P6-218.
export const listed = (v: unknown): readonly unknown[] => [v]

// Two records holding `unknown` compared by identity.
export const sameEnvelope = (a: Envelope, b: Envelope): boolean => a === b

// Truthiness of a passed-through value.
export const payloadTruthy = (e: Envelope): boolean => (e.payload ? true : false)

// A generic instance holding a passthrough record (the type mapper's nested check, not the field's own).
export const unboxEnvelope = (b: Box<Envelope>): number => b.value.id

// A record class with a field typed `unknown`: the class's type is refused, and its constructor's literal stores the
// value nowhere the model has.
export class Slot {
  readonly value: unknown
  readonly n: number
  constructor(value: unknown, n: number) {
    this.value = value
    this.n = n
  }
  size(): number {
    return this.n
  }
}

// A union member and an intersection that carry the ES library's `cause?: unknown`.
export interface FailA extends Error {
  readonly _tag: "A"
}

export interface FailB {
  readonly _tag: "B"
}

export const failTag = (f: FailA | FailB): string => f._tag

export const bothCode = (b: Error & { readonly code: number }): number => b.code

// A union with one variant that holds `unknown` in a shape that is no passthrough (a set) and one that is.
export interface HasSet {
  readonly _tag: "S"
  readonly s: ReadonlySet<unknown>
}

export interface HasU {
  readonly _tag: "U"
  readonly u: unknown
}

export const suTag = (x: HasSet | HasU): string => x._tag

// A read through an optional chain is judged as the read of the value itself (T-P6-210): an optional `unknown` field of a
// record, and a property of the bag.
export const optionalParams = (c: CustomPolicy | undefined): unknown => c?.params

export const optionalAttribute = (bag: Readonly<Record<string, unknown>> | undefined): unknown => bag?.["k"]

// An option of a shape that is no passthrough (a record holding a set), as a parameter and as a local.
export const optionalHasSet = (h: HasSet | undefined): number => (h === undefined ? 0 : 1)

export const localHasSet = (): number => {
  const h: HasSet | undefined = undefined
  return h === undefined ? 0 : 1
}

// A spread update whose literal holds `unknown` in a shape that is no passthrough (its base, a call's result, holds a set)
// under a result type that holds none: the base is refused at the spread, not only where it is made.
export const makeHasSet = (): HasSet => ({ _tag: "S", s: new Set<unknown>() })

export const spreadHasSet = (): { readonly _tag: string } => ({ ...makeHasSet(), _tag: "S" })

// `admittedShape` asks EVERY part of a tuple, a callback and a map, and the element of a list, to be a passthrough shape:
// one passthrough part (the carrier) beside one that is not (a record holding a set) refuses the whole.
export const tupleHasSet = (_t: readonly [HasSet, unknown]): number => 1

export const callbackParamHasSet = (_f: (h: HasSet, u: unknown) => number): number => 1

export const callbackResultHasSet = (_f: (u: unknown) => HasSet): number => 1

export const listHasSet = (xs: readonly HasSet[]): number => xs.length

export const localListHasSet = (): number => {
  const xs: readonly HasSet[] = []
  return xs.length
}

export const mapHasSet = (_m: Readonly<Record<string, HasSet>>): number => 1

// A spread update whose literal is no passthrough record (it holds a set) under an inspection (`typeof`), over a base
// that holds no `unknown`: the field holding `unknown` is refused at the field, which nothing else refuses first.
export interface Plain {
  readonly id: number
}

export const spreadFieldHasSet = (p: Plain, u: unknown): boolean => typeof { ...p, payload: u, s: new Set<unknown>() } === "object"

// A merged literal (a conditional spread) that is no passthrough record (one arm holds a set) under an inspection
// (`typeof`): its spread source holds `unknown` (an `Envelope`), refused at the spread source, not at a later field.
export const mergeSpreadHasSet = (e: Envelope, c: boolean): boolean => typeof { ...e, ...(c ? { s: new Set<unknown>() } : {}) } === "object"

// The `.length` of a list whose element holds `unknown` in a shape that is no passthrough (a record holding a set),
// reached through a call result: refused at the `.length` read itself, not only by the dependency on `makeList`.
export const makeList = (): readonly HasSet[] => []

export const listLen = (): number => makeList().length

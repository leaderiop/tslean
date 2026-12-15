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

// An array literal of bare `unknown` values.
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

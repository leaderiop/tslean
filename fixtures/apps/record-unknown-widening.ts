/**
 * §93 pilot (CCR-EL-076) — `Readonly<T>`/`Record<string, unknown>` type
 * widening (SUB-R-184, E012), qadi's own `Resource.ts`/`Obligation.ts`/
 * `AuthSubject.ts` idiom: an open, string-keyed, never-further-inspected
 * bag of unknown-shaped values, spelled directly in plain TypeScript
 * rather than through a `Schema.Record(Schema.String, Schema.Unknown)`
 * const (the CCR-EL-067 struct-alias idiom's own field-level sibling).
 *
 * `Readonly<T>` is TypeScript-only immutability — no runtime meaning,
 * erases to `T`'s own resolved type. `Record<string, unknown>` maps to the
 * SAME CCR-EL-061 opaque `Unknown` axiom `Schema.Record(Schema.String,
 * Schema.Unknown)` already maps to — the plain-TypeScript spelling of the
 * identical "open bag" shape. Composes: `Readonly<Record<string,
 * unknown>>` unwraps through `Readonly` first, then resolves `Record`.
 *
 * `stamp`/`resourceIdentity` are SYNTHETIC demos (curated out real qadi's
 * `obligation`'s default-valued `attributes` param, a separate,
 * still-unbuilt shape), not byte-faithful mirrors of a specific real qadi
 * function — the same honest disclosure CCR-EL-066/067/068's own fixtures
 * make.
 */

export type Resource = Readonly<Record<string, unknown>>

export interface Stamped {
  readonly id: string
  readonly attributes: Readonly<Record<string, unknown>>
}

export const stamp = (id: string, attributes: Readonly<Record<string, unknown>>): Stamped => ({ id, attributes })

export const resourceIdentity = (self: Resource): Resource => self

/**
 * §93 pilot — INV-PILOT-017 (CCR-EL-067): the second slice of "generic type
 * machinery" (E012) — `typeof X.Type` where `X` is a `Schema.Struct({…})`,
 * qadi's own `Obligation`/`Signature` idiom (Obligation.ts, Signature.ts).
 *
 * Each field's own schema maps structurally (SUB-R-175): `Schema.String`/
 * `Schema.Boolean`/`Schema.Number` to the obvious scalar; `Schema.optional`
 * to `Option`; a `Schema.String`-rooted builder chain (branded/refined
 * strings, `Signature.signerId`'s own idiom) to `String`; `Schema.Unknown`
 * and `Schema.Record(Schema.String, Schema.Unknown)` (an open, never-
 * further-inspected attribute bag, `Obligation.attributes`'s own idiom) to
 * the CCR-EL-061 opaque `Unknown` axiom — the same reasoning `hasCustom`'s
 * `params?: unknown` already established, applied to a struct FIELD instead
 * of a function parameter. Any field whose schema doesn't resolve this way
 * (a nested `Schema.Struct`/`Schema.Union`/array schema) still refuses the
 * WHOLE alias (E012) — a partial interface would silently misrepresent the
 * real shape.
 *
 * `describeObligation`/`describeSignature` are SYNTHETIC demos, not
 * byte-faithful to a specific real qadi function — the same honest
 * disclosure CCR-EL-066's own fixture makes.
 */
import * as Schema from "effect/Schema"

const Obligation = Schema.Struct({
  id: Schema.String,
  attributes: Schema.Record(Schema.String, Schema.Unknown),
  advisory: Schema.Boolean,
})
export type Obligation = typeof Obligation.Type

const segmentBrand = (tag: string) => Schema.String.check(Schema.isPattern(/^[a-z]+$/)).pipe(Schema.brand(tag))

const Signature = Schema.Struct({
  signerId: segmentBrand("SubjectId"),
  meaning: Schema.String,
  signerRole: Schema.optional(Schema.String),
  signedAt: Schema.Number,
})
export type Signature = typeof Signature.Type

export const describeObligation = (o: Obligation): string => (o.advisory ? `advisory: ${o.id}` : `binding: ${o.id}`)

export const describeSignature = (s: Signature): string => `${s.signerId} attested ${s.meaning} at ${s.signedAt}`

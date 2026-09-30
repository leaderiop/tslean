// T-P3-15 review: a non-record value handed to an Effect adapter call whose
// resolved signature expects a record: refused at the argument (TSL-E305).
import { Effect } from "effect"

export interface Len { readonly length: number }
export interface Rule { readonly a: number }

export const nrEffectSucceed = (xs: ReadonlyArray<number>) => Effect.succeed<Len>(xs)
export const nrEffectMapCallback = (xs: ReadonlyArray<number>) => Effect.map(Effect.succeed(xs), (l: Len) => ({ ...l }))
/** A record through the same call: not a non-record flow. */
export const effectRecordSucceed = (r: Rule) => Effect.succeed<Rule>(r)

import { Effect, Exit, Schema } from "effect"
// The ONLY import of Effect's unstable arbitrary module in the repository (T-P5-07 Pitfalls: `unstable` Effect APIs can
// move before Effect 4 is final). Every use goes through the wrappers below, and the version is pinned
// (`PINNED_EFFECT_VERSION`, checked by `packages/drt/test/schema.test.ts` against the installed package).
import { Arbitrary } from "effect/unstable/arbitrary"

/** What ts-lean asks of an Effect schema (review I13, T-P5-07): values of its decoded type, and whether a value is one. A schema runs code of the program
 * (its checks), so this runs in the thread of `schema-thread.ts` and never in the one that compares and writes the report (T-P6-868).
 *
 * `effect/unstable/arbitrary` is Effect's own Arbitrary, not fast-check: an `Arbitrary.Arbitrary<A>` is sampled with
 * `Arbitrary.sampleEffect(arb, { seed, count, size })`, an Effect that is synchronous for a schema without services and deterministic in its
 * seed (the first k values of a seed are the same for every `count ≥ k`).
 *
 * A schema whose checks reject too many candidates fails the sample with Effect's `SampleError`; it is thrown here as a `SchemaSampleError`,
 * never replaced by an unchecked value. */

/** The Effect version the unstable arbitrary API was read against (`node_modules/effect/package.json`). */
export const PINNED_EFFECT_VERSION = "4.0.0-rc.117"

/** A schema that values can be drawn from: any Effect Schema. */
export type AnySchema = Schema.Top

/** Sampling options: `seed` and `count` are required for a reproducible sample; `size` is Effect's size hint. */
export interface SampleOptions {
  readonly seed: number
  readonly count: number
  readonly size?: number
}

/** The schema's checks rejected too many generated candidates (Effect's `SampleError`). */
export class SchemaSampleError extends Error {
  readonly seed: number
  constructor(seed: number, detail: string) {
    super(`ts-lean drt: the schema sampler gave up (seed ${seed}): ${detail}`)
    this.name = "SchemaSampleError"
    this.seed = seed
  }
}

const arbitraries = new WeakMap<AnySchema, Arbitrary.Arbitrary<unknown>>()

/** Effect's Arbitrary of a schema, built once per schema object. */
function effectArbitrary(schema: AnySchema): Arbitrary.Arbitrary<unknown> {
  let arb = arbitraries.get(schema)
  if (arb === undefined) {
    arb = Arbitrary.schema(schema) as Arbitrary.Arbitrary<unknown>
    arbitraries.set(schema, arb)
  }
  return arb
}

/** `count` values of the schema's decoded type, deterministic in `seed`. */
export function sampleSchema<S extends AnySchema>(schema: S, options: SampleOptions): ReadonlyArray<S["Type"]> {
  const exit = Effect.runSyncExit(Arbitrary.sampleEffect(effectArbitrary(schema), options.size === undefined ? { seed: options.seed, count: options.count } : { seed: options.seed, count: options.count, size: options.size }))
  if (Exit.isSuccess(exit)) return exit.value as ReadonlyArray<S["Type"]>
  throw new SchemaSampleError(options.seed, String(exit.cause))
}

/** Whether a value is in the schema's domain: the schema's own validator over
 * its decoded type (`Schema.is`), checks and brands included. */
export function inSchemaDomain(schema: AnySchema, value: unknown): boolean {
  return Schema.is(schema)(value)
}

/** Whether the export of a module is an Effect Schema. */
export const isSchema = (value: unknown): value is AnySchema => Schema.isSchema(value)

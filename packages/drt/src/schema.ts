import { pathToFileURL } from "node:url"
import * as fc from "fast-check"
import { Effect, Exit, Schema } from "effect"
// The ONLY import of Effect's unstable arbitrary module in the repository (T-P5-07 Pitfalls: `unstable` Effect APIs can
// move before Effect 4 is final). Every use goes through the wrappers below, and the version is pinned
// (`PINNED_EFFECT_VERSION`, checked by `packages/drt/test/schema.test.ts` against the installed package).
import { Arbitrary } from "effect/unstable/arbitrary"
import type { TsirType, ValueCodec } from "@ts-lean/tsir"
import { arbitraryFor, type ArbitraryOptions } from "./arbitrary.ts"

/** Effect Schema as input domains (T-P5-07, EL-COMP-011 §6, ADR-EL-014).
 *
 * A verified function whose parameter is declared with a schema's decoded type
 * (`typeof S.Type`: what `Schema.decodeUnknown…(S)` hands its caller; the front
 * end finds them, `schemaInputDomains` in `packages/front/src/adapters/effect.ts`)
 * has a narrower input domain than its TSIR type: the type mapper keeps the
 * shape and drops the schema's checks (a `Schema.isPattern`, a brand, a bound).
 * Here DRT draws that parameter from the SCHEMA, and the input-domain
 * assumption is recorded as discharged by validation when every drawn value
 * passes the schema's own validator (`Schema.is`).
 *
 * The adapter (review I13). `effect/unstable/arbitrary` is Effect's own
 * Arbitrary, not fast-check: an `Arbitrary.Arbitrary<A>` is sampled with
 * `Arbitrary.sampleEffect(arb, { seed, count, size })`, an Effect that is
 * synchronous for a schema without services and deterministic in its seed (the
 * first k values of a seed are the same for every `count ≥ k`). Two forms:
 *
 * - `sampleSchema(schema, { seed, count })`: K values per seed, for a caller
 *   that owns its seed (a report, a reproduction);
 * - `schemaArbitrary(schema)`: a fast-check `Arbitrary` that draws a 31-bit
 *   seed from fast-check's own seeded stream and takes the first value Effect
 *   samples for it, so a DRT run stays reproducible by its one fast-check seed.
 *   It does NOT shrink: a shrunk seed is an unrelated value, not a smaller one
 *   (Effect's shrinker lives inside `checkEffect`, which DRT does not use), so
 *   a counterexample is reported as drawn.
 *
 * A schema whose checks reject too many candidates fails the sample with
 * Effect's `SampleError`; it is thrown here as a `SchemaSampleError`, never
 * replaced by an unchecked value. */

/** The Effect version the unstable arbitrary API was read against (`node_modules/effect/package.json`). */
export const PINNED_EFFECT_VERSION = "4.0.0-rc.117"

/** A schema the harness can draw from: any Effect Schema. */
export type InputSchema = Schema.Top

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

const arbitraries = new WeakMap<InputSchema, Arbitrary.Arbitrary<unknown>>()

/** Effect's Arbitrary of a schema, built once per schema object. */
function effectArbitrary(schema: InputSchema): Arbitrary.Arbitrary<unknown> {
  let arb = arbitraries.get(schema)
  if (arb === undefined) {
    arb = Arbitrary.schema(schema) as Arbitrary.Arbitrary<unknown>
    arbitraries.set(schema, arb)
  }
  return arb
}

/** `count` values of the schema's decoded type, deterministic in `seed`. */
export function sampleSchema<S extends InputSchema>(schema: S, options: SampleOptions): ReadonlyArray<S["Type"]> {
  const exit = Effect.runSyncExit(Arbitrary.sampleEffect(effectArbitrary(schema), options.size === undefined ? { seed: options.seed, count: options.count } : { seed: options.seed, count: options.count, size: options.size }))
  if (Exit.isSuccess(exit)) return exit.value as ReadonlyArray<S["Type"]>
  throw new SchemaSampleError(options.seed, String(exit.cause))
}

/** The largest seed `schemaArbitrary` draws (31 bits: Effect accepts any number; fast-check's integer range is exact). */
export const MAX_SCHEMA_SEED = 0x7fffffff

/** A fast-check arbitrary of the schema's decoded type: one Effect sample per
 * fast-check-drawn seed, without shrinking (see the module comment). */
export function schemaArbitrary<S extends InputSchema>(schema: S, options: { readonly size?: number } = {}): fc.Arbitrary<S["Type"]> {
  return fc
    .noShrink(fc.integer({ min: 0, max: MAX_SCHEMA_SEED }))
    .map((seed) => sampleSchema(schema, options.size === undefined ? { seed, count: 1 } : { seed, count: 1, size: options.size })[0] as S["Type"])
}

/** Whether a value is in the schema's domain: the schema's own validator over
 * its decoded type (`Schema.is`), checks and brands included. */
export function inSchemaDomain(schema: InputSchema, value: unknown): boolean {
  return Schema.is(schema)(value)
}

/** The schema value a module exports under `name`, imported by file path; undefined when the export is missing or is
 * not an Effect Schema (`Schema.isSchema`). */
export async function loadSchema(modulePath: string, name: string): Promise<InputSchema | undefined> {
  const mod = (await import(pathToFileURL(modulePath).href)) as Record<string, unknown>
  const value = mod[name]
  return Schema.isSchema(value) ? value : undefined
}

/** One parameter's input domain as the front end recorded it (`SchemaInputDomain` of the Effect adapter), with the
 * schema value when the harness could load it. */
export interface SchemaParam {
  readonly param: number
  /** `<module>#<name>` of the schema const. */
  readonly schemaId: string
  /** Undefined: the schema has no runtime value the harness can reach (not exported, or not a schema). */
  readonly schema: InputSchema | undefined
}

/** The argument tuple of a function: each parameter with a loaded schema domain is drawn from its schema
 * (`schemaArbitrary`), every other one from its TSIR type (`arbitraryFor`, T-P4-03). */
export function schemaArgumentsArbitrary(
  params: readonly TsirType[],
  codec: ValueCodec,
  domains: readonly SchemaParam[],
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown[]> {
  const each = params.map((p, i) => {
    const schema = domains.find((d) => d.param === i)?.schema
    return schema === undefined ? arbitraryFor(p, codec, options) : (schemaArbitrary(schema) as fc.Arbitrary<unknown>)
  })
  // A left fold, not `fc.tuple(...each)`: no array is spread into a call in a package source (T-CHK-16).
  return each.reduce<fc.Arbitrary<unknown[]>>((tuple, arb) => fc.tuple(tuple, arb).map(([xs, x]) => xs.concat([x])), fc.constant([]))
}

/** What a DRT run measured of one parameter's input domain. It carries no claim level: `judgeInputDomain`
 * (`packages/cli/src/claims.ts`) alone decides what the counts are worth (D-08). */
export interface InputDomainCount {
  /** The function's TSIR id. */
  readonly decl: string
  readonly param: number
  readonly schemaId: string
  /** The schema is exported, so DRT could draw from it. */
  readonly schemaReachable: boolean
  /** The cases whose argument at `param` was checked: 0 when the schema is not reachable. */
  readonly cases: number
  /** The cases whose argument failed the schema's validator. */
  readonly outside: number
}

/** The counts of one parameter's input domain over the arguments a DRT run fed it: every argument at `param` is checked
 * against the schema's validator, when DRT can reach the schema. */
export function dischargeInputDomain(decl: string, domain: SchemaParam, argumentTuples: readonly (readonly unknown[])[]): InputDomainCount {
  const { param, schemaId, schema } = domain
  if (schema === undefined) return { decl, param, schemaId, schemaReachable: false, cases: 0, outside: 0 }
  const outside = argumentTuples.filter((args) => !inSchemaDomain(schema, args[param])).length
  return { decl, param, schemaId, schemaReachable: true, cases: argumentTuples.length, outside }
}

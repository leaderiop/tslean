/**
 * `Layer.succeed(Tag, {...})` DI-wiring golden (CCR-EL-087, SUB-R-203).
 *
 * Modeled on real qadi's `packages/core/src/SignatureHistory.ts` — the tag,
 * shape, and BOTH its `Layer.succeed` constructions (`SignatureHistoryNone`
 * and the `signatureHistoryFromSignatures` builder, which threads its
 * `signaturesFor` return through a locally-built `Map`) are carried over
 * near-verbatim. `signatureCount` is new here: svc-0's class-form goldens
 * (`class-service-port.ts`) always pair a port declaration with a REAL
 * consuming function, since a port alone gives Lean nothing to prove;
 * qadi's own actual consumer (`Evaluate.ts`'s `evaluateHasSignature`) is a
 * much larger policy-evaluation file this golden doesn't need to pull in
 * whole.
 *
 * The point under test: BOTH Layer constructions extract as silent wiring,
 * not a refusal — svc-0's `Ports` record is abstract everywhere a proof
 * touches it (see `signatureCount_matches_ports` below), so no proof this
 * dialect emits can ever depend on which CONCRETE Layer a caller picked.
 */
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

export interface SignatureQuery {
  readonly subjectId: string
  readonly resourceId: string | undefined
}

export interface SignatureHistoryShape {
  readonly name?: string | undefined
  readonly signaturesFor: (
    query: SignatureQuery,
  ) => Effect.Effect<ReadonlyArray<string>, string>
}

export class SignatureHistory extends Context.Service<
  SignatureHistory,
  SignatureHistoryShape
>()("qadi/SignatureHistory") {
  static readonly signaturesFor = (query: SignatureQuery) =>
    SignatureHistory.use((h) => h.signaturesFor(query))
}

/** Knows of no signatures — the default. */
export const SignatureHistoryNone: Layer.Layer<SignatureHistory> = Layer.succeed(
  SignatureHistory,
  { name: "SignatureHistoryNone", signaturesFor: () => Effect.succeed([]) },
)

export interface SignatureInput {
  readonly subjectId: string
  readonly resourceId?: string
  readonly meaning: string
}

/** Resolves against a static signature list, grouped by `(subjectId,
 * resourceId)`. Neither the `Map`-grouping loop nor the returned closure is
 * ever visited by extraction — the whole builder is skipped as wiring. */
export const signatureHistoryFromSignatures = (
  signatures: ReadonlyArray<SignatureInput>,
): Layer.Layer<SignatureHistory> => {
  const grouped = new Map<string, Array<string>>()
  for (const input of signatures) {
    const key = JSON.stringify([input.subjectId, input.resourceId ?? null])
    const existing = grouped.get(key)
    if (existing === undefined) grouped.set(key, [input.meaning])
    else existing.push(input.meaning)
  }
  return Layer.succeed(SignatureHistory, {
    name: "signatureHistoryFromSignatures",
    signaturesFor: (query) =>
      Effect.succeed([
        ...(grouped.get(JSON.stringify([query.subjectId, query.resourceId ?? null])) ?? []),
      ]),
  })
}

/** A real port consumer — proven correct for ANY handler satisfying the
 * port's own contract, never a concrete Layer (CCR-EL-043's parametric
 * discipline, unaffected by which Layer construction this file also
 * carries). */
export const signatureCount = (
  query: SignatureQuery,
): Effect.Effect<number, string, SignatureHistory> =>
  Effect.gen(function* () {
    const signatures = yield* SignatureHistory.signaturesFor(query)
    return signatures.length
  })

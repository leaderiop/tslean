/**
 * §93 pilot (CCR-EL-079) — two return-position gaps, both real qadi idioms:
 *
 * - `void` (SUB-R-187, E014) — qadi's own `DecisionSink.ts`/`DecisionCache.ts`
 *   fire-and-forget svc-0 op idiom (`record: (record: SinkRecord) =>
 *   Effect.Effect<void>`). Maps to Lean's own prelude `Unit` — a genuine
 *   core type (nullary constructor `()`, `deriving Inhabited` free), not
 *   another opaque axiom. `Sink` below is a PLAIN (non-service) interface
 *   with a function-typed field — deliberately, not a class-form/tag-form
 *   service: it exercises a real, pre-existing `emitLean.ts` bug this
 *   round also found and fixed (`emitType`'s own `"fn"` case referenced an
 *   undefined `e` instead of `t` — a plain interface with a function-typed
 *   field had never reached it before, since every prior one was always a
 *   SERVICE Shape interface, routed through a separate Ports-structure
 *   emitter that never calls this shared `emitType` case at all).
 *
 * - A `{ …fields }` (optionally `Readonly<…>`-wrapped) RETURN type
 *   (SUB-R-188, E014) — the return-position sibling of CCR-EL-077's inline
 *   object-literal PARAMETER type, qadi's own `fieldsKey(fields):
 *   Readonly<{ fields?: ReadonlyArray<string> }>`/`depthKey(depth):
 *   Readonly<{ depth?: number }>` idiom (Policy.ts). Synthesizes an
 *   anonymous interface named `${PascalCase(fnName)}Result`, the SAME
 *   synthesis `resolveParamType` already does for a parameter's own
 *   inline type.
 *
 * `fieldsKey` is a SYNTHETIC demo, not byte-faithful to a specific real
 * qadi function — the same honest disclosure CCR-EL-066/067/068's own
 * fixtures make.
 */

export interface Sink {
  readonly record: (label: string) => void
}

export const fieldsKey = (
  fields: ReadonlyArray<string> | undefined,
): Readonly<{ readonly fields?: ReadonlyArray<string> }> => (fields === undefined ? {} : { fields })

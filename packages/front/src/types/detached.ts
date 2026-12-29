import type { Diagnostic, TsirTag, TsirType, TypeId } from "@ts-lean/tsir"
import type { Node } from "../tsapi.ts"
import { holdsUnknown } from "../unknown-holders.ts"
import { findEmbeddedDiagnostic } from "./codes.ts"
import type { CheckerType, RecordClassMembers, TypeMapContext } from "./context.ts"
import { caches, checkpointTypeMap, declarations, recordClassOf, rollbackTypeMap } from "./context.ts"
import { mapType } from "./map-type.ts"

/* Mappings that leave nothing behind, for a caller that relates types and declares none. */

const usableMapping = (mapped: TsirType | Diagnostic): TsirType | undefined =>
  "code" in mapped ? undefined : findEmbeddedDiagnostic(mapped) === undefined ? mapped : undefined

/** Map `type` and leave nothing behind: EVERY mapper cache (decls, ids,
 * aliases, namedAliases, refusedEnums, expanding, declaration diagnostics) is
 * rolled back. Undefined when the mapping is a diagnostic or embeds one. A
 * result that refers to declarations the mapping registered is only
 * resolvable until the rollback; a caller that must relate it to those
 * declarations maps inside `withDetachedMapper`. */
export function mapTypeDetached(ctx: TypeMapContext, type: CheckerType, at: Node): TsirType | undefined {
  return withDetachedMapper(ctx, (mapper) => mapper.map(type, at))
}

/** A scratch session over one mapper: the mappings made through it (and the
 * declarations they register) stay visible through `declarations(ctx)` until
 * `withDetachedMapper` returns, then every cache is rolled back. For a caller
 * that relates several mapped types to each other and to their declarations
 * (`call-flows.ts`). */
export interface DetachedMapper {
  /** `mapTypeDetached` without the per-call rollback: the session's one rollback undoes it. */
  map(type: CheckerType, at: Node): TsirType | undefined
}

/** `keepUnknown`: a type that holds an `unknown` maps as it does in the program, for a caller that relates the rest of it
 * (T-P6-103); without it such a type is unmapped. */
export function withDetachedMapper<A>(ctx: TypeMapContext, use: (mapper: DetachedMapper) => A, keepUnknown = false): A {
  const checkpoint = checkpointTypeMap(ctx)
  let open = true
  try {
    return use({
      map(type, at) {
        if (!open) throw new Error("DetachedMapper used after its session ended")
        // The scratch session serves the call-flow relation (what a callee outside the program may do with a value): an
        // `unknown` there is the callee's, never an inspection the program makes, so it stays unmapped as before T-P0-45.
        const mapped = usableMapping(mapType(ctx, type, at, 0))
        return !keepUnknown && mapped !== undefined && holdsUnknown(mapped, declarations(ctx)) ? undefined : mapped
      },
    })
  } finally {
    open = false
    rollbackTypeMap(ctx, checkpoint)
  }
}

/** The admitted record classes the variant of `union` with the tag `tag` stands for (T-P6-103). */
export function variantClassesOf(ctx: TypeMapContext, union: TypeId, tag: TsirTag): readonly RecordClassMembers[] {
  return (caches(ctx).classMembers.get(union) ?? []).filter((member) => member.tag === tag).flatMap(({ type, at }) => {
    const mapped = mapTypeDetached(ctx, type, at)
    const cls = mapped?.k === "ref" ? recordClassOf(ctx, mapped.decl) : undefined
    return cls === undefined ? [] : [cls]
  })
}

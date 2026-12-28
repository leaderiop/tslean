import { typeTable } from "@ts-lean/tsir"
import type { Resolved, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { DeclarationScope } from "./scope.ts"
import { canonicalShape, programShapes, sharedType } from "./shapes.ts"
import { leanType } from "./types.ts"

/** `ref id` read through the declaration lens, with the ids the lens looked up on the way, in order: the alias chain
 * it followed and the declaration it stopped on (or the missing id). The lens follows the chain; the caller only
 * observes it, through the `{ resolve }` form of a `DeclTable` (T-VAL-08). `leanKey` and `sameCalls` need the
 * intermediate aliases of a chain: their re-entry guard holds every alias being expanded, exactly as the walks they
 * replace did, so a type recursive through an alias and a container stops at the same alias. */
export function resolveTraced(decls: ReadonlyMap<string, TsirTypeDecl>, id: string): { readonly resolved: Resolved; readonly chain: readonly string[] } {
  const chain: string[] = []
  const resolved = typeTable({ resolve: (next) => (chain.push(next), decls.get(next)) }).resolve({ k: "ref", decl: id } as TsirType)
  return { resolved, chain }
}

/** The Lean type a TSIR type is, up to everything Lean treats as one type: an enum is `JsString`, an alias is its
 * target, a record or a union is its canonical shape, a literal type is its carrier. An alias is read through the declaration lens
 * (T-VAL-08); `stack` holds every alias being expanded (each alias of each chain on the way), and the first alias of a chain that is
 * already on it stays its name: a type recursive through an alias and a container. An error of the type mapper is no answer here: it is
 * the declaration's (T-P6-464), also when it is the stack that ran out. */
export function leanKey(type: TsirType, scope: DeclarationScope, stack: readonly string[] = []): string {
  const decls = scope.program.facts.types
  return leanType(type, {
    decls,
    names: scope.lean,
    err: scope.errName,
    shared: sharedType(programShapes(decls, scope.lean)),
    refLean: (id) => {
      const { resolved, chain } = resolveTraced(decls, id)
      // Only aliases are ever on the stack, so the declaration a chain stops on (or a missing id) never matches.
      const entered = chain.find((step) => stack.includes(step))
      if (entered !== undefined) return scope.lean.ref(entered, "alias")
      // An unknown id names itself (`detail`); an alias-only cycle is the alias that closes it, the last id of the
      // lens's chain (`A -> B -> A`): the opaque type the cycle is emitted as, which an alias leading into it unfolds to.
      if (resolved.k === "unresolved") return resolved.reason === "unknown-id" ? scope.lean.ref(resolved.detail, undefined) : scope.lean.ref(resolved.detail.split(" -> ").at(-1)!, "alias")
      // A structural target: every id of the chain is an alias.
      if (resolved.k === "type") return leanKey(resolved.ty, scope, [...stack, ...chain])
      const decl = resolved.decl
      if (decl.k === "enum") return "TsLean.JsString"
      return canonicalShape(decl, decls, scope.lean)?.qualified ?? scope.lean.ref(decl.id, decl.k)
    },
  })
}

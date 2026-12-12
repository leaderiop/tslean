import { mentionsUnknown } from "@ts-lean/tsir"
import type { DeclTable, TsirType, TsirTypeDecl } from "@ts-lean/tsir"

const resolveDecl = (decls: DeclTable, id: string): TsirTypeDecl | undefined =>
  "resolve" in decls && typeof decls.resolve === "function" ? decls.resolve(id) : (decls as ReadonlyMap<string, TsirTypeDecl>).get(id)

/** Does `type` hold an `unknown` value anywhere inside it, references to declarations followed (a record's field, an
 * alias's target, a union's variant)? `@ts-lean/tsir`'s `mentionsUnknown`, which stops at a reference, through them
 * (T-P0-79: since a holder record maps, a `ref` can hold the carrier). A reference met again on the path adds nothing. */
export function holdsUnknown(type: TsirType, decls: DeclTable, visiting: Set<string> = new Set()): boolean {
  if (mentionsUnknown(type)) return true
  const holds = (t: TsirType): boolean => holdsUnknown(t, decls, visiting)
  switch (type.k) {
    case "array":
    case "set":
      return holds(type.elem)
    case "tuple":
      return type.elems.some(holds)
    case "option":
      return holds(type.some)
    case "map":
      return holds(type.key) || holds(type.value)
    case "fn":
      return type.params.some(holds) || holds(type.result) || (type.throws !== null && holds(type.throws))
    case "lib":
      return type.args.some(holds)
    case "ref": {
      if (visiting.has(type.decl)) return false
      const decl = resolveDecl(decls, type.decl)
      if (decl === undefined) return false
      visiting.add(type.decl)
      try {
        switch (decl.k) {
          case "record":
            return decl.fields.some((f) => holds(f.type))
          case "alias":
            return holds(decl.target)
          case "union":
            return decl.variants.some((v) => holds({ k: "ref", decl: v.record }))
          default:
            return false
        }
      } finally {
        visiting.delete(type.decl)
      }
    }
    default:
      return false
  }
}

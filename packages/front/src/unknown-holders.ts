import { metAgain, isUnknownType, typeTable } from "@ts-lean/tsir"
import type { DeclTable, TsirType } from "@ts-lean/tsir"

/** Does `type` hold an `unknown` value anywhere inside it, references to declarations followed (a record's field, an
 * alias's target, a union's variant)? `@ts-lean/tsir`'s `mentionsUnknown`, which stops at a reference, through them
 * (T-P0-79: since a holder record maps, a `ref` can hold the carrier).
 *
 * `met` is the declarations met so far, and one met again adds nothing: it is either on the path, or it was read to its end and
 * holds none, since the first `unknown` value found ends the whole search. So each declaration is read once, however many
 * paths lead to it (T-P6-348). After the answer `false` every declaration of `met` holds none, and a caller that asks about
 * several types may hand the same set to each question until one is answered `true`. `types`: the tuples and the function types met. */
export function holdsUnknown(type: TsirType, decls: DeclTable, met: Set<string> = new Set(), types: Set<object> = new Set()): boolean {
  if (metAgain(type, types)) return false
  const holds = (t: TsirType): boolean => holdsUnknown(t, decls, met, types)
  switch (type.k) {
    case "opaque":
      return isUnknownType(type)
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
      if (met.has(type.decl)) return false
      met.add(type.decl)
      const decl = typeTable(decls).decl(type.decl)
      switch (decl?.k) {
        case "record":
          return decl.fields.some((f) => holds(f.type))
        case "alias":
          return holds(decl.target)
        case "union":
          return decl.variants.some((v) => holds({ k: "ref", decl: v.record }))
        case "typeofUnion":
          return decl.members.some(holds)
        default:
          return false
      }
    }
    default:
      return false
  }
}

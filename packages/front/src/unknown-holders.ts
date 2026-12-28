import { metAgain, isUnknownType, pushAll, typeTable } from "@ts-lean/tsir"
import type { DeclTable, TsirType, TsirTypeDecl } from "@ts-lean/tsir"

/** The declarations known to hold no `unknown` value, for a table that says when it changes (`revision`, the type mapper's). Every read and every
 * local of a body asks, so without it a chain of n declarations is walked for each of them (T-P6-484). */
const freeOf = new WeakMap<object, { readonly revision: number; readonly free: Set<string> }>()
export function knownFree(decls: DeclTable): Set<string> | undefined {
  const { revision } = decls as { readonly revision?: unknown }
  if (typeof revision !== "number") return undefined
  let known = freeOf.get(decls)
  if (known?.revision !== revision) freeOf.set(decls, (known = { revision, free: new Set() }))
  return known.free
}

/** Does `type` hold an `unknown` value anywhere inside it, references to declarations followed (a record's field, an
 * alias's target, a union's variant)? `@ts-lean/tsir`'s `mentionsUnknown`, which stops at a reference, through them
 * (T-P0-79: since a holder record maps, a `ref` can hold the carrier).
 *
 * `met` is the declarations met so far, and one met again adds nothing: it is either on the path, or it was read to its end and
 * holds none, since the first `unknown` value found ends the whole search. So each declaration is read once, however many
 * paths lead to it (T-P6-348). After the answer `false` every declaration of `met` holds none, and a caller that asks about
 * several types may hand the same set to each question until one is answered `true`. `types`: the tuples and the function types met. */
export function holdsUnknown(type: TsirType, decls: DeclTable, met: Set<string> = new Set(), types: Set<object> = new Set()): boolean {
  const free = knownFree(decls)
  // What waits is in a list, so a chain of declarations may be as long as the program is.
  const open = [type]
  for (let at = open.pop(); at !== undefined; at = open.pop()) {
    if (metAgain(at, types)) continue
    if (isUnknownType(at)) return true
    if (at.k !== "ref") {
      pushAll(open, partsWithin(at))
      continue
    }
    if (met.has(at.decl) || free?.has(at.decl) === true) continue
    met.add(at.decl)
    pushAll(open, partsDeclared(typeTable(decls).decl(at.decl)))
  }
  if (free !== undefined) for (const id of met) free.add(id)
  return false
}

/** The types a type is made of, those a reference names left out. */
export function partsWithin(type: TsirType): readonly TsirType[] {
  switch (type.k) {
    case "array":
    case "set":
      return [type.elem]
    case "tuple":
      return type.elems
    case "option":
      return [type.some]
    case "map":
      return [type.key, type.value]
    case "fn":
      return [...type.params, type.result, ...(type.throws === null ? [] : [type.throws])]
    case "lib":
      return type.args
    default:
      return []
  }
}

/** The types a declaration is made of. */
export function partsDeclared(decl: TsirTypeDecl | undefined): readonly TsirType[] {
  switch (decl?.k) {
    case "record":
      return decl.fields.map((f) => f.type)
    case "alias":
      return [decl.target]
    case "union":
      return decl.variants.map((v) => ({ k: "ref", decl: v.record }))
    case "typeofUnion":
      return decl.members
    default:
      return []
  }
}

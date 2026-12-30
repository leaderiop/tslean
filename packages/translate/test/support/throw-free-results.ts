import { declEdges, declarationGroups, isUnknownType, programTypeTable } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { DEFAULT_LEAN_ROOT, leanNames } from "../../src/lean-names.ts"
import { indexProgram } from "../../src/program.ts"
import { canonicalShape, derivable } from "../../src/shapes.ts"

/** T-P6-597: which results of a function Lean compares with Node's, and the equalities that it needs for them. */

/** Why no value of a type is compared: the group of the count. */
export const NO_VALUE = {
  fn: "its result holds a function",
  void: "its result is void, of which the model holds no value",
  lib: "its result holds an object of the library, such as an iterator",
  opaque: "its result holds a type that the model does not read",
} as const
export type NoValue = (typeof NO_VALUE)[keyof typeof NO_VALUE]

export interface Results {
  /** Why values of `type` are not compared, or `undefined` when they are. */
  readonly without: (type: TsirType) => NoValue | undefined
  /** The equality of each declaration that `types` reach and the translator gives none, each after those it is made of. */
  readonly equalities: (types: readonly TsirType[]) => string
}

/** A map is its entries in their order. The library has this equality only where the one of the values is decidable. The bounds are Lean's for one
 * instance: a wide tuple passes them, and one of eleven levels that each hold the next twice (T-P6-382). */
const PRELUDE = `instance (priority := low) {α : Type} [BEq α] : BEq (TsLean.JsMap α) := ⟨fun a b => a.entries == b.entries⟩
set_option synthInstance.maxSize 100000
set_option synthInstance.maxHeartbeats 2000000`

export function resultsOf(modules: readonly TsirModule[]): Results {
  const table = programTypeTable(modules)
  const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types).map((d) => [d.id, d]))
  const groups = declarationGroups(decls)

  const without = (type: TsirType, open: ReadonlySet<string> = new Set()): NoValue | undefined => {
    if (isUnknownType(type) || isDateValueType(type)) return undefined
    const first = (parts: readonly TsirType[], within = open): NoValue | undefined => {
      for (const part of parts) {
        const why = without(part, within)
        if (why !== undefined) return why
      }
      return undefined
    }
    switch (type.k) {
      case "fn": case "void": case "lib": case "opaque":
        return NO_VALUE[type.k]
      case "array": case "set":
        return first([type.elem])
      case "option":
        return first([type.some])
      case "tuple":
        return first(type.elems)
      case "map":
        return first([type.key, type.value])
      case "ref": {
        const found = table.resolve(type)
        if (found.k === "type") return without(found.ty, open)
        if (found.k !== "decl") return NO_VALUE.opaque
        if (open.has(found.decl.id)) return undefined
        return first(partsOf(found.decl), new Set([...open, found.decl.id]))
      }
      default:
        return undefined
    }
  }

  const equalities = (types: readonly TsirType[]): string => {
    const [seen, lines] = [new Set<readonly string[]>(), new Set<string>()]
    const visit = (id: string): void => {
      const group = groups.get(id)
      if (group === undefined || seen.has(group)) return
      seen.add(group)
      const members = group.map((member) => decls.get(member)!)
      for (const decl of members) for (const edge of declEdges(decl)) visit(edge.id)
      const own = members.flatMap((decl) => (decl.k === "alias" || decl.k === "enum" || derivable({ k: "ref", decl: decl.id }, decls) ? [] : [canonicalShape(decl, decls, names)?.qualified ?? names.ref(decl.id, decl.k)]))
      if (own.length > 0) lines.add(`deriving instance BEq for ${own.join(", ")}`)
    }
    for (const type of types) for (const edge of declEdges({ k: "alias", target: type } as TsirTypeDecl)) visit(edge.id)
    return [PRELUDE, ...lines].join("\n")
  }
  return { without: (type) => without(type), equalities }
}

const partsOf = (decl: TsirTypeDecl): readonly TsirType[] => {
  switch (decl.k) {
    case "alias": return [decl.target]
    case "enum": return []
    case "record": return decl.fields.map((f) => f.type)
    case "union": return decl.variants.map((v) => ({ k: "ref", decl: v.record }))
    case "typeofUnion": return decl.members
  }
}

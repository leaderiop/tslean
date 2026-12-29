import type { TsirType, TypeTable } from "@ts-lean/tsir"

/** The type of the first object in `value` that is not known to be plain, `value` being of the type `type` and given by a counterexample, or undefined
 * when each object in it is (T-P6-647). A counterexample has only the fields of an object. An object literal makes each object of a plain type; whether a
 * class makes one with these fields is for its constructor to say, so nothing that runs on a record of them shows a fault of the program.
 * `plain`: the ids of the plain types (`plainTypes` of the front end). A type that is not there is not known.
 *
 * What the value holds is asked, not what its type can hold: an empty list of a class and the `null` of `C | null` have no object. In a union, and in a
 * map or a set that is not empty, the type decides. */
export function unplainObjectIn(value: unknown, type: TsirType, types: TypeTable, plain: ReadonlySet<string>): string | undefined {
  // An alias is what it names, and an enum has no object.
  const isPlain = (id: string): boolean => {
    const kind = types.decl(id)?.k
    return plain.has(id) || kind === "alias" || kind === "enum"
  }
  const fieldTypes = (id: string): readonly TsirType[] => {
    const decl = types.decl(id)
    return decl?.k === "record" ? decl.fields.map((field) => field.type) : []
  }
  const heldBy = (type: TsirType, seen: Set<string>): string | undefined => {
    const first = (parts: readonly TsirType[]): string | undefined => {
      for (const part of parts) {
        const found = heldBy(part, seen)
        if (found !== undefined) return found
      }
      return undefined
    }
    switch (type.k) {
      case "array":
      case "set":
        return heldBy(type.elem, seen)
      case "option":
        return heldBy(type.some, seen)
      case "tuple":
        return first(type.elems)
      case "map":
        return first([type.key, type.value])
      case "lib":
        return first(type.args)
      case "fn":
        return first([...type.params, type.result])
      case "ref": {
        const decl = types.decl(type.decl)
        // Without its declaration nobody knows what a plain object holds.
        if (decl === undefined || !isPlain(type.decl)) return decl?.name ?? type.decl
        if (seen.has(type.decl)) return undefined
        seen.add(type.decl)
        if (decl.k === "record") return first(fieldTypes(type.decl))
        // Each variant is a member of the union, so a plain union has plain variants.
        if (decl.k === "union") return first(decl.variants.flatMap((v) => fieldTypes(v.record)))
        if (decl.k === "typeofUnion") return first(decl.members)
        return decl.k === "alias" ? heldBy(decl.target, seen) : undefined
      }
      default:
        return undefined
    }
  }
  const within = (value: unknown, type: TsirType): string | undefined => {
    if (value === null || typeof value !== "object" || ((value instanceof Map || value instanceof Set) && value.size === 0)) return undefined
    if (type.k === "option") return within(value, type.some)
    if ((type.k === "array" || type.k === "tuple") && Array.isArray(value)) {
      for (const [i, item] of value.entries()) {
        const found = within(item, type.k === "array" ? type.elem : type.elems[i]!)
        if (found !== undefined) return found
      }
      return undefined
    }
    if (type.k === "ref" && isPlain(type.decl)) {
      const decl = types.decl(type.decl)
      if (decl?.k === "alias") return within(value, decl.target)
      if (decl?.k === "record") {
        for (const field of decl.fields) {
          const found = within((value as Readonly<Record<string, unknown>>)[field.name], field.type)
          if (found !== undefined) return found
        }
        return undefined
      }
    }
    return heldBy(type, new Set())
  }
  return within(value, type)
}

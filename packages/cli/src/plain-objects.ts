import type { TsirType, TypeTable } from "@ts-lean/tsir"

const NO_OBJECT: ReadonlySet<TsirType["k"]> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])

export type Path = readonly (string | number)[]

/** An object that is not known to be plain. */
export interface HeldObject {
  readonly path: Path
  /** The id of its type, a record. */
  readonly decl: string
  readonly value: unknown
  /** A variant of a union of open types (`openTypes` of the front end). */
  readonly isOpen: boolean
}

/** The outermost objects in `value` that are not known to be plain, `value` being of the type `type` and given by a counterexample (T-P6-647, T-P6-648).
 * A counterexample has only the fields of an object. An object literal makes each object of a plain type; whether a class makes one with these fields is
 * for its constructor to say. `unknown`: the name of the type of the first of which not even the place is known.
 * `plain`: the ids of the plain types (`plainTypes` of the front end). A type that is not there is not known. `start`: the path of `value` itself.
 *
 * What the value holds is asked, not what its type can hold: an empty list of a class and the `null` of `C | null` have no object. In a map or a set that
 * is not empty, and in a union by `typeof` with more than one kind of object, the type decides. */
export function objectsIn(value: unknown, type: TsirType, types: TypeTable, plain: ReadonlySet<string>, start: Path = [], open: ReadonlySet<string> = new Set()): { readonly objects: readonly HeldObject[]; readonly unknown?: string } {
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
  const objects: HeldObject[] = []
  /** The name of the type of an object that has no path. */
  const within = (value: unknown, type: TsirType, path: Path): string | undefined => {
    if (value === null || typeof value !== "object" || ((value instanceof Map || value instanceof Set) && value.size === 0)) return undefined
    if (type.k === "option") return within(value, type.some, path)
    if ((type.k === "array" || type.k === "tuple") && Array.isArray(value)) return firstOf(value.entries(), ([i, item]) => within(item, type.k === "array" ? type.elem : type.elems[i]!, [...path, i]))
    const decl = type.k === "ref" ? types.decl(type.decl) : undefined
    if (type.k !== "ref" || decl === undefined) return heldBy(type, new Set())
    const inFields = (id: string): string | undefined => {
      const record = types.decl(id)
      return record?.k === "record" ? firstOf(record.fields, (field) => within((value as Readonly<Record<string, unknown>>)[field.name], field.type, [...path, field.name])) : id
    }
    if (decl.k === "alias") return within(value, decl.target, path)
    if (decl.k === "record") {
      if (isPlain(type.decl)) return inFields(type.decl)
      objects.push({ path, decl: type.decl, value, isOpen: false })
      return undefined
    }
    if (decl.k === "union") {
      const variant = decl.variants.find(({ tag }) => tag === (value as Readonly<Record<string, unknown>>)[decl.tagField])
      if (variant === undefined) return decl.name
      // Each variant is a member of the union: a plain union has plain variants, an open one open ones.
      if (isPlain(type.decl) || isPlain(variant.record)) return inFields(variant.record)
      objects.push({ path, decl: variant.record, value, isOpen: open.has(type.decl) })
      return undefined
    }
    if (decl.k === "typeofUnion") {
      const held = decl.members.filter((member) => !NO_OBJECT.has(member.k) && !(member.k === "ref" && types.decl(member.decl)?.k === "enum"))
      if (held.length === 1) return within(value, held[0]!, path)
    }
    return heldBy(type, new Set())
  }
  const unknown = within(value, type, start)
  return { objects, ...(unknown === undefined ? {} : { unknown }) }
}

function firstOf<T>(items: Iterable<T>, ask: (item: T) => string | undefined): string | undefined {
  for (const item of items) {
    const found = ask(item)
    if (found !== undefined) return found
  }
  return undefined
}

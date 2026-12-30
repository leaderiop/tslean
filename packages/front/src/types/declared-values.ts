import { valuePlaceKey, typesInside, type DeclaredLeaf, type DeclaredValues, type Hole, type ValuePlace, type TsirField, type TsirProgram, type TsirType } from "@ts-lean/tsir"
import { certain, type CheckerAdapter, type TypeRef } from "../tsapi.ts"

/* T-P6-678: which values a type has where the TSIR writes a wider one: `1 | 2` is `num` there (T-P6-21), a template type `str` (T-P0-74) and a branded
 * text too (T-P6-71). */

/** By the type that the mapper gave: the members of the union, or the one type. */
const droppedAt = new WeakMap<TsirType, readonly TypeRef[]>()

/** Keeps that `mapped` is wider than the union of `types`. Nothing is asked of the checker about them here: a panic would refuse the declaration under way. */
export function wider<T extends TsirType>(mapped: T, types: readonly TypeRef[]): T {
  droppedAt.set(mapped, types)
  return mapped
}

/** By a type that stands for the argument of a type parameter: the types that the calls of the instance give it. */
const usedAs = new WeakMap<TsirType, readonly TsirType[]>()

/** The argument `mapped` of a type parameter in an instance that all calls with these types share: `big<1 | 2>` and `big<number>` are one function, and
 * a caller can pass what any of them can. */
export function withUses(mapped: TsirType, uses: readonly TsirType[]): TsirType {
  if (!uses.some((type) => placesIn(type) > 0)) return mapped
  const type = { ...mapped }
  usedAs.set(type, [...new Set(uses)])
  return type
}

type Parts = readonly (readonly [string | number, TsirType])[]

/** Per checker, what each type that was mapped to a declaration has in it. The TSIR has one record for `{ n: 1 | 2 }` and `{ n: number }`. */
const mappedTo = new WeakMap<CheckerAdapter, Map<string, Parts[]>>()

const counted = new WeakMap<TsirType, number>()

/** At how many places in `type` the TSIR is wider than its declared type. A part that is there twice is counted twice and asked once: thirty levels of
 * `readonly [T, T]` have 2^30 places (T-P6-382). */
function placesIn(type: TsirType): number {
  const known = counted.get(type)
  if (known !== undefined) return known
  const uses = usedAs.get(type)?.map(placesIn)
  // A use without a narrower part opens every place.
  const places = uses !== undefined ? (uses.includes(0) ? 0 : uses.reduce((most, one) => Math.max(most, one))) : typesInside(type, { owner: "", path: [] }).reduce((sum, [part]) => sum + placesIn(part), droppedAt.has(type) ? 1 : 0)
  counted.set(type, places)
  return places
}
/** A type with more places than this has no entry for each of them, and one for itself: nobody can say which values it has. */
const MOST_PLACES = 1000

/** Keeps that a type with these types at its places was mapped to the declaration `id`. */
export function noteTypes(adapter: CheckerAdapter, id: string, types: Iterable<readonly [string | number, TsirType]>): void {
  const parts = [...types]
  const ids = mappedTo.get(adapter) ?? new Map<string, Parts[]>()
  mappedTo.set(adapter, ids)
  const known = ids.get(id) ?? []
  ids.set(id, known)
  // All types without a narrower part say the same.
  const isPlain = (some: Parts): boolean => !some.some(([, type]) => placesIn(type) > 0)
  if (!isPlain(parts) || !known.some(isPlain)) known.push(parts)
}

export const noteRecord = (adapter: CheckerAdapter, id: string, fields: readonly TsirField[]): void => noteTypes(adapter, id, fields.map((field) => [field.name, field.type]))

const distinct = <A>(leaves: readonly A[]): readonly A[] => [...new Map(leaves.map((leaf) => [JSON.stringify(leaf), leaf])).values()]

/** What has the values of each of them. Where that cannot be written, only a value that they all have is known to be one. */
function eitherOf(leaves: readonly DeclaredLeaf[]): DeclaredLeaf {
  const different = distinct(leaves)
  if (different.length === 1) return different[0]!
  const values = different.flatMap((leaf) => (leaf.k === "values" ? leaf.values : []))
  return different.every((leaf) => leaf.k === "values") ? { k: "values", values: [...new Set(values)] } : { k: "several", of: different }
}

/** What each type of the program has where the TSIR has a wider one. To be asked when the program is built, while its project is open. */
export function declaredValues(adapter: CheckerAdapter, program: TsirProgram): DeclaredValues {
  const read = (types: readonly TypeRef[]): DeclaredLeaf | undefined => {
    const [type] = types
    const objects = types.filter((one) => adapter.typeFacts(one).has("object"))
    // `string & {}` is any text; a brand is a member of the object.
    if (objects.length > 0 && objects.every((one) => certain(() => adapter.properties(one)).length === 0)) return undefined
    const literals = types.map((one) => certain(() => adapter.literalValue(one)))
    if (literals.every((value) => typeof value === "number")) return { k: "values", values: literals }
    const parts = types.length === 1 ? adapter.templateParts(type!) : undefined
    const holes = parts?.types.map((hole): Hole | undefined => {
      const facts = adapter.typeFacts(hole)
      return facts.has("string") ? "string" : facts.has("number") ? "number" : facts.has("bigint") ? "bigint" : undefined
    })
    // The checker writes a lone surrogate as U+FFFD.
    if (parts !== undefined && holes!.every((hole) => hole !== undefined) && !parts.texts.join("").includes("\uFFFD")) return { k: "text", texts: parts.texts, holes: holes as readonly Hole[] }
    return { k: "unread", why: `ts-lean does not know which values its type has: ${types.map((one) => certain(() => adapter.typeText(one))).join(objects.length > 0 ? " & " : " | ")}` }
  }
  const leafOf = (type: TsirType): DeclaredLeaf | undefined => {
    const types = droppedAt.get(type)
    if (types === undefined) return undefined
    try {
      return read(types)
    } catch {
      return { k: "unread", why: "the checker of TypeScript does not say which values its type has" }
    }
  }
  const leavesIn = (fill: (into: Map<string, DeclaredLeaf>) => void): ReadonlyMap<string, DeclaredLeaf> => {
    const leaves = new Map<string, DeclaredLeaf>()
    fill(leaves)
    return leaves
  }
  const leavesOf = (type: TsirType, place: ValuePlace, into: Map<string, DeclaredLeaf>): void => {
    const places = placesIn(type)
    if (places === 0) return
    if (places > MOST_PLACES) return void into.set(valuePlaceKey(place), { k: "unread", why: `its type has ${places} parts of a type that is narrower than number or string, and ts-lean looks at ${MOST_PLACES}` })
    const uses = usedAs.get(type)
    if (uses !== undefined) {
      const each = uses.map((use) => leavesIn((leaves) => leavesOf(use, place, leaves)))
      // A place that one of them does not have is open to every value.
      for (const key of each[0]!.keys()) if (each.every((leaves) => leaves.has(key))) into.set(key, eitherOf(each.map((leaves) => leaves.get(key)!)))
      return
    }
    const leaf = leafOf(type)
    if (leaf !== undefined) into.set(valuePlaceKey(place), leaf)
    for (const [part, at] of typesInside(type, place)) leavesOf(part, at, into)
  }
  const found = new Map<string, DeclaredLeaf>()
  for (const module of program.modules) {
    for (const fn of module.functions) for (const [i, param] of fn.params.entries()) leavesOf(param.type, { owner: fn.id, path: [i] }, found)
    for (const decl of module.types) {
      if (decl.k === "alias") leavesOf(decl.target, { owner: decl.id, path: [] }, found)
      const own: Parts = decl.k === "record" ? decl.fields.map((field) => [field.name, field.type] as const) : decl.k === "typeofUnion" ? [...decl.members.entries()] : []
      const each = [own, ...(mappedTo.get(adapter)?.get(decl.id) ?? [])].map((parts) => leavesIn((leaves) => {
        for (const [name, type] of parts) leavesOf(type, { owner: decl.id, path: [name] }, leaves)
      }))
      for (const key of new Set(each.flatMap((leaves) => [...leaves.keys()]))) {
        const answers = each.map((leaves) => leaves.get(key))
        const different = distinct(answers)
        found.set(key, different.length === 1 ? different[0]! : { k: "several", of: different.filter((leaf) => leaf !== undefined) })
      }
    }
  }
  return found
}

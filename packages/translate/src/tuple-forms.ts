import { addReaching, declarationGroups, declEdges, deeper, isRecursive, unaliased, walked } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, Walk } from "@ts-lean/tsir"
import { partsInLean } from "./lean-parts.ts"
import type { TypeDecls } from "./types.ts"

/* The Lean form of a tuple (T-P6-450): a right-nested product, `A × B × C`, and above {@link PRODUCT_LIMIT} a structure of its own in `Shapes.lean`,
 * with the first member as `fst` and the rest as `snd`. Lean's compiler writes a product out in all its parts and stops at the name of a structure.
 * Both have `.1` and `.2` and take `⟨a, b⟩`; `(a, b)` is a product only. So whoever writes a term or a pattern of a tuple asks here. */

type Tuple = Extract<TsirType, { readonly k: "tuple" }>

/** The parts of the largest product that Lean built in every place measured (T-P6-448, `large-types.ts`). */
export const PRODUCT_LIMIT = 589_823

/** The bound of a program: another `limit` is the tests' control, for structures of a few members. No user reaches it: the package gives out `index.ts` alone. */
export const products = { limit: PRODUCT_LIMIT }

/** The forms of the tuples of one program. */
class TupleForms {
  readonly #decls: TypeDecls
  readonly #limit: number
  readonly #sizes = new Map<TsirType, number>()
  readonly #rests = new Map<Tuple, Tuple>()
  readonly #structures = new Map<Tuple, boolean>()
  #unnamed: ReadonlySet<string> | undefined

  constructor(decls: TypeDecls, limit: number) {
    this.#decls = decls
    this.#limit = limit
  }

  /** In how many parts `type` is written with every tuple in it as a product. Types that are one Lean type have one size. */
  size(type: TsirType): number {
    return walked(this.#sizeOf(type))
  }

  /** A tuple over the limit, with two members at the least that have parts themselves. A pair of a key and a value, which the library gives and takes as a
   * product, is never one. It is as large as its value and a part or two, so a chain of such pairs does not double.
   * Nor is one that `Shapes.lean` cannot declare ({@link TupleForms.#withoutName}): it stays the product, whose size Lean or `large-types.ts` judges. */
  isStructure(type: TsirType): boolean {
    const at = unaliased(type, this.#decls)
    if (at.k !== "tuple" || !this.#isLarge(at)) return false
    let answer = this.#structures.get(at)
    if (answer === undefined) {
      this.#unnamed ??= this.#withoutName()
      answer = !this.#mentions(at, this.#unnamed)
      this.#structures.set(at, answer)
    }
    return answer
  }

  #isLarge(tuple: Tuple): boolean {
    return this.size(tuple) > this.#limit && tuple.elems.filter((elem) => this.#hasParts(elem)).length > 1
  }

  /** The declarations that no structure can mention. Those that hold a large tuple of themselves are declared with all that leads back to them in one
   * `mutual` block, where a type without a declaration has no name. And what leads to a declaration that does not exist has no canonical form. */
  #withoutName(): ReadonlySet<string> {
    const decls = this.#decls
    const edges = (id: string): readonly string[] => declEdges(decls.get(id)!).map((edge) => edge.id)
    const found = addReaching(new Set([...decls.keys()].flatMap(edges).filter((id) => !decls.has(id))), decls.keys(), edges)
    const groups = declarationGroups(decls)
    for (const [id, decl] of decls) {
      if (!isRecursive(decls, groups, id)) continue
      const own = new Set(groups.get(id))
      if (typesOf(decl).some((type) => this.#inText(type).some((part) => part.k === "tuple" && this.#isLarge(part) && this.#mentions(part, own)))) for (const member of own) found.add(member)
    }
    return found
  }

  #mentions(type: TsirType, ids: ReadonlySet<string>): boolean {
    return ids.size > 0 && this.#inText(type).some((part) => part.k === "ref" && ids.has(part.decl))
  }

  /** `type` and each type in its Lean text, once, through the names of aliases. */
  #inText(type: TsirType): readonly TsirType[] {
    const met = new Set([unaliased(type, this.#decls)])
    for (const at of met) for (const part of partsInLean(at)) met.add(unaliased(part, this.#decls))
    return [...met]
  }

  /** What the second field of a tuple holds: the last member, or the tuple of all but the first. */
  rest(tuple: Tuple): TsirType {
    if (tuple.elems.length === 2) return tuple.elems[1]!
    let rest = this.#rests.get(tuple)
    if (rest === undefined) this.#rests.set(tuple, (rest = { ...tuple, elems: tuple.elems.slice(1) }))
    return rest
  }

  /** A tuple of one member is that member. */
  #hasParts(type: TsirType): boolean {
    let at = unaliased(type, this.#decls)
    while (at.k === "tuple" && at.elems.length === 1) at = unaliased(at.elems[0]!, this.#decls)
    return partsInLean(at).length > 0
  }

  *#sizeOf(type: TsirType): Walk<number> {
    const at = unaliased(type, this.#decls)
    const known = this.#sizes.get(at)
    if (known !== undefined) return known
    // An alias that reaches itself through containers only is refused where it is declared (`TSL-E503`).
    this.#sizes.set(at, 1)
    let size = ownParts(at)
    for (const part of partsInLean(at)) size += yield* deeper(this.#sizeOf(part))
    this.#sizes.set(at, size)
    return size
  }
}

/** The types that a declaration is written with. A variant of a union is the name of its record. */
const typesOf = (decl: TsirTypeDecl): readonly TsirType[] =>
  decl.k === "record" ? decl.fields.map((field) => field.type) : decl.k === "typeofUnion" ? decl.members : decl.k === "alias" ? [decl.target] : []

/** The parts of a type without those of its parts: a tuple of n members is n - 1 pairs, and one of a single member is the member. */
export const ownParts = (type: TsirType): number => (type.k === "tuple" && type.elems.length > 0 ? type.elems.length - 1 : 1)

const programs = new WeakMap<TypeDecls, Map<number, TupleForms>>()

export function tupleForms(decls: TypeDecls, limit: number = products.limit): TupleForms {
  let byLimit = programs.get(decls)
  if (byLimit === undefined) programs.set(decls, (byLimit = new Map()))
  let forms = byLimit.get(limit)
  if (forms === undefined) byLimit.set(limit, (forms = new TupleForms(decls, limit)))
  return forms
}

/** Is the Lean type of `type` a structure, and no product? */
export const isStructure = (type: TsirType, decls: TypeDecls): boolean => tupleForms(decls).isStructure(type)

/** The term of the tuple `type` with these members; `typeText` spells a structure, whose constructor no other text names. */
export const tupleTerm = (type: TsirType, members: readonly string[], decls: TypeDecls, typeText: (type: TsirType) => string): string =>
  isStructure(type, decls) ? `(⟨${members.join(", ")}⟩ : ${typeText(type)})` : `(${members.join(", ")})`

/** The pattern that takes a tuple `type` apart into these names. */
export const tuplePattern = (type: TsirType, names: readonly string[], decls: TypeDecls): string => (isStructure(type, decls) ? `⟨${names.join(", ")}⟩` : `(${names.join(", ")})`)

/** The names of the structures that hold the members of the tuple `type` from the first on, from the second on, and so forth; where the rest is a product, the list
 * ends, and for a product it is empty. Each has the fields `fst` and `snd` and the constructor `mk`. */
export function structureNames(type: TsirType, decls: TypeDecls, typeText: (type: TsirType) => string): readonly string[] {
  const names: string[] = []
  for (let at = type; isStructure(at, decls); ) {
    names.push(typeText(at))
    const tuple = unaliased(at, decls)
    if (tuple.k !== "tuple" || tuple.elems.length === 2) break
    at = tupleForms(decls).rest(tuple)
  }
  return names
}

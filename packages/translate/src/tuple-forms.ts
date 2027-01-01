import { deeper, unaliased, walked } from "@ts-lean/tsir"
import type { TsirType, Walk } from "@ts-lean/tsir"
import { partsInLean } from "./types.ts"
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

  constructor(decls: TypeDecls, limit: number) {
    this.#decls = decls
    this.#limit = limit
  }

  /** In how many parts `type` is written with every tuple in it as a product. Types that are one Lean type have one size. */
  size(type: TsirType): number {
    return walked(this.#sizeOf(type))
  }

  /** A tuple over the limit, with two members at the least that have parts themselves. A pair of a key and a value, which the library gives and takes as a
   * product, is never one. It is as large as its value and a part or two, so a chain of such pairs does not double. */
  isStructure(type: TsirType): boolean {
    const at = unaliased(type, this.#decls)
    return at.k === "tuple" && at.elems.filter((elem) => this.#hasParts(elem)).length > 1 && this.size(at) > this.#limit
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

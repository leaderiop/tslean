import { deeper, pushAll, unaliased, walked } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, Walk } from "@ts-lean/tsir"
import { setKey } from "./facade.ts"
import { resolveTraced } from "./lean-key.ts"
import type { DeclarationScope } from "./scope.ts"
import { OPTION_MODEL } from "./types.ts"

/* Whether the functions inside two types of one Lean type are called in the same way (T-P6-255).
 *
 * A function that takes a rest list and one that takes a list have the same Lean type, and the callers of the one hand it their
 * arguments one by one, those of the other in one list. So two types of one Lean type are one value only when each function of the one
 * is called as the function at the same place of the other. A `Map` and a dictionary (`Record<string, V>`) have one Lean type too, and
 * JavaScript reads nothing of the one as it reads the other; and the Lean type of a map or a set does not say the kind of its keys. They
 * are told apart in the same way (T-P6-740). A function of no parameter has the Lean type of one whose only parameter is a nil: its caller
 * hands it nothing, which the other reads as `undefined` (T-P6-751). `packages/translate/test/lean-types-that-say-less.test.ts` lists what is left with one Lean type.
 *
 * The two types are read side by side (T-P6-458). A pair of places that is met again below itself is taken to agree: if the two
 * differ anywhere, the reading finds the place on another path. So a recursive type agrees with the same type written out once more, and
 * two that differ first on their second round do not. A pair that agrees is read once for the program, however many
 * paths lead to it (T-P6-335), and the first one that differs ends the reading. A type is read into its places once as well, so one
 * that repeats a part costs what it has in memory, not what it is written out (T-P6-382), and no chain of either needs the stack. */

/** A record or a union: a place of a type that can hold a function. */
interface Holder {
  readonly k: "holder"
  readonly id: string
  readonly decl: Exclude<TsirTypeDecl, { readonly k: "alias" | "enum" }>
}
/** A function, with the places of its parameters and of its result, or a map or a set, with those of what it holds. */
interface Call {
  readonly k: "call"
  readonly id: string
  readonly as: string
  readonly inner: Place | undefined
}
/** Several places, one after the other. */
interface Row {
  readonly k: "row"
  readonly id: string
  readonly parts: readonly Place[]
  /** Of how many calls and holders it is made. */
  readonly size: bigint
}
/** What a type says of calls and maps; `undefined`: nothing. */
type Place = Call | Holder | Row

const sizeOf = (place: Place | undefined): bigint => (place === undefined ? 0n : place.k === "row" ? place.size : 1n)

/** The aliases that are being read. One that is recursive through a container or a function, and a cycle of aliases, say nothing more,
 * so what a type says depends on them. */
interface Reading {
  readonly open: ReadonlySet<string>
  readonly types: Map<TsirType, Place | undefined>
  readonly aliases: Map<string, Place | undefined>
}
const reading = (open: Iterable<string>): Reading => ({ open: new Set(open), types: new Map(), aliases: new Map() })

/** The places of the types of one program. */
class Places {
  readonly #decls: ReadonlyMap<string, TsirTypeDecl>
  readonly #top = reading([])
  readonly #members = new Map<string, readonly (readonly [string, Place | undefined])[]>()
  /** The pairs that are known to agree. */
  readonly agree = new Set<string>()
  #count = 0

  constructor(decls: ReadonlyMap<string, TsirTypeDecl>) {
    this.#decls = decls
  }

  of(type: TsirType): Place | undefined {
    return walked(this.#read(type, this.#top))
  }
  /** The members of a record or a union, by name. */
  membersOf({ id, decl }: Holder): readonly (readonly [string, Place | undefined])[] {
    let members = this.#members.get(id)
    if (members === undefined) this.#members.set(id, (members = membersOf(decl).map(([name, type]) => [name, this.of(type)])))
    return members
  }

  *#read(type: TsirType, within: Reading): Walk<Place | undefined> {
    if (within.types.has(type)) return within.types.get(type)
    const place = yield* this.#placeOf(type, within)
    within.types.set(type, place)
    return place
  }
  *#placeOf(type: TsirType, within: Reading): Walk<Place | undefined> {
    switch (type.k) {
      case "fn":
        return { k: "call", id: this.#next(), as: type.rest === true ? "rest" : type.params.length === 0 ? "nothing" : "plain", inner: yield* this.#row([...type.params, type.result], within) }
      case "set":
        return { k: "call", id: this.#next(), as: `set of ${this.#keyOf(type.elem)}`, inner: yield* this.#read(type.elem, within) }
      case "array":
        return yield* this.#read(type.elem, within)
      case "option":
        return yield* this.#read(type.some, within)
      case "map":
        return { k: "call", id: this.#next(), as: type.plain === true ? "dictionary" : `map of ${this.#keyOf(type.key)}`, inner: yield* this.#row([type.key, type.value], within) }
      case "tuple":
        return yield* this.#row(type.elems, within)
      // What a library value holds (`Effect<(...xs: number[]) => void>`, T-P6-255).
      case "lib":
        if (type.model === OPTION_MODEL) return { k: "call", id: this.#next(), as: "an Option", inner: yield* this.#row(type.args, within) }
        return yield* this.#row(type.args, within)
      case "ref": {
        const { resolved, chain } = resolveTraced(this.#decls, type.decl)
        if (resolved.k === "unresolved") return undefined
        if (resolved.k === "decl") return resolved.decl.k === "enum" ? undefined : { k: "holder", id: resolved.decl.id, decl: resolved.decl }
        if (chain.some((alias) => within.open.has(alias))) return undefined
        if (!within.aliases.has(type.decl)) within.aliases.set(type.decl, yield* deeper(this.#read(resolved.ty, reading([...within.open, ...chain]))))
        return within.aliases.get(type.decl)
      }
      default:
        return undefined
    }
  }
  /** The kind of the keys of a map or a set, which its Lean type does not say: a loop over it reads the keys of this kind alone. */
  #keyOf(type: TsirType): string {
    return setKey(unaliased(type, this.#decls))
  }
  *#row(types: readonly TsirType[], within: Reading): Walk<Place | undefined> {
    const parts: Place[] = []
    for (const type of types) {
      const place = yield* this.#read(type, within)
      if (place !== undefined) parts.push(place)
    }
    return parts.length < 2 ? parts[0] : { k: "row", id: this.#next(), parts, size: parts.reduce((sum, part) => sum + sizeOf(part), 0n) }
  }
  #next(): string {
    return String(this.#count++)
  }
}

const placesOf = new WeakMap<ReadonlyMap<string, TsirTypeDecl>, Places>()

/** Are the functions inside `a` and `b`, two types of one Lean type, called in the same way, and are their maps of the same kind? */
export function sameCalls(a: TsirType, b: TsirType, scope: DeclarationScope): boolean {
  const decls = scope.program.facts.types
  let places = placesOf.get(decls)
  if (places === undefined) placesOf.set(decls, (places = new Places(decls)))
  /** The pairs this reading takes to agree: they do if all of it does. */
  const taken = new Set<string>()
  const waiting: (readonly [Place, Place])[] = []
  if (!paired(places.of(a), places.of(b), waiting)) return false
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const [x, y] = next
    const pair = JSON.stringify([x.id, y.id])
    if (places.agree.has(pair) || taken.has(pair)) continue
    taken.add(pair)
    if (!alike(x, y, places, waiting)) return false
  }
  for (const pair of taken) places.agree.add(pair)
  return true
}

/** Do `x` and `y` agree, if the pairs do that it adds to `waiting`? */
function alike(x: Place, y: Place, places: Places, waiting: (readonly [Place, Place])[]): boolean {
  if (x.k === "call" && y.k === "call") return x.as === y.as && paired(x.inner, y.inner, waiting)
  if (x.k === "holder" && y.k === "holder") {
    const other = places.membersOf(y)
    const mine = places.membersOf(x)
    return mine.length === other.length && mine.every(([name, place], i) => name === other[i]![0] && paired(place, other[i]![1], waiting))
  }
  return x.k === "row" && y.k === "row" && paired(x, y, waiting, true)
}

/** The places of `x` beside those of `y`, one by one or row by row where two rows are equally long; `false` when one has more. `[a, [b, c]]` and
 * `[a, b, c]` are one Lean type. `isOpened`: the rows themselves are to be opened. */
function paired(x: Place | undefined, y: Place | undefined, waiting: (readonly [Place, Place])[], isOpened = false): boolean {
  if (sizeOf(x) !== sizeOf(y)) return false
  const partsOf = (place: Place | undefined): Place[] => (place === undefined ? [] : isOpened && place.k === "row" ? [...place.parts].reverse() : [place])
  const left = partsOf(x)
  const right = partsOf(y)
  for (let a = left.pop(), b = right.pop(); a !== undefined && b !== undefined; a = left.pop(), b = right.pop()) {
    if (sizeOf(a) === sizeOf(b)) {
      waiting.push([a, b])
      continue
    }
    // The longer one is a row: it is opened, and the other waits for its first part.
    for (const [place, other, side] of [[a, b, left], [b, a, right]] as const) {
      if (place.k === "row" && sizeOf(place) > sizeOf(other)) pushAll(side, place.parts.toReversed())
      else side.push(place)
    }
  }
  return true
}

/** The members of a record or a union, sorted by name: the order they are declared in is no part of a type. */
function membersOf(decl: Holder["decl"]): readonly (readonly [string, TsirType])[] {
  const sorted = (members: readonly (readonly [string, TsirType])[]): readonly (readonly [string, TsirType])[] => [...members].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  switch (decl.k) {
    case "record":
      return sorted(decl.fields.map((f) => [f.name, f.type]))
    case "union":
      return sorted(decl.variants.map((v) => [String(v.tag), { k: "ref", decl: v.record }]))
    // At most one member, the record, holds a function.
    case "typeofUnion":
      return [["", { k: "tuple", elems: decl.members, readonly: true }]]
  }
}

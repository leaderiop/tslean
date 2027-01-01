import { addReaching, declEdges, deeper, forEachNode, idModule, idName, partsOfType, unaliased, walked } from "@ts-lean/tsir"
import type { TsirConst, TsirFunction, TsirType, TsirTypeDecl, Walk } from "@ts-lean/tsir"
import { partsInLean } from "./lean-parts.ts"
import type { TypeDecls } from "./types.ts"
import type { DeclRefusal } from "./program.ts"
import { blamed } from "./defects.ts"
import type { Defect } from "./defects.ts"
import { isStructure, ownParts } from "./tuple-forms.ts"

/* The size at which Lean's compiler gives a type up (T-P6-448). It writes the arguments of a type constructor out wherever a
 * compiled declaration has the type: `Prod`, `List`, `Option`, a function type, also behind an `abbrev`. So a chain of pairs, each of the
 * next one twice, costs 2^n steps though its text has n lines. It stops at the name of a type without parameters, so a record, a union and
 * an enum count once, and so does a tuple that is a structure because it is too large for a product (`tuple-forms.ts`, T-P6-450). Lean's elaborator does
 * not write types out. */

/** How many parts of one type Lean's compiler is asked to write out: a guard for the memory, and no judgement of what Lean can build.
 * What it cannot build it says itself, and that is left out by name (`gave-up.ts`). But it says so only once the type is written out, and
 * for a product (since T-P6-450 in a type of a library only) that takes memory: some 32 bytes a part, beside the 1.6 GB that Lean has for any module of ours. Measured on Lean 4.34.0 (one
 * function with a chain of pairs as its parameter):
 *
 *     levels   parts         more memory   time to Lean's error
 *     21        4,194,303    0.27 GB       28 s
 *     22        8,388,607    0.27 GB       23 s
 *     23       16,777,215    0.5 GB        43 s
 *     24       33,554,431    1.1 GB        91 s
 *     25       67,108,863    2.1 GB       173 s
 *     30        2 · 10^9     killed at 8 GB, after 8 minutes
 *
 * From 22 levels on each one doubles the memory, so this is where it begins. Eight functions with 22 levels take no more than one.
 * Function types take no memory at any size: Lean gives them up after 17 s, at 18 levels as at 30.
 *
 * It is far above all that builds. The parts of the largest type that builds, and of the smallest that does not (the heartbeats of a
 * declaration, which count its work and not the time, so every machine agrees):
 *
 *     where the type stands         products                 functions
 *     a local that nothing uses     2,359,297 / 2,621,441    262,145 / 524,289
 *     a parameter                   1,572,863 / 2,097,151    131,072 / 262,144
 *     a list as a parameter         1,179,647 / 1,572,863    131,072 / 262,144
 *     a field of a record             589,823 / 1,048,575    262,144 / 262,144
 *     parameter and result            589,823 / 1,048,575     65,536 / 131,072
 *
 * So `PRODUCT_LIMIT` (`tuple-forms.ts`) is the least of the first column: a tuple with more parts is a structure.
 * One function type of 262,144 parts builds as the second field of a record and fails as the first: what else the declaration has counts
 * too, so there is no exact limit by place, and other places may build a little more. */
export const TYPE_TREE_LIMIT = 8_388_606

/** What Lean's compiler takes of one type (4.34.0): the constructors of a type with values in them, the fields of a constructor. */
const VARIANTS_LIMIT = 244
const FIELDS_LIMIT = 256

/** The members of a tuple: a product nests once for each. The time grows with their square, 16 s for 1,000 (T-P6-273). */
const MEMBERS_LIMIT = 1000

/** The check: another `limit` is the tests' control. */
export const typeTree = { limit: TYPE_TREE_LIMIT }

/** The parts of a type as Lean writes it, and the most that it, or a structure it names, is written in. */
interface Size {
  readonly own: number
  readonly largest: number
}

/** Which types and declarations of one program are over the limit. */
class LargeTypes {
  readonly #decls: TypeDecls
  readonly #limit = typeTree.limit
  readonly #sizes = new Map<TsirType, Size>()
  readonly #large = new Map<string, DeclRefusal>()

  constructor(decls: TypeDecls, gaveUp: ReadonlyMap<string, string>, defects: ReadonlyMap<string, Defect>) {
    this.#decls = decls
    for (const [id, decl] of decls) {
      const defect = defects.get(id)
      const said = gaveUp.get(id)
      const why = defect !== undefined ? defect.detail : said === undefined ? blamed(id, idModule(id)!, () => this.#own(decl)) : gaveUpOn(said)
      if (why !== undefined) this.#large.set(id, { code: defect === undefined ? "TSL-E500" : "TSL-E599", detail: why })
    }
    const next = (id: string): readonly string[] => declEdges(decls.get(id)!).map((edge) => edge.id)
    // What holds one of them has no type in Lean either.
    for (const id of addReaching(new Set(this.#large.keys()), decls.keys(), next)) {
      if (this.#large.has(id)) continue
      const held = next(id).find((other) => this.#large.has(other))!
      const { code, detail } = this.#large.get(held)!
      const holds = `holds \`${decls.get(held)!.name}\`, which`
      this.#large.set(id, code === "TSL-E500" ? { code, detail: `${holds} ${detail}` } : { code: "TSL-E507", detail: `${holds} the translator refused (${code})`, because: held })
    }
  }

  /** In how many parts Lean writes `type` out, or what is largest in the structures that `type` names. */
  size(type: TsirType): number {
    return walked(this.#sizeOf(type)).largest
  }

  /** Why the declaration `id` has no Lean type; `undefined` when it has one. */
  declaration(id: string): DeclRefusal | undefined {
    return this.#large.get(id)
  }

  /** Why a declaration with a value of `type` at `place` cannot be compiled; `undefined` when `type` itself is no reason. */
  why(type: TsirType, place: string): string | undefined {
    const long = this.#longTuple(type)
    if (long !== undefined) return `has ${place} with a tuple of ${long} members, more than the ${MEMBERS_LIMIT} that Lean builds in a bearable time: make it a list, or a record of shorter tuples`
    const size = this.size(type)
    if (size <= this.#limit) return undefined
    return `has ${place} of the type \`${this.#outline(type, 2)}\`, which Lean's compiler writes out in ${count(size)} parts, more than the ${count(this.#limit)} that it is asked for, since each further one takes memory: ${unaliased(type, this.#decls).k === "lib" ? LIBRARY_ADVICE : ADVICE}`
  }

  #own(decl: TsirTypeDecl): string | undefined {
    if (decl.k === "alias") return this.why(decl.target, "a target")
    if (decl.k === "union" && decl.variants.length > VARIANTS_LIMIT) return `has ${decl.variants.length} variants, more than the ${VARIANTS_LIMIT} that Lean's compiler takes: make it a union of smaller unions, each with a field of its own`
    if (decl.k !== "record") return undefined
    if (decl.fields.length > FIELDS_LIMIT) return `has ${decl.fields.length} fields, more than the ${FIELDS_LIMIT} that Lean's compiler takes: put a part of them into a record of its own`
    for (const field of decl.fields) {
      const why = this.why(field.type, `the field \`${field.name}\``)
      if (why !== undefined) return why
    }
    return undefined
  }

  /** The members of a tuple in `type` that is over the limit; one behind the name of a declaration is that declaration's. */
  #longTuple(type: TsirType): number | undefined {
    let found: number | undefined
    forEachNode(type, (node) => {
      if (node["k"] === "tuple" && Array.isArray(node["elems"]) && node["elems"].length > MEMBERS_LIMIT) found ??= node["elems"].length
    })
    return found
  }

  *#sizeOf(type: TsirType): Walk<Size> {
    const at = unaliased(type, this.#decls)
    const known = this.#sizes.get(at)
    if (known !== undefined) return known
    // An alias that reaches itself through containers only is refused where it is declared (`TSL-E503`).
    this.#sizes.set(at, { own: 1, largest: 1 })
    let own = ownParts(at)
    let largest = 0
    for (const part of partsInLean(at)) {
      const inner = yield* deeper(this.#sizeOf(part))
      own += inner.own
      largest = Math.max(largest, inner.largest)
    }
    // Lean stops at the name of a structure, whose fields are written out where it is declared.
    if (at.k === "tuple" && isStructure(at, this.#decls)) own = 1
    const size = { own, largest: Math.max(own, largest) }
    this.#sizes.set(at, size)
    return size
  }

  /** `type` as TypeScript writes it, `…` for what is more than `levels` deep. */
  #outline(type: TsirType, levels: number): string {
    const at = unaliased(type, this.#decls)
    const inner = (part: TsirType): string => (levels === 0 && partsOfType(part).length > 0 ? "…" : this.#outline(part, levels - 1))
    switch (at.k) {
      case "tuple": return `readonly [${at.elems.map(inner).join(", ")}]`
      case "array": return `readonly ${inner(at.elem)}[]`
      case "option": return `${inner(at.some)} | ${at.none === "null" ? "null" : "undefined"}`
      case "fn": return `(${at.params.map((param, i) => `p${i}: ${inner(param)}`).join(", ")}) => ${inner(at.result)}`
      case "ref": return this.#decls.get(at.decl)?.name ?? at.decl
      case "num": return "number"
      case "str": return "string"
      case "bool": return "boolean"
      case "lib": {
        // `pkg:effect/Effect#Effect`, `lib:ts/never#type`
        const name = idName(at.model.replace(/#type$/, ""))
        return `${name}${at.args.length === 0 ? "" : `<${at.args.map(inner).join(", ")}>`}`
      }
      default: return partsOfType(at).length === 0 ? at.k : `${at.k}<${partsOfType(at).map(inner).join(", ")}>`
    }
  }
}

/** What a user can do today, and what will make it needless. */
const ADVICE = "declare one level of it as an interface with two fields, whose name Lean's compiler does not write out"

const LIBRARY_ADVICE = "declare one level of it as an interface that has it in a field, whose name Lean's compiler does not write out"

const count = (size: number): string => (size < 1e7 ? String(size) : `about ${size.toExponential(0).replace("e+", " · 10^")}`)

const programs = new WeakMap<TypeDecls, LargeTypes>()

function largeTypes(decls: TypeDecls): LargeTypes {
  let known = programs.get(decls)
  if (known === undefined) programs.set(decls, (known = new LargeTypes(decls, new Map(), new Map())))
  return known
}

/** Why a declaration that Lean gave up on is not emitted; `said` is Lean's own message. */
export const gaveUpOn = (said: string): string => `is one that Lean gave up on (${said}): it is left out, with what uses it, so that the others keep their answers; make its types smaller`

/** Takes the types of `decls` that `gaveUp` names, and those that met an error of ours (`defects`, T-P6-772), for types with no Lean emission. Before
 * anything asks about a type of `decls`. */
export function withoutTypes(decls: TypeDecls, gaveUp: ReadonlyMap<string, string>, defects: ReadonlyMap<string, Defect> = new Map()): void {
  programs.set(decls, new LargeTypes(decls, gaveUp, defects))
}

/** Why the type declaration `id` of `decls` has no emission: it holds a type over the limit or one that met an error of ours, itself or in a declaration it mentions. */
export const largeDeclaration = (id: string, decls: TypeDecls): DeclRefusal | undefined => largeTypes(decls).declaration(id)

/** Why Lean would not build `source`: the first type over the limit that it has, by the place a reader looks at first; a
 * parameter, the result or the constant, then a value in the body. */
export function largeTypeIn(source: TsirFunction | TsirConst, decls: TypeDecls): string | undefined {
  const large = largeTypes(decls)
  const places: readonly (readonly [TsirType, string])[] = "body" in source
    ? [...source.params.map((param) => [param.type, `the parameter \`${param.name}\``] as const), [source.result, "a result"]]
    : [[source.type, "a value"]]
  for (const [type, place] of places) {
    const why = large.why(type, place)
    if (why !== undefined) return why
  }
  let found: string | undefined
  forEachNode(source, (node) => {
    if (found !== undefined) return
    if (node["k"] === "ref" && typeof node["decl"] === "string") {
      const why = large.declaration(node["decl"])
      if (why !== undefined) found = `uses \`${decls.get(node["decl"])!.name}\`, which has no Lean type: ${why.detail}`
      return
    }
    const type = node["type"]
    if (typeof type !== "object" || type === null || typeof (type as { readonly k?: unknown }).k !== "string") return
    const span = node["span"] as { readonly line: number; readonly column: number } | undefined
    const place = typeof node["name"] === "string" ? `the local \`${node["name"]}\`` : span === undefined ? "a value in its body" : `a value at line ${span.line}, column ${span.column}`
    found = large.why(type as TsirType, place)
  })
  return found
}

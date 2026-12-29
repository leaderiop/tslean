import type { TsirType } from "@ts-lean/tsir"
import { certain } from "../tsapi.ts"
import type { CheckerAdapter, Node, TypeRef } from "../tsapi.ts"

/* T-P6-647: of which types of the TSIR an object literal makes every value. In the TSIR the type of a class is a record like any other, and so is
 * what TypeScript derives from one (`interface I extends C`, `InstanceType<typeof C>`, `C & { … }`). */

/** Per checker, the types that were mapped to each declaration id. */
const mappedTo = new WeakMap<CheckerAdapter, Map<string, Map<number, TypeRef>>>()

/** Keeps that `type` was mapped to `mapped`. Nothing is asked of the checker about it here: a panic would refuse the declaration under way. */
export function noteMapped(adapter: CheckerAdapter, type: TypeRef, mapped: TsirType): void {
  let held = mapped
  while (held.k === "option") held = held.some
  if (held.k !== "ref") return
  const ids = mappedTo.get(adapter) ?? new Map<string, Map<number, TypeRef>>()
  mappedTo.set(adapter, ids)
  const types = ids.get(held.decl) ?? new Map<number, TypeRef>()
  ids.set(held.decl, types)
  types.set(adapter.typeId(type), type)
}

/** What is known of a type: an object literal makes its values, or a class does (or nobody can say), or it only stands for a type that is mapped by
 * itself (a type parameter, a conditional type). */
type Made = "literal" | "unknown" | "elsewhere"

const together = (parts: readonly Made[]): Made => (parts.includes("unknown") ? "unknown" : parts.includes("elsewhere") ? "elsewhere" : "literal")

/** The ids of the declarations whose objects are plain: each type that was mapped to the id is an interface, an object type or a combination of them,
 * with no class in it or among its bases. A private or a protected member comes from a class only. An id that is not here is not known to be plain.
 * To be asked when the program is built, while its project is open. */
export function plainTypes(adapter: CheckerAdapter): ReadonlySet<string> {
  const known = new Map<number, Made>()
  const read = (type: TypeRef): Made => {
    const facts = adapter.typeFacts(type)
    if (facts.has("union")) return together(certain(() => adapter.unionParts(type)).map(made))
    if (facts.has("intersection")) return together(certain(() => adapter.intersectionParts(type)).map(made))
    if (["typeParameter", "conditional", "substitution", "indexedAccess"].some((fact) => facts.has(fact as "conditional"))) return "elsewhere"
    if (facts.has("any") || facts.has("error") || facts.has("unknown")) return "unknown"
    if (!facts.has("object")) return "literal"
    const symbol = certain(() => adapter.typeSymbol(type))
    if (symbol === undefined) return "unknown"
    const symbolFacts = adapter.symbolFacts(symbol)
    if (symbolFacts.has("class")) return "unknown"
    if (!symbolFacts.has("interface")) return "literal"
    const bases = certain(() => adapter.baseTypes(type))
    const extending = certain(() => adapter.declarationsOf(symbol)).some((node) => (node as Node & { readonly heritageClauses?: readonly unknown[] }).heritageClauses !== undefined)
    if (extending && bases.length === 0) return "unknown"
    return bases.every((base) => made(base.type) === "literal") ? "literal" : "unknown"
  }
  const made = (type: TypeRef): Made => {
    const id = adapter.typeId(type)
    const found = known.get(id)
    if (found !== undefined) return found
    let answer: Made
    try {
      answer = read(type)
    } catch {
      answer = "unknown"
    }
    known.set(id, answer)
    return answer
  }
  const plain = new Set<string>()
  for (const [id, types] of mappedTo.get(adapter) ?? []) {
    const answers = new Set([...types.values()].map(made))
    if (answers.has("literal") && !answers.has("unknown")) plain.add(id)
  }
  return plain
}

import type { TsirType } from "@ts-lean/tsir"
import { certain, SyntaxKind, type CheckerAdapter, type Node, type TypeRef } from "../tsapi.ts"
import { modifiersOf } from "../lower/syntax-shape.ts"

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

/** What is known of a type: an object literal makes its values; a class does, and an object literal too (`open`: all that the class declares are public
 * properties); a class does (or nobody can say); or it only stands for a type that is mapped by itself (a type parameter, a conditional type). */
type Made = "literal" | "open" | "unknown" | "elsewhere"

const together = (parts: readonly Made[]): Made => (["unknown", "elsewhere", "open"] as const).find((made) => parts.includes(made)) ?? "literal"

const HIDING: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PrivateKeyword, SyntaxKind.ProtectedKeyword])

/** Whether TypeScript takes an object literal with the fields of the model for an object of the class `type`: every member is a property that any
 * code can name. A literal without its methods is not one. */
function isOpenClass(adapter: CheckerAdapter, type: TypeRef): boolean {
  return certain(() => adapter.properties(type)).every((member) => {
    const facts = adapter.symbolFacts(member)
    if (!facts.has("property") || facts.has("getAccessor") || facts.has("setAccessor")) return false
    const declared = certain(() => adapter.declarationsOf(member))
    return declared.length > 0 && declared.every((node) => (node as Node & { readonly name?: Node }).name?.kind !== SyntaxKind.PrivateIdentifier && !modifiersOf(node).some(({ kind }) => HIDING.has(kind)))
  })
}

export interface TypesByLiteral {
  readonly plainTypes: ReadonlySet<string>
  readonly openTypes: ReadonlySet<string>
  readonly classTypes: ReadonlySet<string>
}

/** `plainTypes`: the ids of the declarations whose objects are plain: each type that was mapped to the id is an interface, an object type or a combination of them,
 * with no class in it or among its bases. A private or a protected member comes from a class only. An id that is not here is not known to be plain.
 * `openTypes` (T-P6-648): the others of which TypeScript still takes an object literal with their fields, because every class in them has public
 * properties and nothing else.
 * `classTypes`: those that stand for a class, and an object of that class can be wherever the TSIR has the id. The TSIR can have one id for two classes with
 * the same fields, and TypeScript does not take an object of the one for the other when a member is hidden.
 * To be asked when the program is built, while its project is open. */
export function typesByLiteral(adapter: CheckerAdapter): TypesByLiteral {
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
    if (symbolFacts.has("class")) return isOpenClass(adapter, type) ? "open" : "unknown"
    if (!symbolFacts.has("interface")) return "literal"
    const bases = certain(() => adapter.baseTypes(type))
    const extending = certain(() => adapter.declarationsOf(symbol)).some((node) => (node as Node & { readonly heritageClauses?: readonly unknown[] }).heritageClauses !== undefined)
    if (extending && bases.length === 0) return "unknown"
    const ofBases = together(bases.map((base) => made(base.type)))
    return ofBases === "elsewhere" ? "unknown" : ofBases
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
  const plainTypes = new Set<string>()
  const openTypes = new Set<string>()
  const classTypes = new Set<string>()
  const isClass = (type: TypeRef): boolean => {
    const symbol = adapter.typeFacts(type).has("object") ? certain(() => adapter.typeSymbol(type)) : undefined
    return symbol !== undefined && adapter.symbolFacts(symbol).has("class")
  }
  const standsForClass = (types: readonly TypeRef[]): boolean => {
    try {
      const classes = types.filter(isClass)
      // `C | null` is mapped to the id too: what it holds is asked.
      return classes.length > 0 && classes.every((one) => types.every((type) => certain(() => adapter.isAssignable(one, type)) === true))
    } catch {
      return false
    }
  }
  for (const [id, types] of mappedTo.get(adapter) ?? []) {
    if (standsForClass([...types.values()])) classTypes.add(id)
    const answers = new Set([...types.values()].map(made))
    if (answers.has("unknown")) continue
    if (answers.has("open")) openTypes.add(id)
    else if (answers.has("literal")) plainTypes.add(id)
  }
  return { plainTypes, openTypes, classTypes }
}

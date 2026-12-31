import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import type { CheckerAdapter, Node } from "../tsapi.ts"
import type { Answer, AnswerKind, CheckerType, GenericInstance, TypeMapContext } from "./context.ts"
import { caches, noteDeclSite } from "./context.ts"
import { namesAType, nameSpelledAt } from "./names.ts"
import { typeArgumentsOf } from "./substitution.ts"

/* The one mapping of a type that is met many times: when an answer still holds, and when an expansion repeats another. */

/** Polymorphic recursion (T-P0-31): `instance` re-enters a generic whose expansion is in flight at a type argument that
 * properly contains a type argument of that enclosing instantiation (`Nest<number>` → `Nest<Nest<number>>`, or
 * `Nest<number[]>`). Each such step is a new instantiation, so the set never closes: it is refused, never expanded until
 * the depth bound. Conservative: a growing argument whose own instantiation would close is refused as well. */
export function repeatedExpansion(ctx: TypeMapContext, instance: GenericInstance): boolean {
  for (const outer of caches(ctx).expandingInstances.values()) {
    if (outer.symbolId !== instance.symbolId) continue
    const outerIds = new Set(outer.args.map((arg) => ctx.adapter.typeId(arg)))
    if (instance.args.some((arg) => properlyContains(ctx, arg, outerIds))) return true
  }
  return false
}

/** The ids of what a type holds in its type arguments, as far as it was read, and the types whose own arguments are still to be read, the nearest first. */
interface Contained { readonly ids: Set<number>; unread: { readonly type: CheckerType; readonly depth: number }[] }
const containedMemo = new WeakMap<CheckerAdapter, Map<number, Contained>>()
/** Whether a type argument of `type` (of a reference: an instantiation, an array), at any depth up to the bound, has one of `sought`. A growth hidden in a
 * union argument (`Nest<Nest<T> | undefined>`) is not seen here; it still stops, at the mapper depth bound (TSL-E118). Each is read once: every
 * instantiation that is expanded asks about its arguments, for each one around it, and what a type holds does not change. No more is read than up to the
 * first that is sought: an alias that grows in several directions holds exponentially many. */
function properlyContains(ctx: TypeMapContext, type: CheckerType, sought: ReadonlySet<number>): boolean {
  const { adapter } = ctx
  let memo = containedMemo.get(adapter)
  if (memo === undefined) containedMemo.set(adapter, (memo = new Map()))
  const root = adapter.typeId(type)
  let held = memo.get(root)
  if (held === undefined) memo.set(root, (held = { ids: new Set(), unread: [{ type, depth: 0 }] }))
  const { ids } = held
  const isHeld = (): boolean => [...sought].some((id) => ids.has(id))
  if (isHeld()) return true
  let read = 0
  try {
    for (const { type: holder, depth } of held.unread) {
      const parts = typeArgumentsOf(ctx, holder) ?? [] // a panic of the checker leaves the holder unread
      read++
      for (const part of parts) {
        const id = adapter.typeId(part)
        if (ids.has(id)) continue
        ids.add(id)
        if (depth < 16) held.unread.push({ type: part, depth: depth + 1 })
      }
      if (parts.length > 0 && isHeld()) return true
    }
    return false
  } finally {
    held.unread = held.unread.slice(read)
  }
}

/** The own alias whose name `at` spells, which {@link mapType} takes for the type `at` names. */
function aliasNamedAt(ctx: TypeMapContext, at: Node): string | undefined {
  if (!namesAType(ctx.adapter, at)) return undefined
  const spelled = nameSpelledAt(ctx.adapter, at)
  return caches(ctx).aliases.has(spelled) ? spelled : undefined
}

/** Whether the expansions under way tell the mapping of `answer` what they told it: that the types it refers to are being expanded, that
 * no other it asked about is, and that no instantiation it expands repeats one of theirs at a larger argument. */
function sameExpansions(ctx: TypeMapContext, { asked, within }: Answer): boolean {
  const { expanding, expandingInstances } = caches(ctx)
  for (const id of within) if (!expanding.has(id)) return false
  for (const id of expanding) if (asked.has(id) && !within.has(id)) return false
  if (expandingInstances.size === 0) return true
  for (const [id, instance] of asked) {
    if (instance !== undefined && !within.has(id) && repeatedExpansion(ctx, instance)) return false
  }
  return true
}

/** `map()`, the mapping of `type`, unless the type was mapped before and a second mapping would give the same: a type that several
 * fields mention is mapped once, and not once per path that leads to it, which are exponentially many in the depth of types that
 * mention another twice (T-P6-380).
 *
 * An answer is taken only where all that its mapping read is the same. What {@link mapType} and what it calls read, and how the
 * answer holds it:
 *
 * - The type, and what the checker and the syntax say of it and of the program: they do not change. So are the tables that hold only
 *   that (`declaredTypeNames`, the union aliases, the service table, the facts of the library types,
 *   the string literals).
 * - The caches: `state`, the number of what they hold. A write is a new number unless its cache is declared `unread`, so a new cache is
 *   held by default. A mapping that wrote is not kept: what it wrote would be missing.
 * - `settledRecords` and `unclaimableUnions`, which outlive a rollback and with it the number: a write forgets every answer.
 * - `typeBindings` and `instantiateConditional`: they are part of the answer.
 * - `at`: the alias it names is part of the answer. Else it is where a refusal and a site are, and no more.
 * - The depth: `height`, for the bound. (An opaque library type maps its arguments from depth 0: they count from there, so the height is
 *   at least what it needs.)
 * - The expansions under way (`expanding`, `expandingInstances`): `asked` and `within`, asked again by {@link sameExpansions}.
 * - The collection of another module, which refuses its classes until it is done: only a refusal depends on it.
 *
 * What a mapping refuses: a refusal is located, and it can come from the depth, from an expansion or from another module's collection,
 * so it is not kept. Nor is an answer whose mapping met one and mapped to something else (the name of an instantiation, a library
 * type, the array or the `Date` of a union, a trial that was undone): {@link mapType} counts each refusal, whatever its
 * reason, so no place that drops one has to say so. A panic of the checker is thrown through here, and nothing is kept.
 *
 * What a mapping writes beside the caches: the sites it notes (`noted`: a taken answer notes `at` too), and the data class of a record
 * and the record class of another module, which are written for good under the record they belong to. */
export function mappedOnce<A extends TsirType | Diagnostic | undefined>(ctx: TypeMapContext, kind: AnswerKind, type: CheckerType, at: Node, depth: number, maxDepth: number, map: () => A): A | TsirType {
  const own = caches(ctx)
  const answers = own.answers[kind]
  const id = ctx.adapter.typeId(type)
  const { state } = own
  const { typeBindings, instantiateConditional } = ctx
  const known = answers.get(id)
  if (
    known !== undefined && known.state === state && known.typeBindings === typeBindings && known.instantiateConditional === instantiateConditional &&
    depth + known.height <= maxDepth && known.alias === aliasNamedAt(ctx, at) && sameExpansions(ctx, known)
  ) {
    own.reached = Math.max(own.reached, depth + known.height)
    for (const decl of known.noted) noteDeclSite(ctx, decl, at)
    for (const [object, instance] of known.asked) own.asked.set(object, instance)
    return known.mapped
  }
  const outer = { reached: own.reached, noted: own.noted, asked: own.asked }
  const { refused } = own
  own.reached = depth
  own.noted = own.noting()
  own.asked = new Map()
  try {
    const mapped = map()
    if (mapped !== undefined && !("code" in mapped) && own.state === state && own.refused === refused) {
      const { asked } = own
      const within = new Set([...own.expanding].filter((object) => asked.has(object)))
      answers.set(id, { mapped, state, typeBindings, instantiateConditional, alias: aliasNamedAt(ctx, at), height: own.reached - depth, asked, within, noted: new Set(own.noted) })
    }
    return mapped
  } finally {
    for (const decl of own.noted) outer.noted.add(decl)
    for (const [object, instance] of own.asked) outer.asked.set(object, instance)
    own.reached = Math.max(outer.reached, own.reached)
    own.noted = outer.noted
    own.asked = outer.asked
  }
}

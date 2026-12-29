import type { Node, TypeAliasDeclaration, UnionTypeNode } from "../tsapi.ts"
import { certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"
import { caches } from "./context.ts"
import { propertyNameOf } from "./names.ts"
import { flatMembers } from "./substitution.ts"

/* Which alias of a module declares a union: the one that spells its members. */

/** The members of a union that are no nil, and which nils it has: `undefined`, `null` or both. */
export function splitNils(ctx: TypeMapContext, given: readonly CheckerType[]): { readonly rest: readonly CheckerType[]; readonly none: "undef" | "null" | "both" | undefined } {
  const rest: CheckerType[] = []
  let none: "undef" | "null" | "both" | undefined
  for (const part of flatMembers(ctx.adapter, given)) {
    const facts = ctx.adapter.typeFacts(part)
    if (facts.has("undefined")) none = none === "null" || none === "both" ? "both" : "undef"
    else if (facts.has("null")) none = none === "undef" || none === "both" ? "both" : "null"
    else rest.push(part)
  }
  return { rest, none }
}

/** A type alias of the module whose type is a union of object types, beside nils or not (T-P6-154). */
interface UnionAlias {
  readonly name: string
  /** The members of its union that are no nil, in the checker's order. */
  readonly members: readonly CheckerType[]
  /** The type node the alias names. */
  readonly target: Node
  readonly nilable: boolean
}

/** The union aliases of a module by the key of their members ({@link membersKey}), in source order: a function of the source
 * alone, so no rollback concerns it. An alias set aside later stays, and a use of its union is refused with it
 * ({@link mapNamedUnion}). */
const unionAliasesOf = new WeakMap<TypeMapContext, ReadonlyMap<string, readonly UnionAlias[]>>()

/** The identity of a union's members without the nils: their checker type ids, in no order. `undefined` unless there are two or
 * more and each is an object type: no other union has a declaration that an alias names. */
export function membersKey(ctx: TypeMapContext, parts: readonly CheckerType[]): { readonly key: string; readonly nilable: boolean; readonly rest: readonly CheckerType[] } | undefined {
  const { rest, none } = splitNils(ctx, parts)
  if (rest.length < 2 || !rest.every((part) => ctx.adapter.typeFacts(part).has("object"))) return undefined
  return { key: rest.map((part) => ctx.adapter.typeId(part)).sort((a, b) => a - b).join(), nilable: none !== undefined, rest }
}

/** The union aliases of the module by their members, read once. A panic refuses the declaration being mapped (`certain`), as a
 * union taken for undeclared would be declared a second time. `undefined` before the collection, and after its rollback: no
 * alias declares anything there. */
export function unionAliases(ctx: TypeMapContext): ReadonlyMap<string, readonly UnionAlias[]> | undefined {
  if (caches(ctx).namedAliases.size === 0) return undefined
  const known = unionAliasesOf.get(ctx)
  if (known !== undefined) return known
  const table = new Map<string, UnionAlias[]>()
  for (const statement of ctx.sourceFile.statements ?? []) {
    if (statement.kind !== SyntaxKind.TypeAliasDeclaration) continue
    const { name: nameNode, type: target } = statement as unknown as TypeAliasDeclaration
    const name = propertyNameOf(ctx.adapter, nameNode)
    // A generic alias has no one union (T-P6-13), and one a contained panic set aside is not collected.
    if (!caches(ctx).namedAliases.has(name)) continue
    const type = certain(() => ctx.adapter.typeAt(target))
    const members = type === undefined ? undefined : membersKey(ctx, certain(() => ctx.adapter.unionParts(type)))
    if (members !== undefined) table.set(members.key, [...(table.get(members.key) ?? []), { name, members: members.rest, target, nilable: members.nilable }])
  }
  unionAliasesOf.set(ctx, table)
  return table
}

/** The nodes a union alias spells, through unions and parentheses, in source order: each is a member, or a type with several. */
export const memberNodesOf = (node: Node): readonly Node[] =>
  node.kind === SyntaxKind.UnionType ? (node as UnionTypeNode).types.flatMap(memberNodesOf)
  : node.kind === SyntaxKind.ParenthesizedType ? memberNodesOf((node as unknown as { readonly type: Node }).type)
  : [node]

/** Whether the target of a union alias spells the members: no one node of it, through unions and parentheses, already holds them
 * all, as `U` does in `U | undefined`, and as `Maybe<U>` and `NonNullable<M>` do. */
function spellsMembers(ctx: TypeMapContext, target: Node, key: string): boolean {
  return !memberNodesOf(target).some((node) => {
    const leaf = certain(() => ctx.adapter.typeAt(node))
    return leaf !== undefined && membersKey(ctx, certain(() => ctx.adapter.unionParts(leaf)))?.key === key
  })
}

/** The alias whose declaration holds the members of a union of object types, given by its parts (T-P6-154). The members decide
 * it, never the way the union is written: `U`, `U | undefined`, `Maybe<U>`, `NonNullable<Maybe<U>>`, `Exclude<…>`, an alias of any
 * of them and the union a test leaves have the members of `U`, so all are at the declaration `U`. Among the aliases with these
 * members it is the first in source order that spells them, before one that takes them from another type; and among those,
 * one that adds no nil. The answer is read from the declarations, so it is the same whichever alias is mapped first, and while
 * one of them is in flight. A union that stays in another module is its declaration there, given by its id (T-P6-413), whatever alias of
 * this module takes its members. `undefined` when no alias has these members. */
export function declaredUnionOf(ctx: TypeMapContext, parts: readonly CheckerType[]): string | undefined {
  const members = membersKey(ctx, parts)
  if (members === undefined) return undefined
  return caches(ctx).foreign.unions.get(members.key) ?? declaringAlias(ctx, members.key)?.name
}

/** The unions that the aliases of the module declare: their members ({@link membersKey}) and the alias that declares each. */
export const unionsByMembers = (ctx: TypeMapContext): readonly (readonly [members: string, alias: string])[] =>
  [...(unionAliases(ctx)?.keys() ?? [])].flatMap((key) => {
    const alias = declaringAlias(ctx, key)?.name
    return alias === undefined ? [] : [[key, alias] as const]
  })

/** The alias that declares the union with the members `key` ({@link declaredUnionOf}). */
export function declaringAlias(ctx: TypeMapContext, key: string): UnionAlias | undefined {
  const aliases = unionAliases(ctx)?.get(key) ?? []
  if (aliases.length < 2) return aliases[0]
  const spelled = aliases.filter((alias) => spellsMembers(ctx, alias.target, key))
  const named = spelled.length > 0 ? spelled : aliases
  return named.find((alias) => !alias.nilable) ?? named[0]!
}

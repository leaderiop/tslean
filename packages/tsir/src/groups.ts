import type { TsirType, TsirTypeDecl, TypeId } from "./schema.ts"
import { metAgain } from "./shared-types.ts"

/* Recursive groups of type declarations (T-P0-29).
 *
 * A group is a strongly connected component of the declaration graph: a
 * record points at every declaration its field types mention, a union at its
 * variant records, a `typeofUnion` at the enums and the record among its members. A group with a cycle (more than one member, or a member
 * that mentions itself) is a recursive or mutually recursive family. The
 * graph is DERIVED from the declarations, so the schema needs no group field
 * and an older decoder reads the same declarations unchanged. */

/** One edge of the declaration graph. `blocked` is set when the path to the
 * target crosses a position a recursive type cannot go through in v0: a
 * `Map`/`Set` value (EL-COMP-009, ADR-EL-012: collections grow without bound)
 * or a function type (Lean: a `JsResult` result is a definition, not an
 * inductive, so the occurrence is not a valid recursive one; measured on Lean
 * 4.34.0). Array, option and tuple positions are the ones Lean's
 * nested-inductive support accepts. */
export interface DeclEdge {
  readonly id: TypeId
  readonly blocked: boolean
}

/** The edges of the types of one declaration. A type that several paths lead to is walked once for either value of `blocked`. */
interface Edges {
  readonly found: DeclEdge[]
  readonly blocked: Set<object>
  readonly open: Set<object>
}

function collectEdges(type: TsirType, blocked: boolean, edges: Edges): void {
  if (metAgain(type, blocked ? edges.blocked : edges.open)) return
  switch (type.k) {
    case "ref": edges.found.push({ id: type.decl, blocked }); return
    case "array": collectEdges(type.elem, blocked, edges); return
    case "option": collectEdges(type.some, blocked, edges); return
    case "tuple": for (const e of type.elems) collectEdges(e, blocked, edges); return
    case "map": collectEdges(type.key, true, edges); collectEdges(type.value, true, edges); return
    case "set": collectEdges(type.elem, true, edges); return
    case "fn":
      for (const p of type.params) collectEdges(p, true, edges)
      collectEdges(type.result, true, edges)
      return
    case "lib": for (const a of type.args) collectEdges(a, true, edges); return
    default: return
  }
}

/** The declarations `decl` mentions, in declaration order. */
export function declEdges(decl: TsirTypeDecl): readonly DeclEdge[] {
  const edges: Edges = { found: [], blocked: new Set(), open: new Set() }
  if (decl.k === "record") for (const f of decl.fields) collectEdges(f.type, false, edges)
  else if (decl.k === "union") for (const v of decl.variants) edges.found.push({ id: v.record, blocked: false })
  else if (decl.k === "alias") collectEdges(decl.target, false, edges)
  // A `typeofUnion` member is a primitive, a string enum or a record (T-P6-108): a record that holds the union is a cycle.
  else if (decl.k === "typeofUnion") for (const m of decl.members) collectEdges(m, false, edges)
  return edges.found
}

/** Strongly connected components (Tarjan; ids visited in sorted order, so the
 * result is deterministic). Every declaration maps to the sorted member list
 * of its component. References to ids outside `decls` are ignored. */
export function declarationGroups(decls: ReadonlyMap<string, TsirTypeDecl>): ReadonlyMap<string, readonly string[]> {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const groups = new Map<string, readonly string[]>()
  let counter = 0
  const connect = (id: string): void => {
    index.set(id, counter)
    low.set(id, counter)
    counter += 1
    stack.push(id)
    onStack.add(id)
    for (const edge of declEdges(decls.get(id)!)) {
      if (!decls.has(edge.id)) continue
      if (!index.has(edge.id)) {
        connect(edge.id)
        low.set(id, Math.min(low.get(id)!, low.get(edge.id)!))
      } else if (onStack.has(edge.id)) {
        low.set(id, Math.min(low.get(id)!, index.get(edge.id)!))
      }
    }
    if (low.get(id) === index.get(id)) {
      const members: string[] = []
      for (;;) {
        const member = stack.pop()!
        onStack.delete(member)
        members.push(member)
        if (member === id) break
      }
      members.sort()
      for (const member of members) groups.set(member, members)
    }
  }
  for (const id of [...decls.keys()].sort()) if (!index.has(id)) connect(id)
  return groups
}

/** Is `id` part of a cycle: a group of several members, or a self-reference? */
export function isRecursive(decls: ReadonlyMap<string, TsirTypeDecl>, groups: ReadonlyMap<string, readonly string[]>, id: string): boolean {
  const group = groups.get(id)
  if (group === undefined) return false
  if (group.length > 1) return true
  return declEdges(decls.get(id)!).some((edge) => edge.id === id)
}

import type { TsirType, TsirTypeDecl, TypeId } from "./schema.ts"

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

function collectEdges(type: TsirType, blocked: boolean, out: DeclEdge[]): void {
  switch (type.k) {
    case "ref": out.push({ id: type.decl, blocked }); return
    case "array": collectEdges(type.elem, blocked, out); return
    case "option": collectEdges(type.some, blocked, out); return
    case "tuple": for (const e of type.elems) collectEdges(e, blocked, out); return
    case "map": collectEdges(type.key, true, out); collectEdges(type.value, true, out); return
    case "set": collectEdges(type.elem, true, out); return
    case "fn":
      for (const p of type.params) collectEdges(p, true, out)
      collectEdges(type.result, true, out)
      return
    case "lib": for (const a of type.args) collectEdges(a, true, out); return
    default: return
  }
}

/** The declarations `decl` mentions, in declaration order. */
export function declEdges(decl: TsirTypeDecl): readonly DeclEdge[] {
  const out: DeclEdge[] = []
  if (decl.k === "record") for (const f of decl.fields) collectEdges(f.type, false, out)
  else if (decl.k === "union") for (const v of decl.variants) out.push({ id: v.record, blocked: false })
  else if (decl.k === "alias") collectEdges(decl.target, false, out)
  // A `typeofUnion` member is a primitive, a string enum or a record (T-P6-108): a record that holds the union is a cycle.
  else if (decl.k === "typeofUnion") for (const m of decl.members) collectEdges(m, false, out)
  return out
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

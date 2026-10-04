import type { Place, TsirStmt } from "@ts-lean/tsir"
import { assertNever } from "./refusal.ts"

/** Scope analysis over TSIR statement lists (ADR-EL-010).
 *
 * It runs on a function whose ids are its emitted names (`scoped-names.ts`,
 * T-P0-58): a name is shared only by bindings in disjoint scopes, so which
 * variable an assignment writes is decided by the block scoping of the emitted
 * Lean, which is JS's: a `let` declares its name for the rest of its block, a
 * `for…of` binding and a `for` initialiser for the loop, a catch binding for
 * its handler. */

/** The Lean-side name of a local id (`LeanNames.local`). */
export type LocalName = (id: string) => string

/** The Lean-side name of a declared local (the emitter's convention). */
export function declaredName(id: string, fallback: string, local: LocalName): string {
  return local(id) || fallback
}

/** The root local an assignment place writes. */
export function placeRootName(place: Place, local: LocalName): string {
  return place.k === "local" ? local(String(place.local)) : placeRootName(place.base, local)
}

/** The locals that `stmts` assign (as the root of an assignment place) and
 * that are declared OUTSIDE `stmts`: the state a loop carries from one
 * iteration to the next, or the writes a `try` block would make to its
 * enclosing scope. Sorted, so the order is deterministic. */
export function assignedOuterLocals(stmts: readonly TsirStmt[], local: LocalName): readonly string[] {
  const out = new Set<string>()
  walkBlock(stmts, new Set(), out, local)
  return [...out].sort()
}

function walkBlock(list: readonly TsirStmt[], outer: ReadonlySet<string>, out: Set<string>, local: LocalName): void {
  const scope = new Set(outer)
  for (const stmt of list) walkStmt(stmt, scope, out, local)
}

function walkStmt(stmt: TsirStmt, scope: Set<string>, out: Set<string>, local: LocalName): void {
  switch (stmt.k) {
    case "let":
      scope.add(declaredName(String(stmt.id), stmt.name, local))
      return
    case "assign": {
      const root = placeRootName(stmt.target, local)
      if (!scope.has(root)) out.add(root)
      return
    }
    case "expr":
    case "return":
    case "throw":
    case "break":
    case "continue":
      return
    case "if":
      walkBlock(stmt.then, scope, out, local)
      walkBlock(stmt.else, scope, out, local)
      return
    case "switch":
      for (const c of stmt.cases) walkBlock(c.body, scope, out, local)
      if (stmt.default !== null) walkBlock(stmt.default, scope, out, local)
      return
    case "forOf": {
      const inner = new Set(scope)
      inner.add(local(String(stmt.binding)))
      walkBlock(stmt.body, inner, out, local)
      return
    }
    case "loop": {
      const inner = new Set(scope)
      for (const s of stmt.init) walkStmt(s, inner, out, local)
      walkBlock(stmt.update, inner, out, local)
      walkBlock(stmt.body, inner, out, local)
      return
    }
    case "try": {
      walkBlock(stmt.body, scope, out, local)
      if (stmt.handler !== null) {
        const inner = new Set(scope)
        if (stmt.catchBinding !== null) inner.add(local(String(stmt.catchBinding)))
        walkBlock(stmt.handler, inner, out, local)
      }
      if (stmt.finalizer !== null) walkBlock(stmt.finalizer, scope, out, local)
      return
    }
    case "genBlock":
      walkBlock(stmt.body, scope, out, local)
      return
    default:
      assertNever(stmt, "TSIR statement")
  }
}

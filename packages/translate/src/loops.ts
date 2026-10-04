import type { Place, TsirStmt } from "@ts-lean/tsir"
import { assertNever } from "./refusal.ts"
import { localName } from "./lean-names.ts"

/** Scope analysis over TSIR statement lists (ADR-EL-010).
 *
 * It runs on a function whose ids are its emitted names (`scoped-names.ts`,
 * T-P0-58): a name is shared only by bindings in disjoint scopes, so which
 * variable an assignment writes is decided by the block scoping of the emitted
 * Lean, which is JS's: a `let` declares its name for the rest of its block, a
 * `for…of` binding and a `for` initialiser for the loop, a catch binding for
 * its handler. */

/** The Lean-side name of a declared local (the emitter's convention). */
export function declaredName(id: string, fallback: string): string {
  return localName(id) || fallback
}

/** The root local an assignment place writes. */
export function placeRootName(place: Place): string {
  return place.k === "local" ? localName(String(place.local)) : placeRootName(place.base)
}

/** The locals that `stmts` assign (as the root of an assignment place) and
 * that are declared OUTSIDE `stmts`: the state a loop carries from one
 * iteration to the next, or the writes a `try` block would make to its
 * enclosing scope. Sorted, so the order is deterministic. */
export function assignedOuterLocals(stmts: readonly TsirStmt[]): readonly string[] {
  const out = new Set<string>()
  walkBlock(stmts, new Set(), out)
  return [...out].sort()
}

function walkBlock(list: readonly TsirStmt[], outer: ReadonlySet<string>, out: Set<string>): void {
  const scope = new Set(outer)
  for (const stmt of list) walkStmt(stmt, scope, out)
}

function walkStmt(stmt: TsirStmt, scope: Set<string>, out: Set<string>): void {
  switch (stmt.k) {
    case "let":
      scope.add(declaredName(String(stmt.id), stmt.name))
      return
    case "assign": {
      const root = placeRootName(stmt.target)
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
      walkBlock(stmt.then, scope, out)
      walkBlock(stmt.else, scope, out)
      return
    case "switch":
      for (const c of stmt.cases) walkBlock(c.body, scope, out)
      if (stmt.default !== null) walkBlock(stmt.default, scope, out)
      return
    case "forOf": {
      const inner = new Set(scope)
      inner.add(localName(String(stmt.binding)))
      walkBlock(stmt.body, inner, out)
      return
    }
    case "loop": {
      const inner = new Set(scope)
      for (const s of stmt.init) walkStmt(s, inner, out)
      walkBlock(stmt.update, inner, out)
      walkBlock(stmt.body, inner, out)
      return
    }
    case "try": {
      walkBlock(stmt.body, scope, out)
      if (stmt.handler !== null) {
        const inner = new Set(scope)
        if (stmt.catchBinding !== null) inner.add(localName(String(stmt.catchBinding)))
        walkBlock(stmt.handler, inner, out)
      }
      if (stmt.finalizer !== null) walkBlock(stmt.finalizer, scope, out)
      return
    }
    case "genBlock":
      walkBlock(stmt.body, scope, out)
      return
    default:
      assertNever(stmt, "TSIR statement")
  }
}

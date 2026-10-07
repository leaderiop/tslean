import type { Place, TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { callsOf } from "./backward-mode.ts"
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

/** The places a call writes back (T-OUT-03): the assignments a call of a backward function makes to the locals it
 * passes at its mutated positions (`backward-mode.ts`). A forward call writes none. */
export type WriteBacks = (call: Extract<TsirExpr, { readonly k: "call" }>) => readonly (Place | null)[]

/** The locals that `stmts` assign (as the root of an assignment place, or of an argument a backward call writes
 * back to: `writeBacks`) and that are declared OUTSIDE `stmts`: the state a loop carries from one iteration to the
 * next, or the writes a `try` block would make to its enclosing scope. Sorted, so the order is deterministic. */
export function assignedOuterLocals(stmts: readonly TsirStmt[], local: LocalName, writeBacks: WriteBacks = () => []): readonly string[] {
  const out = new Set<string>()
  walkBlock(stmts, new Set(), out, { local, writeBacks })
  return [...out].sort()
}

interface Walk {
  readonly local: LocalName
  readonly writeBacks: WriteBacks
}

function walkBlock(list: readonly TsirStmt[], outer: ReadonlySet<string>, out: Set<string>, walk: Walk): void {
  const scope = new Set(outer)
  for (const stmt of list) walkStmt(stmt, scope, out, walk)
}

/** The writes the calls of an expression position make (evaluated before the statement's own effects). */
function walkCalls(node: TsirExpr | null, scope: ReadonlySet<string>, out: Set<string>, walk: Walk): void {
  for (const call of callsOf(node)) {
    for (const place of walk.writeBacks(call)) {
      if (place === null) continue
      const root = placeRootName(place, walk.local)
      if (!scope.has(root)) out.add(root)
    }
  }
}

function walkStmt(stmt: TsirStmt, scope: Set<string>, out: Set<string>, walk: Walk): void {
  const { local } = walk
  switch (stmt.k) {
    case "let":
      walkCalls(stmt.init, scope, out, walk)
      scope.add(declaredName(String(stmt.id), stmt.name, local))
      return
    case "assign": {
      walkCalls(stmt.value, scope, out, walk)
      const root = placeRootName(stmt.target, local)
      if (!scope.has(root)) out.add(root)
      return
    }
    case "expr":
      walkCalls(stmt.expr, scope, out, walk)
      return
    case "return":
    case "throw":
      walkCalls(stmt.value, scope, out, walk)
      return
    case "break":
    case "continue":
      return
    case "if":
      walkCalls(stmt.cond, scope, out, walk)
      walkBlock(stmt.then, scope, out, walk)
      walkBlock(stmt.else, scope, out, walk)
      return
    case "switch":
      walkCalls(stmt.scrutinee, scope, out, walk)
      for (const c of stmt.cases) walkBlock(c.body, scope, out, walk)
      if (stmt.default !== null) walkBlock(stmt.default, scope, out, walk)
      return
    case "forOf": {
      walkCalls(stmt.iterable, scope, out, walk)
      const inner = new Set(scope)
      inner.add(local(String(stmt.binding)))
      walkBlock(stmt.body, inner, out, walk)
      return
    }
    case "loop": {
      const inner = new Set(scope)
      for (const s of stmt.init) walkStmt(s, inner, out, walk)
      walkCalls(stmt.cond, inner, out, walk)
      walkBlock(stmt.update, inner, out, walk)
      walkBlock(stmt.body, inner, out, walk)
      return
    }
    case "try": {
      walkBlock(stmt.body, scope, out, walk)
      if (stmt.handler !== null) {
        const inner = new Set(scope)
        if (stmt.catchBinding !== null) inner.add(local(String(stmt.catchBinding)))
        walkBlock(stmt.handler, inner, out, walk)
      }
      if (stmt.finalizer !== null) walkBlock(stmt.finalizer, scope, out, walk)
      return
    }
    case "genBlock":
      walkBlock(stmt.body, scope, out, walk)
      return
    default:
      assertNever(stmt, "TSIR statement")
  }
}

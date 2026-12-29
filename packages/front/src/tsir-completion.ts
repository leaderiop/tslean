import type { TsirStmt } from "@ts-lean/tsir"

/* Which statements control can leave by their end, read from the TSIR alone. */

/** Can control reach the end of `stmts`? `false` only when it provably cannot: some statement of the list cannot complete
 * (a statement after it is dead). A `switch` clause that cannot complete cannot fall through (T-P0-52: a clause ending
 * in `continue`, `break L` or `throw` was refused `TSL-E235`; T-CHK-34: nor can a `try`, a nested `switch` or an
 * infinite loop that leaves on every path).
 *
 * SOUNDNESS: this answers `false` ("cannot complete") only when no path of the statement reaches its end, and `true`
 * for every shape it does not decide. A wrong `false` would lower a clause that falls through in JavaScript as one that
 * does not (the next clause's body silently not run), so every rule below is the ECMAScript completion of the statement,
 * read conservatively. */
export function completesNormally(stmts: readonly TsirStmt[]): boolean {
  return !stmts.some(cannotComplete)
}

/** Can control never reach the point just after `stmt`? Memoized per statement object: a loop asks its body about `break`s,
 * which asks every statement of the body whether it completes, which asks its own body again, so nested loops would
 * otherwise cost exponentially in their depth. */
const cannotCompleteMemo = new WeakMap<TsirStmt, boolean>()

function cannotComplete(stmt: TsirStmt): boolean {
  let answer = cannotCompleteMemo.get(stmt)
  if (answer === undefined) {
    answer = decideCannotComplete(stmt)
    cannotCompleteMemo.set(stmt, answer)
  }
  return answer
}

function decideCannotComplete(stmt: TsirStmt): boolean {
  switch (stmt.k) {
    case "break":
    case "continue":
    case "return":
    case "throw":
      return true
    case "if":
      // An absent `else` is the empty list, which completes.
      return !completesNormally(stmt.then) && !completesNormally(stmt.else)
    case "try": {
      // A `finally` that leaves overrides whatever the block and the handler did. Otherwise the statement leaves when the
      // block cannot complete and, when there is a handler, the handler cannot either (the block may throw before its jump
      // and enter the handler). The finalizer that completes re-raises the abrupt completion it interrupted.
      if (stmt.finalizer !== null && !completesNormally(stmt.finalizer)) return true
      if (completesNormally(stmt.body)) return false
      return stmt.handler === null || !completesNormally(stmt.handler)
    }
    case "switch": {
      // Without a `default` the scrutinee can match no clause, and the statement completes.
      if (stmt.default === null) return false
      // Every clause leaves, and no `break` of this switch is inside one: that `break` leaves the switch and continues after it.
      const clauses = [...stmt.cases.map((c) => c.body), stmt.default]
      return clauses.every((body) => !completesNormally(body) && !breaksOut(body, null, true))
    }
    case "loop": {
      // Only the literal `true` (or an absent `for` test) never ends the loop by its test, and only a `break` that targets
      // the loop ends it otherwise. `continue` re-enters it. A loop with any other test completes.
      const infinite = stmt.cond === null || (stmt.cond.k === "lit" && stmt.cond.value === true)
      return infinite && !breaksOut(stmt.body, stmt.label, true)
    }
    default:
      // `let`, `assign`, `expr`, `forOf` (the iterable can be empty), `genBlock` (adapter-owned): complete.
      return false
  }
}

/** Can a `break` reach a loop labelled `label` (a `break L`), or, when `unlabelled`, the innermost loop or switch around
 * `stmts` (a `break` that no inner loop or switch captures)? Labels name loops only (the lowering refuses any other
 * labelled statement, TSL-E236), so a `break` of another label never targets the statement asked about. A statement
 * after one that cannot complete is dead, and so is a `break` inside it. */
function breaksOut(stmts: readonly TsirStmt[], label: string | null, unlabelled: boolean): boolean {
  for (const stmt of stmts) {
    if (breaksOutOf(stmt, label, unlabelled)) return true
    if (cannotComplete(stmt)) return false
  }
  return false
}

function breaksOutOf(stmt: TsirStmt, label: string | null, unlabelled: boolean): boolean {
  switch (stmt.k) {
    case "break":
      return stmt.label === null ? unlabelled : stmt.label === label
    case "if":
      return breaksOut(stmt.then, label, unlabelled) || breaksOut(stmt.else, label, unlabelled)
    case "try":
      // A finalizer that cannot complete replaces the completion of the block and the handler: their `break`s never leave.
      if (stmt.finalizer !== null && !completesNormally(stmt.finalizer)) return breaksOut(stmt.finalizer, label, unlabelled)
      return breaksOut(stmt.body, label, unlabelled)
        || (stmt.handler !== null && breaksOut(stmt.handler, label, unlabelled))
        || (stmt.finalizer !== null && breaksOut(stmt.finalizer, label, unlabelled))
    case "genBlock":
      return breaksOut(stmt.body, label, unlabelled)
    case "switch":
      // An unlabelled `break` inside leaves the inner switch, not this statement.
      return stmt.cases.some((c) => breaksOut(c.body, label, false)) || (stmt.default !== null && breaksOut(stmt.default, label, false))
    case "forOf":
    case "loop":
      return breaksOut(stmt.body, label, false)
    default:
      return false
  }
}

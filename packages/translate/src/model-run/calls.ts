import { idName } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirStmt, Walk } from "@ts-lean/tsir"
import { isUnitType, isOptionType } from "../types.ts"
import { FRAME_DEPTH, NODE_COST } from "./costs.ts"
import { ev } from "./evaluation.ts"
import type { ProgramIndex } from "../program.ts"
import type { Run } from "./run.ts"
import { block } from "./statements.ts"
import { Blocked, Fail, fail, TooDear, Undecided } from "./stops.ts"
import { NOTHING, Scope, Thrown } from "./values.ts"
import type { Fn, Frame, Held, Value } from "./values.ts"

/** The constants and the functions of the program: a constant is a run of its own. */

export const THROWS = "its evaluation throws, which fails the load of the module"

/** What a reader of a constant whose run ended with `error` is told: the constants below it on the path, and the reason. */
export function blockedBy(error: unknown): { readonly reads: readonly string[]; readonly why: string } {
  if (error instanceof Blocked) return { reads: error.reads, why: error.why }
  if (error instanceof Fail || error instanceof TooDear || error instanceof Undecided) return { reads: [], why: error.why }
  if (error instanceof Thrown) return { reads: [], why: THROWS }
  throw error
}

export function* constantValue(run: Run, id: string): Walk<Value> {
  const known = run.constants.get(id)
  if (known !== undefined) {
    if (known.state === "done") {
      if (!run.counted.has(id)) {
        run.reads(known.text)
        run.spend(known.work - known.text)
      }
      run.counted.add(id)
      run.hold({ deferred: known.deferred, unread: known.depth })
      for (const [text, steps] of known.joined) run.copies(text, steps)
      return known.value
    }
    throw known.state === "running" ? new Undecided(`\`${idName(id)}\` is read while it is being evaluated`) : new Blocked([id, ...known.reads], known.why)
  }
  const decl = run.program.declaration(id)
  if (decl === undefined || decl.kind !== "constant") throw new Undecided(`\`${id}\` is not a constant of the program`)
  run.constants.set(id, { state: "running" })
  // A constant is its own run, counted from none, so that whether it completes does not depend on its reader. The reader's proof
  // evaluates it again.
  const [peak, work, text, counted, joined] = [run.peak, run.work, run.text, run.counted, run.joined]
  run.peak = 0
  run.work = 0
  run.text = 0
  run.joined = new Map()
  run.counted = new Set()
  try {
    const [value, { deferred }] = yield* run.apart(ev(run, decl.node.value, new Scope(null, decl.node), { depth: 0 }))
    run.constants.set(id, { state: "done", value, work: run.work, text: run.text, depth: run.peak, deferred, joined: run.joined })
  } catch (error) {
    const blocked = blockedBy(error)
    run.constants.set(id, { state: "blocked", ...blocked })
    throw new Blocked([id, ...blocked.reads], blocked.why)
  } finally {
    run.peak = peak
    run.work = work
    run.text = text
    run.counted = counted
    run.joined = joined
  }
  return yield* constantValue(run, id)
}

/** Why no call of `fn` has a value Lean can compute, whatever its arguments; `undefined`: one can have one. (A constant that
 * would hold one that writes its parameters is refused itself.) */
function uncomputable(fn: TsirFunction, program: ProgramIndex): string | undefined {
  const id = String(fn.id)
  if (program.recursive(id)) return `it calls \`${idName(id)}\`, which is recursive (a \`partial_fixpoint\`, not reduced by Lean)`
  if (fn.effects.async) return `it calls \`${idName(id)}\`, which is asynchronous`
  return undefined
}

export function functionValue(run: Run, fn: TsirFunction): Fn {
  const blocker = uncomputable(fn, run.program)
  return { k: "fn", params: fn.params, body: fn.body, scope: new Scope(null, fn), result: fn.result, ...(blocker === undefined ? {} : { blocker }) }
}

/** The call of `f`, `held` saying how deep the kernel nests on each argument. */
export function* callFunction(run: Run, f: Fn, args: readonly Value[], fr: Frame, held: readonly Held[]): Walk<Value> {
  // Judged at the call, whatever holds the function (another constant, a record, a parameter): one that is only held has a value.
  if (f.blocker !== undefined) throw new Fail(f.blocker)
  run.spend(NODE_COST)
  const inner: Frame = { depth: fr.depth + FRAME_DEPTH }
  run.note(inner.depth)
  const scope = f.scope.inner()
  f.params.forEach((p, i) => scope.cells.set(String(p.id), { v: args[i], t: p.type, held: held[i] ?? NOTHING }))
  let result: Value
  if (Array.isArray(f.body)) {
    const body = f.body as readonly TsirStmt[]
    const done = yield* block(run, body, scope, inner)
    if (done.k === "return") result = done.v
    else if (f.result === undefined || isUnitType(f.result) || isOptionType(f.result)) result = undefined
    else return fail("unsupported", "a function that ends without returning a value")
  } else {
    result = yield* ev(run, f.body as TsirExpr, scope, inner)
  }
  run.bind()
  run.within()
  return result
}

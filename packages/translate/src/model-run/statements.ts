import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import type { Place, TsirExpr, TsirStmt, Walk } from "@ts-lean/tsir"
import { namedType, namesCarrier, tagOfPlace } from "../expr.ts"
import { isOptionType } from "../types.ts"
import { BLOCK_DEPTH, BUILD_DEPTH, NODE_COST } from "./costs.ts"
import { question } from "./questions.ts"
import { ev } from "./evaluation.ts"
import { indexRead } from "./expr/index-read.ts"
import { numberOf } from "./numbers.ts"
import { at } from "./run.ts"
import type { Run } from "./run.ts"
import { Fail, fail, Undecided } from "./stops.ts"
import { isArr, isRec, isSet, NORMAL, NOTHING, strictEquals, Thrown } from "./values.ts"
import type { Cell, Completion, Frame, Held, Scope, Value } from "./values.ts"

/** The statements of a function the run calls. */

/** The type the name of a `let` holds its value at. */
const nameHolds = question((s: Extract<TsirStmt, { readonly k: "let" }>, ctx) => (s.init === null ? s.type : namedType(s.init, s.type, ctx)), (s) => s.type)

/** The tag an assignment to a place gives. */
const tagGiven = question(tagOfPlace, () => undefined)

/** Mirrors `stmt.ts#labelledJumpFromNestedLoop`: a labelled `break`/`continue` naming `label` that sits inside a nested loop
 * of `body` makes the `for…of` a `TsLean.Loop.run`, which Lean does not reduce. */
function labelledJumpFromNestedLoop(body: readonly TsirStmt[], label: string, nested: boolean): boolean {
  return body.some((s) => {
    switch (s.k) {
      case "break":
      case "continue":
        return nested && s.label === label
      case "if":
        return labelledJumpFromNestedLoop(s.then, label, nested) || labelledJumpFromNestedLoop(s.else, label, nested)
      case "switch":
        return s.cases.some((c) => labelledJumpFromNestedLoop(c.body, label, nested)) || (s.default !== null && labelledJumpFromNestedLoop(s.default, label, nested))
      case "try":
        return labelledJumpFromNestedLoop(s.body, label, nested) || (s.handler !== null && labelledJumpFromNestedLoop(s.handler, label, nested)) || (s.finalizer !== null && labelledJumpFromNestedLoop(s.finalizer, label, nested))
      case "forOf":
        return labelledJumpFromNestedLoop(s.body, label, true)
      case "loop":
        return labelledJumpFromNestedLoop([...s.init, ...s.update, ...s.body], label, true)
      case "genBlock":
        return labelledJumpFromNestedLoop(s.body, label, nested)
      default:
        return false
    }
  })
}

export function* block(run: Run, stmts: readonly TsirStmt[], scope: Scope, fr: Frame): Walk<Completion> {
  const inner = scope.inner()
  for (const s of stmts) {
    const done = yield* stmt(run, s, inner, fr)
    if (done.k !== "normal") return done
  }
  return NORMAL
}

/** A nested block (a branch, a loop body). */
function* nested(run: Run, stmts: readonly TsirStmt[], scope: Scope, fr: Frame): Walk<Completion> {
  const inner: Frame = { depth: fr.depth + BLOCK_DEPTH }
  run.note(inner.depth)
  return yield* block(run, stmts, scope, inner)
}

function* stmt(run: Run, s: TsirStmt, scope: Scope, fr: Frame): Walk<Completion> {
  run.spend(NODE_COST)
  run.hold(NOTHING)
  switch (s.k) {
    case "let": {
      // `const x = a[i]` keeps the option the read returns; the uses narrow it. The rule is the emission's own
      // (`declaredIndexKeepsOption`): an element of `unknown` values (T-P6-100) and a member of a tuple (T-P6-111) keep none.
      // Nor at a declared type that is itself an option: the present element converts to it (T-P6-129, `stmt.ts`).
      const keeps = s.init !== null && run.evaluators.declaredIndexKeepsOption(s.init, run.program.facts.types) && !isOptionType(s.type)
      const v = s.init === null ? undefined : keeps ? yield* indexRead(run, s.init as Extract<TsirExpr, { readonly k: "index" }>, scope, fr, false) : yield* ev(run, s.init, scope, fr, { named: true })
      // A name of an `unknown` element a nil test left at `{}` holds the carrier (`expr/fallible.ts#namesCarrier`): a read at a kind is checked.
      // A name of a record a type predicate claims is another holds the record as it is stored (`expr/claims.ts#namedType`).
      const named = nameHolds(run, scope, s)
      scope.cells.set(String(s.id), { v, t: namesCarrier(s, run.program.facts.types) ? UNKNOWN_TYPE : keeps ? { k: "option", some: named, none: "undef" } : named, held: run.held() })
      return NORMAL
    }
    case "assign": {
      const v = yield* ev(run, s.value, scope, fr, s.target.k === "local" ? { local: String(s.target.local) } : {})
      const tag = s.target.k === "field" ? tagGiven(run, scope, s.target) : undefined
      if (tag !== undefined && v !== tag) return fail("unsupported", `the assignment at ${at(s.value)} (a tag that is not the one its type says)`)
      assign(run, s.target, v, scope)
      return NORMAL
    }
    case "expr":
      yield* ev(run, s.expr, scope, fr, { lands: false })
      return NORMAL
    case "if": {
      const test = run.test(yield* ev(run, s.cond, scope, fr, { held: true }))
      const done = yield* nested(run, test ? s.then : s.else, scope, fr)
      run.bind()
      return done
    }
    case "switch": {
      const subject = yield* ev(run, s.scrutinee, scope, fr)
      let chosen: readonly TsirStmt[] | null = null
      for (const c of s.cases) {
        if (c.match.values.some((label) => {
          const value = label === null ? null : typeof label === "number" ? numberOf(label) : label
          run.compares(subject, value)
          return strictEquals(subject, value)
        })) {
          chosen = c.body
          break
        }
      }
      chosen ??= s.default
      let done: Completion = NORMAL
      if (chosen !== null) {
        done = yield* nested(run, chosen, scope, fr)
        // An unlabeled `break` leaves the `switch` (`stripSwitchBreaks`).
        if (done.k === "break" && done.label === null) done = NORMAL
      }
      run.bind()
      return done
    }
    case "forOf": {
      const iterable = yield* ev(run, s.iterable, scope, fr)
      if (typeof iterable === "string") {
        // Counted before its elements are made: it may be too long for that. The units are put into code points from the last to the
        // first (`expr/iteration.ts#codePoints`), each behind those after it.
        run.read(iterable)
        run.walk(iterable.length)
        run.note(fr.depth + Math.max(run.deferred, run.unread) + BUILD_DEPTH * iterable.length)
      }
      const items = isArr(iterable) || isSet(iterable) ? iterable.a : typeof iterable === "string" ? [...iterable] : undefined
      if (isSet(iterable)) run.keyed(iterable)
      if (items === undefined) throw new Undecided("`for…of` over a value that is neither an array, a set nor a text")
      if (s.label !== null && labelledJumpFromNestedLoop(s.body, s.label, false)) {
        throw new Fail("a `for…of` left by a labelled `break`/`continue` of a nested loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
      }
      // The elements of a set (strings, numbers, booleans) and of a text are of one type: nothing narrows them.
      const elem = s.iterable.type.k === "array" ? s.iterable.type.elem : undefined
      // The loop goes through the list, so a constant is evaluated here.
      const held: Held = { deferred: run.deferred, unread: 0 }
      let result: Completion = NORMAL
      for (let i = 0; i < items.length; i++) {
        run.spend(NODE_COST)
        const inner = scope.inner()
        inner.cells.set(String(s.binding), { v: items[i], t: elem, held })
        const done = yield* nested(run, s.body, inner, fr)
        if (done.k === "break") {
          if (done.label === null || done.label === s.label) break
          result = done
          break
        }
        if (done.k === "continue") {
          if (done.label === null || done.label === s.label) continue
          result = done
          break
        }
        if (done.k === "return") {
          result = done
          break
        }
      }
      run.bind()
      return result
    }
    case "loop":
      throw new Fail("a `while`/`for(;;)`/`do…while` loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
    case "break":
      return { k: "break", label: s.label }
    case "continue":
      return { k: "continue", label: s.label }
    case "return":
      return { k: "return", v: s.value === null ? undefined : yield* ev(run, s.value, scope, fr) }
    case "throw":
      throw new Thrown(yield* ev(run, s.value, scope, fr))
    case "try": {
      let done: Completion
      try {
        done = yield* nested(run, s.body, scope, fr)
      } catch (error) {
        // Anything but a throw of the program ends the run where it is: a finalizer that ran after it could throw something else.
        if (!(error instanceof Thrown)) throw error
        if (s.handler === null) {
          if (s.finalizer !== null) yield* nested(run, s.finalizer, scope, fr)
          throw error
        }
        const inner = scope.inner()
        if (s.catchBinding !== null) inner.cells.set(String(s.catchBinding), { v: error.value, t: undefined, held: run.held() })
        done = yield* nested(run, s.handler, inner, fr)
      }
      if (s.finalizer !== null) {
        const fin = yield* nested(run, s.finalizer, scope, fr)
        if (fin.k !== "normal") return fin
      }
      run.bind()
      return done
    }
    case "genBlock":
      throw new Undecided("a generator block")
  }
}

function assign(run: Run, target: Place, v: Value, scope: Scope): void {
  // The flow sites of the declaration, read for the value assigned, hold no assignment to a local it does not declare.
  const cellOf = (id: string): Cell => scope.find(id)!
  if (target.k === "local") {
    const cell = cellOf(String(target.local))
    cell.v = v
    cell.held = run.held()
    return
  }
  if (target.k === "index") throw new Undecided("an assignment to an array element")
  // `a.b.c = v` is the whole-value update of the root local (`place-text.ts#assignPlace`).
  const update = (place: Place, value: Value): void => {
    if (place.k === "local") {
      const cell = cellOf(String(place.local))
      cell.v = value
      // The other fields are the old record's: what is put off on them stays.
      run.deferred = Math.max(run.deferred, cell.held.deferred, cell.held.unread)
      run.defer(1)
      cell.held = run.held()
      return
    }
    if (place.k === "index") throw new Undecided("an assignment through an array element")
    const base = read(place.base)
    if (!isRec(base)) throw new Undecided("a field assignment on a value that is not a record")
    update(place.base, { k: "rec", f: new Map([...base.f, [place.name, value]]) })
  }
  const read = (place: Place): Value => {
    if (place.k === "local") return cellOf(String(place.local)).v
    if (place.k === "index") throw new Undecided("an assignment through an array element")
    const base = read(place.base)
    return isRec(base) ? base.f.get(place.name) : undefined
  }
  update(target, v)
}

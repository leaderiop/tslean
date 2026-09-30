import type { ExprField, LocalId, ObjectSource, Place, TsirExpr, TsirFunction, TsirParam, TsirStmt } from "@ts-lean/tsir"
import { assertNever, refuse } from "./refusal.ts"

/** Lean names of TSIR locals (T-P0-58, EL-COMP-005 §5.1).
 *
 * The front-end gives every binding of a declaration its own `LocalId`
 * (`l:x`, then `l:x#2`, `l:x#3`… for later bindings of `x`), so a TSIR
 * reference names one binding, whatever else of that spelling is in scope. The
 * emitted Lean names are chosen here, before emission, by rewriting the ids of
 * a function (or constant) in one scoped walk that follows the §5.1 scopes,
 * which are the scopes of the emitted `do` blocks and `fun` binders:
 *
 *  - a binding keeps its source name (`l:x`, emitted `x`) when no binding
 *    visible where it is declared has that emitted name — a binding in a
 *    sibling scope keeps the name, so a corpus function that reuses a name in
 *    two branches emits exactly what it emitted before;
 *  - otherwise it keeps its unique id (`l:x#2`, emitted `«x#2»`; `#` is not a
 *    JavaScript identifier character, so no source name spells it, and a
 *    `localName` of it is never another binding's name).
 *
 * So at every point the visible bindings have pairwise distinct Lean names,
 * and a Lean identifier resolves to the binding its TSIR id names. Without
 * this, a shadowing binding reused the outer name: Lean refuses to shadow a
 * `let mut` ("mutable variable cannot be shadowed"), and a bare block, which
 * TSIR splices into its parent list, let the inner `const x` outlive the
 * block (`bareConst(3)` was 6 in Lean, 5 in Node).
 *
 * A binding whose id is ALREADY visible (a second binding of one id: a TSIR
 * produced before ids were per binding, or by a faulty producer) is refused
 * (`TSL-E500`): the document itself may have spliced a block, so no naming
 * can recover the JavaScript scope. */

type Env = ReadonlyMap<string, string>

/** A function whose local ids are its emitted names. */
export function withEmissionNames(fn: TsirFunction): TsirFunction {
  let env: Env = new Map()
  const params: TsirParam[] = []
  for (const p of fn.params) {
    const [next, id] = bind(env, p.id)
    env = next
    params.push({ ...p, id })
  }
  const renamed = (id: LocalId): LocalId => (env.get(id) ?? id) as LocalId
  return {
    ...fn,
    params,
    body: stmts(fn.body, env)[0],
    // The effect summary and the ownership facts name parameters (and, for
    // ownership, top-level locals); a parameter keeps its id (it is bound
    // first), and the other ids are not read by the emission.
    effects: { ...fn.effects, mutatesParams: fn.effects.mutatesParams.map(renamed) },
  }
}

/** A constant initialiser whose lambda parameters are named for emission. */
export function exprWithEmissionNames(e: TsirExpr): TsirExpr {
  return expr(e, new Map())
}

/** The source spelling of an id: `l:x#2` → `x`. */
function sourceName(id: string): string {
  return id.replace(/^l:/, "").replace(/#\d+$/, "")
}

/** Bind `id` in `env`: its emitted id is the source name when that is free
 * among the visible bindings, else the unique id itself. */
function bind(env: Env, id: string): [Env, LocalId] {
  if (env.has(id)) {
    refuse("TSL-E500", `the local \`${sourceName(id)}\` (${id}) is bound again where a binding of the same id is visible: a TSIR local id names one binding (EL-COMP-005 §5.1, T-P0-58), re-extract the program`)
  }
  const taken = new Set(env.values())
  const base = `l:${sourceName(id)}`
  let emitted = !taken.has(base) ? base : id
  // `l:x` itself taken by a binding of another id (`l:x#2`, bound before it in
  // the walk): a spelling the front-end never issues.
  if (taken.has(emitted)) emitted = `${base}#0`
  while (taken.has(emitted)) emitted = `${emitted}0`
  const next = new Map(env)
  next.set(id, emitted)
  return [next, emitted as LocalId]
}

/** A statement list; returns it renamed and the environment after it (only a
 * loop's `init` list hands its bindings on). */
function stmts(list: readonly TsirStmt[], env: Env): [TsirStmt[], Env] {
  const out: TsirStmt[] = []
  let current = env
  for (const s of list) {
    const [renamed, next] = stmt(s, current)
    out.push(renamed)
    current = next
  }
  return [out, current]
}

const block = (list: readonly TsirStmt[], env: Env): TsirStmt[] => stmts(list, env)[0]

function stmt(s: TsirStmt, env: Env): [TsirStmt, Env] {
  switch (s.k) {
    case "let": {
      const init = s.init === null ? null : expr(s.init, env)
      const [next, id] = bind(env, s.id)
      return [{ ...s, id, init }, next]
    }
    case "assign":
      return [{ ...s, target: place(s.target, env), value: expr(s.value, env) }, env]
    case "expr":
      return [{ ...s, expr: expr(s.expr, env) }, env]
    case "if":
      return [{ ...s, cond: expr(s.cond, env), then: block(s.then, env), else: block(s.else, env) }, env]
    case "switch":
      return [
        {
          ...s,
          scrutinee: expr(s.scrutinee, env),
          cases: s.cases.map((c) => ({ ...c, body: block(c.body, env) })),
          default: s.default === null ? null : block(s.default, env),
        },
        env,
      ]
    case "forOf": {
      const iterable = expr(s.iterable, env)
      const [inner, binding] = bind(env, s.binding)
      return [{ ...s, iterable, binding, body: block(s.body, inner) }, env]
    }
    case "loop": {
      const [init, head] = stmts(s.init, env)
      return [{ ...s, init, cond: s.cond === null ? null : expr(s.cond, head), update: block(s.update, head), body: block(s.body, head) }, env]
    }
    case "break":
    case "continue":
      return [s, env]
    case "return":
      return [{ ...s, value: s.value === null ? null : expr(s.value, env) }, env]
    case "throw":
      return [{ ...s, value: expr(s.value, env) }, env]
    case "try": {
      const body = block(s.body, env)
      let catchBinding: LocalId | null = null
      let handlerEnv = env
      if (s.catchBinding !== null) [handlerEnv, catchBinding] = bind(env, s.catchBinding)
      return [
        { ...s, body, catchBinding, handler: s.handler === null ? null : block(s.handler, handlerEnv), finalizer: s.finalizer === null ? null : block(s.finalizer, env) },
        env,
      ]
    }
    case "genBlock":
      return [{ ...s, body: block(s.body, env) }, env]
    default:
      return assertNever(s, "TSIR statement")
  }
}

function place(p: Place, env: Env): Place {
  switch (p.k) {
    case "local":
      return { k: "local", local: (env.get(p.local) ?? p.local) as LocalId }
    case "field":
      return { ...p, base: place(p.base, env) }
    case "index":
      return { ...p, base: place(p.base, env), index: expr(p.index, env) }
    default:
      return assertNever(p, "assignment place")
  }
}

/** An expression: `var`/`call` references renamed, a lambda's parameters
 * bound over its body, every other kind rebuilt over its sub-expressions (a
 * total switch: a new kind is a compile error here until it is renamed). */
function expr(e: TsirExpr, env: Env): TsirExpr {
  const x = (sub: TsirExpr): TsirExpr => expr(sub, env)
  const fields = (list: readonly ExprField[]): ExprField[] => list.map((f) => ({ ...f, value: x(f.value) }))
  switch (e.k) {
    case "lit":
    case "libConst":
      return e
    case "var":
      return { ...e, ref: (env.get(String(e.ref)) ?? e.ref) as typeof e.ref }
    case "call":
      return { ...e, callee: (env.get(String(e.callee)) ?? e.callee) as typeof e.callee, args: e.args.map(x) }
    case "field":
      return { ...e, obj: x(e.obj) }
    case "index":
      return { ...e, arr: x(e.arr), index: x(e.index) }
    case "libCall":
      return { ...e, receiver: e.receiver === null ? null : x(e.receiver), args: e.args.map(x) }
    case "extCall":
      return e.receiver === undefined ? { ...e, args: e.args.map(x) } : { ...e, receiver: x(e.receiver), args: e.args.map(x) }
    case "num":
      return { ...e, args: e.args.map(x) }
    case "strConcat":
      return { ...e, parts: e.parts.map(x) }
    case "eq":
      return { ...e, l: x(e.l), r: x(e.r) }
    case "logic":
      return { ...e, l: x(e.l), r: x(e.r) }
    case "not":
      return { ...e, arg: x(e.arg) }
    case "cond":
      return { ...e, test: x(e.test), then: x(e.then), else: x(e.else) }
    case "object":
      return { ...e, fields: fields(e.fields) }
    case "spreadUpdate":
      return { ...e, base: x(e.base), fields: fields(e.fields) }
    case "spreadMerge": {
      const sources = (list: readonly ObjectSource[]): ObjectSource[] =>
        list.map((source): ObjectSource => {
          switch (source.k) {
            case "props":
              return { ...source, fields: fields(source.fields) }
            case "spread":
              return { ...source, value: x(source.value) }
            case "when":
              return { ...source, test: x(source.test), then: sources(source.then), else: sources(source.else) }
            default:
              return assertNever(source, "object source")
          }
        })
      return { ...e, sources: sources(e.sources) }
    }
    case "array":
      return { ...e, items: e.items.map((item) => ({ ...item, value: x(item.value) })) }
    case "lambda": {
      const captures = e.captures.map((c) => (env.get(c) ?? c) as LocalId)
      let inner = env
      const params: TsirParam[] = []
      for (const p of e.params) {
        const [next, id] = bind(inner, p.id)
        inner = next
        params.push({ ...p, id })
      }
      const body = Array.isArray(e.body) ? block(e.body as readonly TsirStmt[], inner) : expr(e.body as TsirExpr, inner)
      return { ...e, params, captures, body }
    }
    case "typeTest":
      return { ...e, arg: x(e.arg) }
    case "assumeCast":
      return { ...e, arg: x(e.arg) }
    case "yieldStar":
      return { ...e, arg: x(e.arg) }
    default:
      return assertNever(e, "TSIR expression")
  }
}

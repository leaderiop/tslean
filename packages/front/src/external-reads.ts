/** Calls whose result the program does not fix (T-P6-89; EL-COMP-013 §3).
 *
 * An `extCall` is emitted as one `opaque` Lean constant applied to its operands (`packages/translate/src/externals.ts`), so
 * two calls with equal operands are equal by `rfl`: `Math.random() - Math.random() = 0` had a proof, and so had
 * `performance.now() - performance.now() = 0`. That is only true of an external that is a function of its operands. The
 * built-in catalogue says which are (`externalFixity`), and a registry entry can say it of a package function
 * (`LibraryModelEntry.deterministic`; none does today); a declaration that calls any other is refused, wherever the call
 * sits: one call is enough, because two calls of the declaration are then equal too. A clock read has a model and is no
 * external (`clock.ts`); randomness and the rest have none.
 *
 * A function the program is GIVEN is no external (T-P6-91): it is an input of the theorem, a Lean function, so
 * `f() - f()` is 0 or NaN for every `f`, and `viaFn(Math.random)` is not. One call of it is modelled well, so it is not
 * refused: each such call relies on the function answering equal calls equally, a located `external` assumption
 * ({@link functionInputAssumptions}). */
import { idName, pushAll, typeTable, walkExpr, walkStmts, type Assumption, type DeclId, type LibModelId, type SourceSpan, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl, type TsirVisitor } from "@ts-lean/tsir"
import { builtinCallOf, externalFixity } from "@ts-lean/tsir/builtins"
import type { LateRefusal } from "./lower/module.ts"
import type { LibraryRegistry } from "./registry/index.ts"

type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** Why the call has no value in the model, or `null` when its operands fix its result. */
function problem(call: ExternalCall, registry: LibraryRegistry): string | null {
  const fixity = externalFixity(call.ext)
  const name = call.ext.replace(/^x:/, "")
  if (fixity === "fixed" || registry.get(`pkg:${name}` as LibModelId)?.deterministic === true) return null
  const why = fixity === "varies" ? "gives a result its arguments do not determine" : "is an external the model knows nothing about: its result may differ between two calls with the same arguments"
  return `\`${name}\` ${why}, and the model would hold it as one fixed function of them, so two calls would be provably equal (T-P6-89)`
}

/** The declarations that call an external whose result its operands do not fix, each refused `TSL-E214` at its first such call. */
export function externalReadRefusals(program: TsirProgram, registry: LibraryRegistry): readonly LateRefusal[] {
  const out: LateRefusal[] = []
  const judge = (decl: DeclId, walk: (visitor: TsirVisitor) => void): void => {
    let first: { readonly why: string; readonly span: SourceSpan } | undefined
    walk({
      expr: (e) => {
        if (first !== undefined || e.k !== "extCall") return
        const why = problem(e, registry)
        if (why !== null) first = { why, span: e.span }
      },
    })
    if (first !== undefined) out.push({ decl, code: "TSL-E214", message: `line ${first.span.line}: ${first.why}`, span: first.span })
  }
  for (const module of program.modules) {
    for (const constant of module.constants) judge(constant.id, (visitor) => walkExpr(constant.value, visitor))
    for (const fn of module.functions) judge(fn.id, (visitor) => walkStmts(fn.body, visitor))
  }
  return out
}

/** The id prefix of a reliance on a function input (T-P6-91): `a:function-input.<declaration>.<n>`, `n` from 1 in the
 * order of the declaration's body. The id names the declaration, so `ts-lean verify` attributes the entry by it: the
 * instances of one generic share their span. */
export const FUNCTION_INPUT_PREFIX = "a:function-input."

const EFFECT_TYPE = "pkg:effect/Effect#Effect"
const EFFECT_ROW = "pkg:effect/Effect#"
const PORT_OPERATION = "pkg:effect/Context#Service.op"
/** The rows that hold their operand and neither call nor run it. */
const HOLDING_ROWS: ReadonlySet<string> = new Set(["pkg:effect/Effect#succeed", "pkg:effect/Effect#fail"])

/** What the locals of one declaration are bound to: every initialiser and assigned value, `null` for a binding that
 * takes its value from elsewhere (a parameter, a loop or a catch binding). */
interface Scope {
  readonly owner: string
  readonly bindings: ReadonlyMap<string, readonly (TsirExpr | null)[]>
}

function scopeOf(owner: string, params: TsirFunction["params"], walk: (visitor: TsirVisitor) => void): Scope {
  const bindings = new Map<string, (TsirExpr | null)[]>()
  const bind = (id: string, value: TsirExpr | null): void => {
    const values = bindings.get(id)
    if (values === undefined) bindings.set(id, [value])
    else values.push(value)
  }
  for (const param of params) bind(param.id, null)
  walk({
    stmt: (s) => {
      if (s.k === "let" && s.init !== null) bind(s.id, s.init)
      else if (s.k === "assign" && s.target.k === "local") bind(s.target.local, s.value)
      else if (s.k === "forOf") bind(s.binding, null)
      else if (s.k === "try" && s.catchBinding !== null) bind(s.catchBinding, null)
    },
    expr: (e) => {
      if (e.k === "lambda") for (const param of e.params) bind(param.id, null)
    },
  })
  return { owner, bindings }
}

/** The values a function's own `return` statements answer, those of the lambdas in it left out. */
function returnedValues(body: readonly TsirStmt[]): readonly TsirExpr[] {
  const nested = new Set<TsirStmt>()
  const returns: (TsirStmt & { readonly k: "return" })[] = []
  walkStmts(body, {
    stmt: (s) => {
      if (s.k === "return") returns.push(s)
    },
    expr: (e) => {
      if (e.k === "lambda" && Array.isArray(e.body)) walkStmts(e.body as readonly TsirStmt[], { stmt: (s) => void nested.add(s) })
    },
  })
  return returns.flatMap((s) => (s.value === null || nested.has(s) ? [] : [s.value]))
}

/** Every reliance of the program on a function input (T-P6-91; EL-COMP-013 §3), by module path: one located assumption
 * per call of a function value whose body the program does not show, whoever makes the call. The call is
 *
 *  - the program's own (`f()`, `f` a parameter, a field, an element, or the result of a call of one of these);
 *  - a port operation's: the handler is what a Layer binds;
 *  - a library function's, which calls the operand it is handed (`xs.sort(f)`, `Effect.map(e, f)`);
 *  - the run of an Effect value the program does not build (`yield* e`, `Effect.map(e, g)`): the model holds an Effect as a
 *    function of its services, so two runs of one are equal like two calls of a function.
 *
 * A function value is KNOWN, and has no entry, when every value it can be is a lambda or a function of the program: the
 * calls in that body are judged where they are, and a theorem about a caller lists them (`deps`). */
export function functionInputAssumptions(program: TsirProgram): ReadonlyMap<string, readonly Assumption[]> {
  const functions = new Map<string, TsirFunction>()
  const constants = new Map<string, TsirExpr>()
  const decls: TsirTypeDecl[] = []
  for (const module of program.modules) {
    pushAll(decls, module.types)
    for (const fn of module.functions) functions.set(fn.id, fn)
    for (const constant of module.constants) constants.set(constant.id, constant.value)
  }
  const types = typeTable(decls)
  /** What a value of this type is applied as: a function, an Effect, or neither. A type the table cannot resolve is taken
   * for a function: unknown is never read as nothing to assume. */
  const appliedAs = (type: TsirType): "function" | "effect" | null => {
    if (type.k === "fn") return "function"
    if (type.k === "option") return appliedAs(type.some)
    if (type.k === "lib") return type.model === EFFECT_TYPE ? "effect" : null
    if (type.k !== "ref") return null
    const resolved = types.resolve(type)
    return resolved.k === "type" ? appliedAs(resolved.ty) : resolved.k === "decl" ? null : "function"
  }

  const scopes = new Map<string, Scope>()
  const scopeOfFunction = (fn: TsirFunction): Scope => {
    const known = scopes.get(fn.id)
    if (known !== undefined) return known
    const scope = scopeOf(fn.id, fn.params, (visitor) => walkStmts(fn.body, visitor))
    scopes.set(fn.id, scope)
    return scope
  }
  /** Whether every value `e` can be has its body in the program. `seen` holds the names being resolved: a name met again
   * adds no value of its own. */
  const known = (e: TsirExpr, scope: Scope, seen: Set<string>): boolean => {
    switch (e.k) {
      case "lambda":
      case "lit":
        return true
      case "assumeCast":
        return known(e.arg, scope, seen)
      case "cond":
        return known(e.then, scope, seen) && known(e.else, scope, seen)
      case "logic":
        return known(e.l, scope, seen) && known(e.r, scope, seen)
      case "var":
        return knownName(e.ref, scope, seen)
      case "libCall":
        // An Effect a row builds, or a port operation answers, is judged at that call.
        return e.model.startsWith("pkg:effect/")
      case "call": {
        const fn = functions.get(e.callee)
        // The Effect an unknown function answers is part of what is assumed of it at that call; a function it answers is not.
        if (fn === undefined) return appliedAs(e.type) === "effect"
        const key = `${e.callee}()`
        if (seen.has(key)) return true
        seen.add(key)
        const inner = scopeOfFunction(fn)
        return returnedValues(fn.body).every((value) => known(value, inner, seen))
      }
      default:
        return false
    }
  }
  const knownName = (ref: string, scope: Scope, seen: Set<string>): boolean => {
    if (functions.has(ref)) return true
    const constant = constants.get(ref)
    // Two functions may call a local by one id.
    const key = constant !== undefined ? ref : `${scope.owner} ${ref}`
    if (seen.has(key)) return true
    seen.add(key)
    if (constant !== undefined) return known(constant, scopeOf(ref, [], (visitor) => walkExpr(constant, visitor)), seen)
    const values = scope.bindings.get(ref)
    return values !== undefined && values.every((value) => value !== null && known(value, scope, seen))
  }

  const out = new Map<string, readonly Assumption[]>()
  for (const module of program.modules) {
    const found: Assumption[] = []
    const judge = (name: string, scope: Scope, walk: (visitor: TsirVisitor) => void): void => {
      let n = 0
      const assume = (span: SourceSpan, what: string): void => {
        n += 1
        found.push({ id: `${FUNCTION_INPUT_PREFIX}${name}.${n}`, k: "external", span, note: `function input (EL-COMP-013 §3, ASSUMED): ${what}, as the Lean function the model applies does; one that reads a clock, randomness or state it keeps breaks every claim about this call` })
      }
      const label = (e: TsirExpr): string => (e.k === "var" ? ` \`${idName(e.ref)}\`` : e.k === "field" ? ` \`${e.name}\`` : "")
      /** The operands `by` calls or runs, judged one by one. */
      const applied = (operands: readonly TsirExpr[], by: string, span: SourceSpan): void => {
        for (const operand of operands) {
          const as = appliedAs(operand.type)
          if (as === null || known(operand, scope, new Set())) continue
          assume(span, as === "function" ? `the function value${label(operand)}, which ${by} calls and whose body the program does not show, answers equal calls equally` : `the Effect value${label(operand)}, which ${by} runs and the program does not build, has the same outcome on each run with the same services`)
        }
      }
      walk({
        expr: (e) => {
          if (e.k === "call") {
            if (knownName(e.callee, scope, new Set())) return
            assume(e.span, `the function value \`${idName(e.callee)}\`, whose body the program does not show, answers equal calls equally (an Effect it returns has the same outcome on each run)`)
          } else if (e.k === "yieldStar") {
            applied([e.arg], "this `yield*`", e.span)
          } else if (e.k === "libCall" && e.model === PORT_OPERATION) {
            assume(e.span, `the handler a Layer binds to the port operation${e.receiver === null ? "" : label(e.receiver)} answers equal calls equally (an Effect it returns has the same outcome on each run)`)
          } else if (e.k === "libCall" && e.model.startsWith(EFFECT_ROW)) {
            if (HOLDING_ROWS.has(e.model)) return
            applied(e.args.flatMap((arg) => (arg.k === "array" ? arg.items.map((item) => item.value) : [arg])), `\`Effect.${e.model.slice(EFFECT_ROW.length)}\``, e.span)
          } else if (e.k === "libCall" || e.k === "extCall") {
            // The catalogue names the operands a member stores (`xs.push(f)`); any other function operand is taken for one it
            // calls, a member whose callbacks it does not list included (`s.replace("a", f)`).
            const builtin = builtinCallOf(e)
            const stored = (i: number): boolean => builtin?.row.facts.valueArgs.some((flow) => (flow.rest ? i >= flow.arg : i === flow.arg)) === true
            const by = builtin === undefined ? "the library function" : `\`${builtin.ref.spelledOwner}${builtin.ref.placement === "instance" ? "#" : "."}${builtin.ref.member}\``
            applied(e.args.filter((arg, i) => !stored(i) && appliedAs(arg.type) === "function"), by, e.span)
          }
        },
      })
    }
    for (const fn of module.functions) judge(fn.name, scopeOfFunction(fn), (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) {
      const walk = (visitor: TsirVisitor): void => walkExpr(constant.value, visitor)
      judge(constant.name, scopeOf(constant.id, [], walk), walk)
    }
    if (found.length > 0) out.set(module.path, found)
  }
  return out
}

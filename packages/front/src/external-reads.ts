/** Calls whose result the program does not fix (T-P6-89, T-P6-293; EL-COMP-013 §3).
 *
 * An `extCall` is emitted as one `opaque` Lean constant applied to its operands (`packages/translate/src/externals.ts`), so
 * two calls with equal operands are equal by `rfl`: `Math.random() - Math.random() = 0` had a proof, and so had
 * `performance.now() - performance.now() = 0`. That is only true of an external that is a function of its operands. The
 * built-in catalogue says which are (`externalFixity`), and a registry entry can say it of a package function
 * (`LibraryModelEntry.deterministic`; none does today); a declaration that calls any other is refused, wherever the call
 * sits: one call is enough, because two calls of the declaration are then equal too. A clock read has a model and is no
 * external (`clock.ts`); randomness and the rest have none.
 *
 * It must be a function of its ENCODED operands too (T-P6-293): `JSON.stringify(p) === JSON.stringify(q)` had a proof for two
 * records that differ in the order of their keys, which no Lean record has. `externalOperands` (the built-in catalogue) judges
 * each operand; one that lost a detail the member reads, which the program does not fix and a run does not see, is refused
 * here. A fraction, or a zero whose sign counts, stops the run instead: the translator emits that check.
 *
 * A function the program is GIVEN is no external (T-P6-91): it is an input of the theorem, a Lean function, so
 * `f() - f()` is 0 or NaN for every `f`, and `viaFn(Math.random)` is not. One call of it is modelled well, so it is not
 * refused: each such call relies on the function answering equal calls equally, a located `external` assumption
 * ({@link functionInputAssumptions}). Equal is equal in the model there too, so the assumption also says that the function
 * tells apart no two values the model holds as one (T-P6-293): `f(0.25) - f(0.75)` is 0 for every Lean `f`. */
import { deeper, idName, initialisersIn, programTypeTable, pushAll, typeTable, walked, walkExpr, walkStmts, type Assumption, type DeclId, type Initialiser, type LibModelId, type SourceSpan, type TsirConst, type TsirExpr, type TsirFunction, type TsirParam, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl, type TsirVisitor, type TypeTable, type Walk } from "@ts-lean/tsir"
import { builtinCallOf, externalFixity, externalOperands, type OperandLoss } from "@ts-lean/tsir/builtins"
import { callbackArguments, declsOf, furtherByLibrary } from "./callback-arguments.ts"
import type { LateRefusal } from "./lower/module.ts"
import { listExactConstantReflection } from "./ownership/exact.ts"
import { spanKey, type HandOffReliance } from "./ownership/external.ts"
import type { LibraryRegistry } from "./registry/index.ts"

type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** What each loss is, in a message. */
const LOSSES: Readonly<Record<OperandLoss, string>> = {
  keys: "holds an object with declared keys, and the model does not know which keys it has at run time nor their order",
  object: "holds an object whose identity or state (frozen, sealed) the model does not have",
  code: "holds a function, and the model does not have its text nor tell apart two functions it cannot run",
  uninterpreted: "holds a value the model does not look into",
  void: "holds a value of type `void`, which may be any value",
}

/** Why the call has no value in the model, or `null` when its operands, as the model holds them, fix its result. */
function problem(call: ExternalCall, registry: LibraryRegistry, types: TypeTable, initialiser: Initialiser): string | null {
  const fixity = externalFixity(call.ext)
  const name = call.ext.replace(/^x:/, "")
  if (fixity !== "fixed" && registry.get(`pkg:${name}` as LibModelId)?.deterministic !== true) {
    const why = fixity === "varies" ? "gives a result its arguments do not determine" : "is an external the model knows nothing about: its result may differ between two calls with the same arguments"
    return `\`${name}\` ${why}, and the model would hold it as one fixed function of them, so two calls would be provably equal (T-P6-89)`
  }
  const operands = externalOperands(call, types, initialiser)
  const judged = [...(operands.receiver === undefined ? [] : [{ what: "its receiver", operand: operands.receiver }]), ...operands.args.map((operand, i) => ({ what: `argument ${i + 1}`, operand })), ...(operands.result === undefined ? [] : [{ what: "its result", operand: operands.result }])]
  for (const { what, operand } of judged) {
    // Which `void` is known to be `undefined` is seen by the translator, which refuses the read of any other (`void-values.ts`).
    if ("lost" in operand && operand.lost !== "void") return `\`${name}\` may read what the model drops from its operands: ${what} ${LOSSES[operand.lost]}, so two calls with different results would be provably equal (T-P6-293)`
  }
  return null
}

/** The declarations that call an external whose result its operands, as the model holds them, do not fix, each refused
 * `TSL-E214` at its first such call. */
export function externalReadRefusals(program: TsirProgram, registry: LibraryRegistry): readonly LateRefusal[] {
  // `Object.keys` and the like of an exact module constant become the list they return at the end of the extraction
  // (T-P6-24), so they are judged as that list. The rewrite replaces the modules of the program it is given: a copy here.
  const listed: TsirProgram = { ...program }
  listExactConstantReflection(listed)
  const types = programTypeTable(listed.modules)
  const out: LateRefusal[] = []
  const constants = new Map(listed.modules.flatMap((module) => module.constants).map((constant) => [String(constant.id), constant.value]))
  const judge = (decl: TsirFunction | TsirConst, walk: (visitor: TsirVisitor) => void): void => {
    const initialiser = initialisersIn(decl, (id) => constants.get(id))
    let first: { readonly why: string; readonly span: SourceSpan } | undefined
    walk({
      expr: (e) => {
        if (first !== undefined || e.k !== "extCall") return
        const why = problem(e, registry, types, initialiser)
        if (why !== null) first = { why, span: e.span }
      },
    })
    if (first !== undefined) out.push({ decl: decl.id, code: "TSL-E214", message: `line ${first.span.line}: ${first.why}`, span: first.span })
  }
  for (const module of listed.modules) {
    for (const constant of module.constants) judge(constant, (visitor) => walkExpr(constant.value, visitor))
    for (const fn of module.functions) judge(fn, (visitor) => walkStmts(fn.body, visitor))
  }
  return out
}

/** The id prefix of a reliance on a function input (T-P6-91): `a:function-input.<declaration>.<n>`, `n` from 1 in the
 * order of the declaration's body. The id names the declaration, so `ts-lean verify` attributes the entry by it: the
 * instances of one generic share their span. */
export const FUNCTION_INPUT_PREFIX = "a:function-input."

/** What the entry of a call adds when the call hands the function a value it could write (D-30). */
const HAND_OFF_CLAUSE = "; it is also assumed to write nothing it is handed here and to keep none of it (EL-COMP-007 §9 R-External, ASSUMED): one that writes it, during the call or later, breaks every claim about this declaration"

type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" }>

/** What a library contributes to {@link functionInputAssumptions}: the values it applies that are no function of the
 * program's own calls. The library's adapter states it (`EFFECT_APPLICATIONS`, `adapters/effect.ts`). */
export interface LibraryApplications {
  /** How a computation of the library is named in a note. */
  readonly noun: string
  /** Whether a value of this library type is a computation the model holds as a function, so that two runs of it are equal. */
  readonly computation: (model: LibModelId) => boolean
  /** What a call of the library applies: its `handler`, code bound outside the program and named `operation`, or the
   * `operands` it calls or runs. `undefined`: no call of this library. */
  readonly applied: (call: LibraryCall) => { readonly handler: string } | { readonly operands: readonly TsirExpr[]; readonly by: string } | undefined
}

const takesRest = (params: readonly TsirParam[]): boolean => params.some((param) => param.rest === true)

/** What the locals of one declaration are bound to: every initialiser and assigned value (`bindings`). They are all a name can
 * be only when a `let` of the declaration declares it (`lets`). Any other name (a parameter, a loop or a catch binding) is also
 * given a value from elsewhere, whatever the body assigns to it. The lowering gives each local of a declaration its own id. */
export interface Scope {
  readonly owner: string
  readonly lets: ReadonlySet<string>
  readonly bindings: ReadonlyMap<string, readonly TsirExpr[]>
}

function scopeOf(owner: string, walk: (visitor: TsirVisitor) => void): Scope {
  const lets = new Set<string>()
  const bindings = new Map<string, TsirExpr[]>()
  const bind = (id: string, value: TsirExpr): void => {
    const values = bindings.get(id)
    if (values === undefined) bindings.set(id, [value])
    else values.push(value)
  }
  walk({
    stmt: (s) => {
      if (s.k === "let") {
        lets.add(s.id)
        if (s.init !== null) bind(s.id, s.init)
      } else if (s.k === "assign" && s.target.k === "local") bind(s.target.local, s.value)
    },
  })
  return { owner, lets, bindings }
}

export type Body = readonly TsirStmt[] | TsirExpr

/** The values a function answers: its body's own value, or its own `return` statements', those of the lambdas in it left out. */
export function answersOf(body: Body): readonly TsirExpr[] {
  if (!Array.isArray(body)) return [body as TsirExpr]
  const nested = new Set<TsirStmt>()
  const returns: (TsirStmt & { readonly k: "return" })[] = []
  walkStmts(body as readonly TsirStmt[], {
    stmt: (s) => {
      if (s.k === "return") returns.push(s)
    },
    expr: (e) => {
      if (e.k === "lambda" && Array.isArray(e.body)) walkStmts(e.body as readonly TsirStmt[], { stmt: (s) => void nested.add(s) })
    },
  })
  return returns.flatMap((s) => (s.value === null || nested.has(s) ? [] : [s.value]))
}

/** Where a function or a computation can come from: a function of the program, by its body, or code the program does not
 * show; `rest`: it takes a rest list. A computation a judged call answers has no source: what is assumed of it is assumed at that call. */
export type Source = "unknown" | {
  readonly body: Body
  readonly scope: Scope
  readonly rest: boolean
  /** It is a function literal. It reads the parameters its declaration has in the call that made it: `"here"`, the one that asks where the
   * value comes from, or `"elsewhere"`, any other call. */
  readonly literal?: "here" | "elsewhere"
}
const madeElsewhere = (sources: readonly Source[]): readonly Source[] =>
  sources.map((source) => (source === "unknown" || source.literal !== "here" ? source : { ...source, literal: "elsewhere" }))

/** The sources of all `lists`, each once, in their order. */
function eachOnce(lists: readonly (readonly Source[])[]): readonly Source[] {
  if (lists.length === 1) return lists[0]!
  const kinds = new Map<Body | "unknown", Set<unknown>>()
  return lists.flatMap((list) => list.filter((source) => {
    const [of, kind] = source === "unknown" ? ["unknown" as const, undefined] : [source.body, source.literal]
    const known = kinds.get(of)
    if (known?.has(kind) === true) return false
    if (known === undefined) kinds.set(of, new Set([kind]))
    else known.add(kind)
    return true
  }))
}

/** Where the function values and the computations of a program come from. */
export interface FunctionSources {
  /** What a value of this type is applied as: a function, a computation, or neither. */
  readonly appliedAs: (type: TsirType) => "function" | "computation" | null
  /** The scope of a function or a module constant of the program. */
  readonly scopeOf: (decl: TsirFunction | TsirConst) => Scope
  /** Where the values `e` can be come from. */
  readonly of: (e: TsirExpr, scope: Scope) => readonly Source[]
  /** Where the values the name can be come from. */
  readonly ofName: (ref: string, scope: Scope) => readonly Source[]
}

/** {@link FunctionSources} of `program`. */
export function functionSources(program: TsirProgram, library: LibraryApplications): FunctionSources {
  const functions = new Map<string, TsirFunction>()
  const constants = new Map<string, TsirExpr>()
  const decls: TsirTypeDecl[] = []
  for (const module of program.modules) {
    pushAll(decls, module.types)
    for (const fn of module.functions) functions.set(fn.id, fn)
    for (const constant of module.constants) constants.set(constant.id, constant.value)
  }
  const types = typeTable(decls)
  /** What a value of this type is applied as: a function, a computation, or neither. A type the table cannot resolve is taken
   * for a function: unknown is never read as nothing to assume. */
  const appliedAs = (type: TsirType): "function" | "computation" | null => {
    if (type.k === "fn") return "function"
    if (type.k === "option") return appliedAs(type.some)
    if (type.k === "lib") return library.computation(type.model) ? "computation" : null
    if (type.k !== "ref") return null
    const resolved = types.resolve(type)
    return resolved.k === "type" ? appliedAs(resolved.ty) : resolved.k === "decl" ? null : "function"
  }

  const scopes = new Map<string, Scope>()
  const scopeOfFunction = (fn: TsirFunction): Scope => {
    const known = scopes.get(fn.id)
    if (known !== undefined) return known
    const scope = scopeOf(fn.id, (visitor) => walkStmts(fn.body, visitor))
    scopes.set(fn.id, scope)
    return scope
  }
  const scopeOfConstantValue = (id: string, value: TsirExpr): Scope => {
    const known = scopes.get(id)
    if (known !== undefined) return known
    const scope = scopeOf(id, (visitor) => walkExpr(value, visitor))
    scopes.set(id, scope)
    return scope
  }
  /** Where what a name is bound to, and what a body answers, comes from, by the name or the body: found once, whoever asks. */
  const complete = new Map<unknown, readonly Source[]>()
  /** One question. `open`: the names and the bodies on the way to where the walk is, by their place on it. One met again adds no source of
   * its own, and what is found below it lacks what it has yet to find: that is `partial`, and forgotten when a name or a body is complete.
   * `lowest`: the lowest place met again since the walk came to the innermost of `open`; what reads a `partial` one may lack anything. */
  interface Asked {
    readonly open: Map<unknown, number>
    readonly partial: Map<unknown, readonly Source[]>
    lowest: number
  }
  /** What `find` finds for `key`, found once. In a circle of names a call is judged by what is found of its callee so far, and an unknown one is
   * no plain part of a union: this is exact only because no accepted type lets the answer of a call flow back into the name that is called. It
   * would be a function type that contains itself (`type R = () => R`, `TSL-E118`), or a name with functions of two levels (`TSL-E101`,
   * `TSL-E103`, `TSL-E213`, `TSL-E230`). Whoever accepts one has to settle such a circle as a whole here. */
  function* once(key: unknown, asked: Asked, find: () => Walk<readonly Source[]>): Walk<readonly Source[]> {
    const known = complete.get(key)
    if (known !== undefined) return known
    const above = asked.open.get(key)
    const part = asked.partial.get(key)
    if (above !== undefined || part !== undefined) {
      asked.lowest = Math.min(asked.lowest, above ?? 0)
      return part ?? []
    }
    const place = asked.open.size
    const outer = asked.lowest
    asked.lowest = Infinity
    asked.open.set(key, place)
    const found = yield* deeper(find())
    asked.open.delete(key)
    if (asked.lowest < place) {
      asked.partial.set(key, found)
      asked.lowest = Math.min(outer, asked.lowest)
    } else {
      complete.set(key, found)
      asked.partial.clear()
      asked.lowest = outer
    }
    return found
  }
  /** Where the values `e` can be come from. */
  function* sourcesOf(e: TsirExpr, scope: Scope, asked: Asked): Walk<readonly Source[]> {
    switch (e.k) {
      case "lambda":
        return [{ body: e.body, scope, rest: takesRest(e.params), literal: "here" }]
      case "lit":
      case "libConst":
        // `null` and `undefined`; no constant of either kind is a function.
        return []
      case "assumeCast":
        return yield* deeper(sourcesOf(e.arg, scope, asked))
      case "cond":
        return yield* sourcesOfAll([e.then, e.else], scope, asked)
      case "logic":
        return yield* sourcesOfAll([e.l, e.r], scope, asked)
      case "var":
        return yield* sourcesOfName(e.ref, scope, asked)
      case "libCall":
        // A computation an adapter's call builds or answers is judged at that call; a function it answers is not.
        return library.applied(e) !== undefined && appliedAs(e.type) === "computation" ? [] : ["unknown"]
      case "call": {
        const callee = yield* sourcesOfName(e.callee, scope, asked)
        // What an unknown function answers: a computation is part of what is assumed of it at that call, a function is not.
        if (callee.includes("unknown")) return appliedAs(e.type) === "computation" ? [] : ["unknown"]
        const answers: (readonly Source[])[] = []
        for (const source of callee) answers.push(yield* answered(source, asked))
        return eachOnce(answers)
      }
      default:
        return ["unknown"]
    }
  }
  function* sourcesOfAll(values: readonly TsirExpr[], scope: Scope, asked: Asked): Walk<readonly Source[]> {
    const all: (readonly Source[])[] = []
    for (const value of values) all.push(yield* deeper(sourcesOf(value, scope, asked)))
    return eachOnce(all)
  }
  /** Where what a function answers comes from. */
  function* answered(source: Source, asked: Asked): Walk<readonly Source[]> {
    if (source === "unknown") return ["unknown"]
    const answers = yield* once(source.body, asked, () => sourcesOfAll(answersOf(source.body), source.scope, asked))
    return source.literal === "here" ? answers : madeElsewhere(answers)
  }
  function* sourcesOfName(ref: string, scope: Scope, asked: Asked): Walk<readonly Source[]> {
    const fn = functions.get(ref)
    if (fn !== undefined) return [{ body: fn.body, scope: scopeOfFunction(fn), rest: takesRest(fn.params) }]
    const constant = constants.get(ref)
    if (constant !== undefined) return yield* once(ref, asked, () => sourcesOf(constant, scopeOfConstantValue(ref, constant), asked))
    if (!scope.lets.has(ref)) return ["unknown"]
    // Two functions may call a local by one id.
    return yield* once(`${scope.owner} ${ref}`, asked, () => sourcesOfAll(scope.bindings.get(ref) ?? [], scope, asked))
  }
  const answer = (walk: (asked: Asked) => Walk<readonly Source[]>): readonly Source[] => walked(walk({ open: new Map(), partial: new Map(), lowest: Infinity }))
  return {
    appliedAs,
    scopeOf: (decl) => ("body" in decl ? scopeOfFunction(decl) : scopeOfConstantValue(decl.id, decl.value)),
    of: (e, scope) => answer((asked) => sourcesOf(e, scope, asked)),
    ofName: (ref, scope) => answer((asked) => sourcesOfName(ref, scope, asked)),
  }
}

/** The function operands a library call calls, and what calls them. The catalogue names the operands a member stores
 * (`xs.push(f)`); any other is taken for one it calls, a member whose callbacks it does not list included (`s.replace("a", f)`). */
export function calledOperands(e: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>, origins: FunctionSources): { readonly by: string; readonly operands: readonly TsirExpr[] } {
  const builtin = builtinCallOf(e)
  const stored = (i: number): boolean => builtin?.row.facts.valueArgs.some((flow) => (flow.rest ? i >= flow.arg : i === flow.arg)) === true
  return {
    by: builtin === undefined ? "the library function" : `\`${builtin.ref.spelledOwner}${builtin.ref.placement === "instance" ? "#" : "."}${builtin.ref.member}\``,
    operands: e.args.filter((arg, i) => !stored(i) && origins.appliedAs(arg.type) === "function"),
  }
}

/** Every reliance of the program on a function input (T-P6-91; EL-COMP-013 §3), by module path: one located assumption
 * per call of a function value whose body the program does not show, whoever makes the call. The call is
 *
 *  - the program's own (`f()`, `f` a parameter, a field, an element, or the result of a call of one of these);
 *  - a library function's, which calls the operand it is handed (`xs.sort(f)`);
 *  - an adapter's (`library`): a port operation, whose handler is bound outside the program, an operand a row calls, or the
 *    run of a computation the program does not build (`yield* e`): the model holds one as a function of its services, so
 *    two runs of it are equal like two calls of a function.
 *
 * A function value is KNOWN, and has no entry, when every value it can be is a lambda or a function of the program: the
 * calls in that body are judged where they are, and a theorem about a caller lists them (`deps`).
 *
 * `handOffs`: the calls R-External admits because the function comes from the caller of an export (D-30, EL-COMP-007 §9).
 * The entry of such a call also states that the function neither writes nor keeps what it is handed. */
export function functionInputAssumptions(program: TsirProgram, library: LibraryApplications, handOffs: readonly HandOffReliance[] = []): ReadonlyMap<string, readonly Assumption[]> {
  const origins = functionSources(program, library)
  const { stated: further } = callbackArguments(program, origins)
  const decls = declsOf(program)

  const ANSWERS = `answers equal calls equally (any ${library.noun} it returns has the same outcome on each run)`
  const RUNS = "has the same outcome on each run with the same services"
  /** Whether a function of `sources` answers a computation the program does not build. */
  const answersUnbuilt = (sources: readonly Source[]): boolean =>
    sources.some((source) => source !== "unknown" && answersOf(source.body).some((value) => origins.appliedAs(value.type) === "computation" && origins.of(value, source.scope).includes("unknown")))
  const callKey = (decl: string, span: SourceSpan): string => `${decl} ${spanKey(span)}`
  const relied = new Set(handOffs.map(({ decl, span }) => callKey(decl, span)))
  const stated = new Set<string>()
  const out = new Map<string, readonly Assumption[]>()
  for (const module of program.modules) {
    const found: Assumption[] = []
    const judge = (name: string, scope: Scope, walk: (visitor: TsirVisitor) => void): void => {
      let n = 0
      const assume = (span: SourceSpan, what: string, more = ""): void => {
        n += 1
        const key = callKey(scope.owner, span)
        stated.add(key)
        found.push({ id: `${FUNCTION_INPUT_PREFIX}${name}.${n}`, k: "external", span, note: `function input (EL-COMP-013 §3, ASSUMED): ${what}, as the Lean function the model applies does; one that reads a clock, randomness or state it keeps, or that tells apart values the model holds as one (two fractions, 0 and -0, the key order, the identity or the frozen state of an object, the text of a function), breaks every claim about this call${more}${relied.has(key) ? HAND_OFF_CLAUSE : ""}` })
      }
      const label = (e: TsirExpr): string => (e.k === "var" ? ` \`${idName(e.ref)}\`` : e.k === "field" ? ` \`${e.name}\`` : "")
      /** The operands `by` calls or runs, judged one by one; with `runs`, `by` also runs the computation a function operand
       * answers (`Effect.flatMap(a, () => e)`). */
      const applied = (operands: readonly TsirExpr[], by: string, span: SourceSpan, runs: boolean, call?: ExternalCall | Extract<TsirExpr, { readonly k: "libCall" }>): void => {
        for (const operand of operands) {
          const as = origins.appliedAs(operand.type)
          if (as === null) continue
          const sources = origins.of(operand, scope)
          const unknown = sources.includes("unknown")
          if (as === "function" && unknown) assume(span, `the function value${label(operand)}, which ${by} calls and whose body the program does not show, ${ANSWERS}`, call === undefined ? "" : furtherByLibrary(call, operand, decls, (part) => origins.of(part, scope).includes("unknown")))
          else if (unknown) assume(span, `the ${library.noun} value${label(operand)}, which ${by} runs and the program does not build, ${RUNS}`)
          else if (runs && as === "function" && answersUnbuilt(sources)) assume(span, `an ${library.noun} value the program does not build, answered by the function ${by} calls and run by it, ${RUNS}`)
        }
      }
      walk({
        expr: (e) => {
          if (e.k === "call") {
            if (!origins.ofName(e.callee, scope).includes("unknown")) return
            assume(e.span, `the function value \`${idName(e.callee)}\`, whose body the program does not show, ${ANSWERS}`)
          } else if (e.k === "yieldStar") {
            applied([e.arg], "this `yield*`", e.span, false)
          } else if (e.k === "libCall" || e.k === "extCall") {
            const adapted = e.k === "libCall" ? library.applied(e) : undefined
            if (adapted !== undefined) {
              if ("handler" in adapted) assume(e.span, `the handler bound to the port operation \`${adapted.handler}\` ${ANSWERS}`)
              else applied(adapted.operands, adapted.by, e.span, true)
              return
            }
            const { by, operands } = calledOperands(e, origins)
            applied(operands, by, e.span, false, e)
          }
        },
      })
      for (const { span, note } of further.get(scope.owner) ?? []) {
        n += 1
        found.push({ id: `${FUNCTION_INPUT_PREFIX}${name}.${n}`, k: "external", span, note: `function input (EL-COMP-013 §3, ASSUMED): ${note}; one that reads one of them breaks every claim about this declaration` })
      }
    }
    for (const fn of module.functions) judge(fn.name, origins.scopeOf(fn), (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) {
      const walk = (visitor: TsirVisitor): void => walkExpr(constant.value, visitor)
      judge(constant.name, origins.scopeOf(constant), walk)
    }
    if (found.length > 0) out.set(module.path, found)
  }
  // A reliance that reached no entry would be trust the report does not show.
  const silent = [...relied].find((key) => !stated.has(key))
  if (silent !== undefined) throw new Error(`ts-lean/front: internal error: the hand-off reliance at ${silent} has no function-input entry (D-30)`)
  return out
}

import type { LibModelId, TsirConst, TsirExpr, TsirFunction, TsirParam, TsirProgram, TsirStmt, TsirType, TsirTypeDecl, TsirVisitor, Walk } from "@ts-lean/tsir"
import { deeper, pushAll, typeTable, walked, walkExpr, walkStmts } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"

/* Where the function values of a program come from, and what calls them. The assumptions on a function input (`external-reads.ts`) and the arguments
 * of a callback (`callback-arguments.ts`) both read it. */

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

/** Where the function values and the computations of a program come from. */
export interface FunctionSources {
  /** What a value of this type is applied as: a function, a computation, or neither. */
  readonly appliedAs: (type: TsirType) => "function" | "computation" | null
  /** Whether a value of this type is a function that answers a computation. */
  readonly answersComputation: (type: TsirType) => boolean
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
  const answersComputation = (type: TsirType): boolean => {
    if (type.k === "fn") return appliedAs(type.result) === "computation"
    if (type.k === "option") return answersComputation(type.some)
    if (type.k !== "ref") return false
    const resolved = types.resolve(type)
    return resolved.k === "type" && answersComputation(resolved.ty)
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
    appliedAs, answersComputation,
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

export type FunctionType = Extract<TsirType, { readonly k: "fn" }>

/** How many arguments a function of this type shows that it takes. */
export const taken = (type: FunctionType): number => (type.rest === true ? Infinity : type.params.length)

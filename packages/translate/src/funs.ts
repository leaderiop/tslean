import type { SourceOperation } from "./operations.ts"
import { clockConstantProblem, clockUseProblem, clockUses, exprParts, idName, joinedOver, stmtParts, walkExpr, walkStmts } from "@ts-lean/tsir"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { ProgramFlowContext, TsirConst, TsirExpr, TsirFunction, TsirModule, TsirPart, TsirStmt, TsirType } from "@ts-lean/tsir"
import { emitStmts } from "./stmt.ts"
import { emitExpr } from "./expr.ts"
import { paren } from "./leandoc.ts"
import { print } from "./print.ts"
import { largeTypeIn } from "./large-types.ts"
import { lostNil } from "./instance-nils.ts"
import { mangleIdent } from "./names.ts"
import type { DeclRefusal, ProgramIndex } from "./program.ts"
import { assignedOuterLocals } from "./loops.ts"
import { asksHolder, withoutDeadFunctions } from "./dead-functions.ts"
import type { DeclarationNames, LeanNames } from "./lean-names.ts"
import { declarationScope, errorTypeOf, errorTypeText, mixedErrorTypes, writtenBackOf } from "./scope.ts"
import type { ErrorType } from "./scope.ts"
import { TranslatorRefusal, refuse } from "./refusal.ts"
import { backwardModeOf, postTerm, refuseLateWriteLambdas, writeBacksOf } from "./backward-mode.ts"
import { checkConstant } from "./model-run.ts"
import { rebindStatements } from "./builders.ts"
import { elaboration, elaborationDepth } from "./elaboration.ts"
import { COMPUTED_WEIGHT, LITERAL_WEIGHT, computedWeight, listsWeight, overweight } from "./literal-size.ts"
import { EMITTERS } from "./emitters.ts"
import { tyOf } from "./emission.ts"
import { completesNormally, unreachableEnd } from "./block-end.ts"
import { refuseVoidReads } from "./void-values.ts"
import { undefinedAt } from "./types.ts"

export { ELABORATION_BUDGET, LADDER_COMPILE_BUDGET, elaboration, elaborationDepth, flatLadderCost, flatLadderFits } from "./elaboration.ts"

/** Declaration emission (T-P2-06, ADR-EL-007/010): ONE function or module constant at a time.
 *
 * Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the
 * thrown type (`TsLean.TslValue` for an opaque thrown value, the record for a
 * declared one) and a generic `{ε : Type}` when the function never throws.
 * Self- and mutual recursion use `partial_fixpoint`; there is NO termination
 * synthesis: termination is a separate proof obligation, not a generation-time
 * synthesis (ADR-EL-007: this is the class of legacy-emitter complexity the
 * new pipeline removes).
 *
 * Which declarations are emitted, in which order, and how the module file is
 * assembled from them is `translation.ts`'s: this file builds the
 * {@link DeclarationScope} of a declaration and emits it. */

/** Re-exported from `scope.ts`, where the scope constructor reads them. */
export { errorTypeOf }
export type { ErrorType }

export interface FunctionEmission {
  readonly name: string
  /** The `def`/`partial_fixpoint` lines, in placement order. */
  readonly lines: readonly string[]
  readonly errorType: ErrorType
  /** The ids of the mutated parameters, in parameter order, when the function is emitted in backward mode (T-OUT-03);
   * `null` for a forward function. */
  readonly backward: readonly string[] | null
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
  /** What the text of each expression adds (T-P6-429). */
  readonly operations: readonly SourceOperation[]
  /** The function the lines are made of, its locals renamed, with the operands whose value is not in them ({@link DeclarationScope.unread})
   * and the conditionals that are a step of them ({@link DeclarationScope.chosenByStep}). */
  readonly source: TsirFunction
  readonly unread: ReadonlySet<TsirExpr>
  readonly chosenByStep: ReadonlySet<TsirExpr>
}

/** A constant that reads one whose value the reference run cannot tell (the verdict `blocked`, T-P6-209): the constants on the
 * path to that one, and the refusal of this one where none of them is refused. */
export interface UnprovenRead {
  readonly reads: readonly string[]
  readonly refusal: DeclRefusal
}

export interface ConstantEmission {
  /** The `def` line. */
  readonly lines: readonly string[]
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
  /** What the text of each expression adds (T-P6-429). */
  readonly operations: readonly SourceOperation[]
  readonly unproven?: UnprovenRead
}

const NONE: ReadonlySet<TsirExpr> = new Set()

/** The type that the function `id` of the program declares for its result. */
function functionResult(id: string, program: ProgramIndex): TsirType | undefined {
  const declared = program.declaration(id)
  return declared?.kind === "function" ? declared.node.result : undefined
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` clause after the body and no termination evidence, and start with `TsLean.mayNotEnd`. */
export function emitFunction(source: TsirFunction, recursive: boolean, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): FunctionEmission {
  // Every local is emitted under a name no visible binding shares (T-P0-58).
  const own = lean.forDeclaration(source.id as string)
  const large = largeTypeIn(own.source as TsirFunction, program.facts.types)
  if (large !== undefined) refuse("TSL-E500", large)
  refuseOverweight("TSL-E500", "list literals", listsWeight(source.body), LITERAL_WEIGHT)
  const nil = lostNil(source, (id) => functionResult(id, program), program.facts.types)
  if (nil !== undefined) refuse("TSL-E500", nil)
  const used = withoutDeadFunctions(own.source as TsirFunction, program)
  // A local that is only asked for what its type decides (`typeof g === "function"`) is not in the text of the test, which a first
  // emission shows; its names are thrown away.
  const asked = asksHolder(used, program) ? probe(used) : NONE
  return emitted({ ...own, source: asked.size === 0 ? used : withoutDeadFunctions(used, program, asked) })

  /** The operands the text of `fn` does not have. A function that is refused is refused by its real emission, which takes its names;
   * an error of the translator is no refusal, and is the function's (T-P6-464). */
  function probe(fn: TsirFunction): ReadonlySet<TsirExpr> {
    let names = 0
    try {
      return emitted({ ...own, source: fn, fresh: (base) => `${base}_probe${++names}`, invented: new Set() }).unread
    } catch (error) {
      if (error instanceof TranslatorRefusal) return NONE
      throw error
    }
  }

  function emitted(names: DeclarationNames): FunctionEmission {
    const fn = names.source as TsirFunction
    // The effect summary is the ownership contract the translator consumes (T-P3-08, T-OUT-03, spec 007 §4): a write
    // into a parameter's value is an update the caller observes in JavaScript, which a forward `def` returning only the
    // result would drop. A function whose every written parameter is proven uniquely owned (and does not escape) is
    // emitted in BACKWARD mode (`backward-mode.ts`): it returns the parameters with the result and on the throw
    // channel. Any other producer of a written parameter gets a loud refusal (`TSL-E501`, and `TSL-E507` for its
    // users), never a silent forward def. (`mutatesCaptures` is not consulted: R-Capture is
    // enforced at lowering, TSL-E302.)
    const mode = backwardModeOf(fn)
    if (mode.k === "refused") refuse("TSL-E501", mode.detail)
    const mutated = mode.k === "backward" ? mode.mutated : []
    // A lambda that can throw carries the post-state at its creation: refused when a write can come after it.
    if (mode.k === "backward") refuseLateWriteLambdas(fn, mutated, program)
    // The locals a call of a backward function writes back to (the caller's `let mut`s), and the parameters among them:
    // a parameter the function writes back to but does not return would lose the update to its own caller.
    const writtenBack = writtenBackOf(fn, program)
    for (const p of fn.params) {
      if (writtenBack.has(String(p.id)) && !mutated.includes(String(p.id))) {
        refuse("TSL-E501", `passes its parameter \`${p.name}\` at a mutated position of a backward function, but is not itself a backward function over it: the update would not reach its caller (spec 007 §4)`)
      }
    }
    // A parameter the body reassigns (`n = n - 1`) is a JS local: it becomes a
    // `let mut` copy (a Lean parameter is immutable). So is a parameter a backward call writes back to, and each
    // mutated parameter (rebound at entry, the value the function returns).
    const paramNames = new Set(fn.params.map((p) => names.local(String(p.id)) || p.name))
    const reassigned = assignedOuterLocals(fn.body, names.local, (call) => writeBacksOf(call, program)).filter((name) => paramNames.has(name))
    const mutatedNames = mutated.map((id) => names.local(id) || fn.params.find((p) => String(p.id) === id)!.name)
    // Invented names avoid every name of the declaration (T-P2-40): `names.fresh`.
    const scope = declarationScope(names, program, lean, flowContext, EMITTERS)
    refuseVoidReads(fn, program.facts.types)
    const { backward } = scope
    const kind = errorTypeOf(fn, program.fixedError(fn.id as string), program.meetsFunctionField(fn.id as string))
    const params = fn.params.map((p) => {
      const name = names.local(String(p.id)) || p.name
      scope.locals.set(String(p.id), p.type)
      return { name, text: `(${mangleIdent(name)} : ${tyOf(p.type, scope)})` }
    })
    // A function that reads the clock takes the reads of its run first (T-P6-60): every theorem about it quantifies over them.
    const binder = `${kind === "generic" ? "{ε : Type} " : ""}${scope.clock === null ? "" : `(${scope.clock.name} : TsLean.JsDate.Clock) `}`
    const resultType = tyOf(fn.result, scope)
    const signature = backward === null
      ? `def ${lean.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${scope.errName} ${resultType} :=`
      : `def ${lean.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${scope.errName} (${resultType} × ${backward.postType}) :=`
    const lines: string[] = [signature.replace(/ +:/, " :")]
    // The end of the body, where control can reach it: forward, the unreachable-end failure (or nothing for a void
    // body); backward, a void body completes with `((), post)`.
    const closing = (): readonly string[] => {
      if (backward === null) return unreachableEnd(fn.body, fn.result)
      if (!completesNormally(fn.body)) return []
      const nothing = undefinedAt(fn.result, scope.program.facts.types)
      return [nothing === undefined ? "TsLean.failModel TsLean.ModelError.unsupported" : `pure (${nothing}, ${postTerm(backward, scope)})`]
    }
    if (fn.body.length === 0 && backward === null && (fn.result.k === "undef" || fn.result.k === "void")) {
      lines.push("  pure ()")
    } else {
      lines.push("  do")
      // A local builder's update is an assignment of the local (T-P2-31): loops and `try` carry it like any other.
      const body = emitStmts(rebindStatements(fn.body, scope.rebindings), scope)
      const copies = [...new Set([...mutatedNames, ...reassigned])].map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`)
      // The compiler takes a recursion for a function that ends, unless it cannot tell the outcome of this statement (T-P6-354).
      const all = [...(recursive ? ["TsLean.mayNotEnd"] : []), ...copies, ...body.lines, ...closing()]
      // T-OUT-21: a block Lean's `do` elaborator cannot reach the end of is refused here, at the function, not left to fail
      // the whole module in Lean.
      const deep = tooDeep(all)
      if (deep !== null) refuse("TSL-E500", `has a body too deep for Lean to elaborate: ${deep}; split it into smaller functions`)
      for (const line of all.length === 0 ? ["pure ()"] : all) lines.push(`    ${line}`)
    }
    // A clock read with no position of its own (T-P6-60, H-18): the front end refuses it; a TSIR from elsewhere may hold one.
    // Judged after the emission, so a node the emitter does not know is reported by the emitter.
    for (const use of clockUses(fn.body, program.clockReaders)) {
      const problem = clockUseProblem(use)
      if (problem !== null) refuse("TSL-E500", problem)
    }
    if (recursive) lines.push("partial_fixpoint")
    return { name: fn.name, lines, errorType: kind, backward: backward === null ? null : mutated, invented: [...names.invented], source: fn, unread: scope.unread, chosenByStep: scope.chosenByStep, operations: scope.operations.operations(fn.body) }
  }
}

/** Why Lean cannot elaborate the `do` block `block` ({@link elaborationDepth}), or `null`. */
function tooDeep(block: readonly string[]): string | null {
  const depth = elaborationDepth(block)
  return elaboration.enabled && depth > elaboration.budget ? `its \`do\` block nests ${depth} elaboration steps deep, over the budget of ${elaboration.budget} (Lean's \`maxRecDepth\`)` : null
}

/** Refuses the declaration whose literals weigh `weight`, where Lean does not take more than `most` of them. */
function refuseOverweight(code: "TSL-E500" | "TSL-E502", holds: string, weight: number, most: number): void {
  const why = elaboration.enabled ? overweight(weight, most) : null
  if (why !== null) refuse(code, `has ${holds} too large for Lean to compile: ${why}; give a part of them a constant of its own`)
}

/** The pure-vs-monadic emission discipline from T-P2-04 carries: a
 * function whose body needs no `do` bindings emits a pure term. */
export function isPureBody(fn: TsirFunction): boolean {
  return fn.throws === null && fn.effects.throws === false && fn.effects.libEffects.length === 0
}

/** Does the statement list (a function body) or the expression (a constant's value, lambda bodies included) hold a
 * statement of one of these kinds? The one TSIR walk (`@ts-lean/tsir`'s). */
function containsStmtKind(root: readonly TsirStmt[] | TsirExpr, kinds: ReadonlySet<string>): boolean {
  let found = false
  const visitor = { stmt: (statement: TsirStmt): void => { if (kinds.has(statement.k)) found = true } }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], visitor)
  else walkExpr(root as TsirExpr, visitor)
  return found
}

/** `while`, `for (;;)` and `do … while` are `TsLean.Loop.run`, which Lean does not reduce; a `for…of` is a fold over the
 * collection, which it does (T-OUT-15 measured both). */
const LOOP_KINDS: ReadonlySet<string> = new Set(["loop"])

/** T-OUT-18 (C10.15): the constant of the same module, declared AFTER `constant`, that its initialiser reads while the
 * module loads (`null`: none). JavaScript initialises a `const` at its place in the module, so a read of one that starts
 * later is a `ReferenceError` (the temporal dead zone) that fails the load, though Lean, which orders its `def`s
 * callee-first ({@link ProgramIndex.emitOrder}), would define both and give a value. The judgement is therefore by
 * SOURCE position (`span.start`, then the place in the module's list for constants of one statement), never by emit order, and it applies to every constant: a pure term (`C = LATER`) as well as
 * one that needs bindings.
 *
 * What runs at load, and so counts, is decided by position:
 *  - a variable read is an evaluation of that name, wherever it sits (an operand, a record field, an array item, a branch
 *    of a conditional: the branch may be the one taken, so it counts);
 *  - a lambda is DEFERRED where it is only stored (the constant's own value, a record field, an array item, a branch):
 *    its body runs when something calls it, so a read in it is not a read at load (`F = (x) => x + LATER` loads);
 *  - everything in the argument or receiver position of a call, a library call or an external call may be called by it,
 *    and the callee of a call is called: a lambda there is walked, and a module declaration there is walked in full
 *    (its body, with its lambdas), the same way. (A call of a local function value cannot sit outside a lambda: the
 *    front end refuses an immediately-invoked lambda and a call of a field, so such a call is always inside a body that is
 *    walked.)
 *
 * A declaration walked in full is followed through functions and constants alike (the chain `D = f(); f() reads LATER`).
 * A constant that is only READ (not called, not passed on) is not walked: it was initialised at its own place, and is
 * checked on its own. A declaration of another module has its value: the front end refuses a read that can come
 * before it, on an import cycle (`TSL-E249`); the constant itself is not either (that is the reference cycle, `TSL-E500`). */
function deadZoneBlocker(constant: TsirConst, program: ProgramIndex): string | null {
  const id = constant.id as string
  const home = program.declaration(id)?.module
  const local = (target: string): string => `\`${idName(target)}\``
  // One statement may declare several constants (`export const C = LATER, LATER = 5`): they share a span, so the order
  // within the module's list (source order) breaks the tie.
  const placeOf = (of: string): number => placesOf(program).get(of) ?? 0
  const later = (node: TsirConst): boolean => node.span.start > constant.span.start || (node.span.start === constant.span.start && placeOf(node.id as string) > placeOf(id))
  const reads = runReads(constant.value, false, home)
  // Nothing that it reaches is declared behind it: most constants.
  const { lastRead } = loadOf(program)
  if (home !== undefined && reads.every(({ target, deep }) => target === id || lastOf(program, target, home) < constant.span.start && (!deep || lastRead(home, target) < constant.span.start))) return null
  const walked = new Set<string>([id])
  // What is left to look at in each declaration on the way from the constant, which can be as long as the program.
  const open = [{ reads: reads.values(), via: null as string | null }]
  for (let at = open.at(-1); at !== undefined; at = open.at(-1)) {
    const { done, value: read } = at.reads.next()
    if (done === true) {
      open.pop()
      continue
    }
    const { target, deep } = read
    const decl = program.declaration(target)
    if (decl === undefined || decl.kind === "type" || decl.module !== home || target === id) continue
    // An arrow or expression `const` is as uninitialised as a constant until its own place (a function DECLARATION is
    // hoisted, T-OUT-16): reading it as a value (`R = later`) is a ReferenceError too, whether or not anything calls it.
    if ((decl.kind === "constant" && later(decl.node)) || (decl.kind === "function" && decl.node.hoisted !== true && decl.node.span.start > constant.span.start)) {
      return `it reaches ${local(target)}, declared after it in the module (JavaScript evaluates the initialiser at its place in the load, when ${local(target)} is not yet initialised: a ReferenceError${at.via === null ? "" : `; reached through ${at.via}`})`
    }
    if (!deep || walked.has(target)) continue
    walked.add(target)
    open.push({ reads: runReads(decl.kind === "constant" ? decl.node.value : decl.node.body, true, home).values(), via: local(target) })
  }
  return null
}

/** Where the declaration `target` of the module `home` gets its value; before everything where it has one from the start, or is of another module. */
function lastOf(program: ProgramIndex, target: string, home: string): number {
  const decl = program.declaration(target)
  if (decl === undefined || decl.kind === "type" || decl.module !== home) return -Infinity
  return decl.kind === "function" && decl.node.hoisted === true ? -Infinity : decl.node.span.start
}

/** What the constants of a program ask of the functions they reach, whichever constant asks. */
interface AtLoad {
  /** The last place where something gets its value that running `target` reads, itself or through others of the module `home`. */
  readonly lastRead: (home: string, target: string) => number
  /** Of the function `target` and all that it calls or passes on: whether one of them can have no value at load, whoever calls it, and the last place
   * in each module where something that they name gets its value. */
  readonly calls: (target: string) => { readonly isBlocked: boolean; readonly last: ReadonlyMap<string, number> }
}
const AT_LOAD = new WeakMap<ProgramIndex, AtLoad>()
function loadOf(program: ProgramIndex): AtLoad {
  const known = AT_LOAD.get(program)
  if (known !== undefined) return known
  const readsOf = (home: string): ((target: string) => number) => {
    const reads = new Map<string, ReturnType<typeof runReads>>()
    const of = (target: string): ReturnType<typeof runReads> => {
      let own = reads.get(target)
      if (own === undefined) {
        const decl = program.declaration(target)
        own = decl === undefined || decl.kind === "type" || decl.module !== home ? [] : runReads(decl.kind === "constant" ? decl.node.value : decl.node.body, true, home)
        reads.set(target, own)
      }
      return own
    }
    return joinedOver((target) => of(target).filter(({ deep }) => deep).map((read) => read.target), (target) => of(target).reduce((last, read) => Math.max(last, lastOf(program, read.target, home)), -Infinity), (places) => places.reduce((a, b) => Math.max(a, b)))
  }
  const byHome = new Map<string, (target: string) => number>()
  const lastRead = (home: string, target: string): number => {
    let ask = byHome.get(home)
    if (ask === undefined) byHome.set(home, (ask = readsOf(home)))
    return ask(target)
  }
  const named = (target: string): readonly string[] => program.references(target).flatMap((ref) => (ref.edge === "call" || ref.edge === "value" ? [ref.target] : []))
  const calls = joinedOver<ReturnType<AtLoad["calls"]>>(
    (target) => named(target).filter((next) => program.declaration(next)?.kind === "function"),
    (target) => {
      const decl = program.declaration(target)
      const last = new Map<string, number>()
      for (const next of named(target)) {
        const module = program.declaration(next)?.module
        if (module !== undefined) last.set(module, Math.max(last.get(module) ?? -Infinity, lastOf(program, next, module)))
      }
      return { isBlocked: program.reachesExternal(target) || program.references(target).some((ref) => ref.edge === "external") || (decl?.kind === "function" && ownBlocker(target, decl.node, program) !== null), last }
    },
    (answers) => {
      const last = new Map<string, number>()
      for (const answer of new Set(answers)) for (const [module, at] of answer.last) if (at > (last.get(module) ?? -Infinity)) last.set(module, at)
      return { isBlocked: answers.some(({ isBlocked }) => isBlocked), last }
    },
  )
  const load = { lastRead, calls }
  AT_LOAD.set(program, load)
  return load
}

/** The place of each constant in the list of its module; every constant of the program asks. */
function placesOf(program: ProgramIndex): ReadonlyMap<string, number> {
  let places = PLACES.get(program)
  if (places === undefined) PLACES.set(program, (places = new Map(program.modules.flatMap(({ constants }) => constants.map((c, i) => [c.id as string, i] as const)))))
  return places
}
const PLACES = new WeakMap<ProgramIndex, ReadonlyMap<string, number>>()

/** The declarations that running `root` reads, in order; `deep`: one that is called or passed on, so that its own body runs too. A
 * lambda runs only where `eager`. */
function runReads(root: TsirPart, eager: boolean, home: string | undefined): readonly { readonly target: string; readonly deep: boolean }[] {
  const reads: { readonly target: string; readonly deep: boolean }[] = []
  const part = (p: TsirPart, eager: boolean): void => {
    if (!Array.isArray(p)) return expr(p as TsirExpr, eager)
    for (const s of p as readonly TsirStmt[]) for (const child of stmtParts(s)) part(child, eager)
  }
  const read = (target: string, deep: boolean): void => { if (target.startsWith("v:")) reads.push({ target, deep }) }
  const expr = (e: TsirExpr, eager: boolean): void => {
    let runs = eager
    switch (e.k) {
      case "var":
        return read(String(e.ref), eager)
      case "lambda":
        if (!eager) return
        break
      case "call": {
        const callee = String(e.callee)
        read(/^[vltx]:/.test(callee) ? callee : `v:${home}#${callee}`, true)
        runs = true
        break
      }
      case "libCall":
      case "extCall":
        runs = true
        break
      case "cond":
        // A literal test decides the branch at once: the other is never evaluated (`true ? 1 : LATER` loads).
        if (e.test.k === "lit" && typeof e.test.value === "boolean") return expr(e.test.value ? e.then : e.else, eager)
        break
      default:
        break
    }
    for (const child of exprParts(e)) part(child, runs)
  }
  part(root, eager)
  return reads
}

/** T-OUT-19 (C10.16, D-05): the library calls a callee may hold in a constant's initialiser are the catalogue's facade forms
 * (`@ts-lean/tsir/builtins#FORM_IDS`: `Math.floor`, `reduce`, `filter`, `some`, `sort`, `new Set`, …). Each is a
 * deterministic function of its operands, with no randomness or I/O, and is modelled by a `TsLean` row (a clock read is not:
 * a constant that reaches one, `Date.now` or `new Date()`, is refused before, {@link emitConstant}, T-P6-60), so in a
 * callee it is judged exactly as when the same call is written directly in the initialiser: the reference run
 * ({@link checkConstant}, T-OUT-17) decides whether the run stays inside the model, and Lean's proof checks it completes.
 * A write a form performs (`sort` of a parameter) is a parameter write, refused on its own (`mutatesParams`). A library
 * call with no facade form (`form: null`: an adapter operation, such as the Effect library's) has no row and no value
 * Lean can compute; an opaque external (`Math.random`, an unmodelled member) is an `extCall`, judged by
 * {@link firstExternal}. */
const PURE_LIBRARY_FORMS: ReadonlySet<string> = new Set(FORM_IDS)

/** The first library call of the function (lambda bodies included) that is not a pure facade form, by its model id
 * (`null`: none). */
function unmodelledLibraryCall(fn: TsirFunction): string | null {
  let found: string | null = null
  walkStmts(fn.body, { expr: (e) => { if (found === null && e.k === "libCall" && (e.form === null || !PURE_LIBRARY_FORMS.has(e.form))) found = String(e.model) } })
  return found
}

/** The first opaque external operation reachable from `start` over call and value edges (reference order, depth first),
 * by its id without the `x:` prefix, so the refusal names the call that has no model (`null`: none). */
function firstExternal(start: string, program: ProgramIndex): string | null {
  const seen = new Set([start])
  // The references left to follow of each function on the way from `start`, which can be as long as the program.
  const open = [program.references(start).values()]
  for (let references = open.at(-1); references !== undefined; references = open.at(-1)) {
    const { done, value: ref } = references.next()
    if (done === true) open.pop()
    else if (ref.edge === "external") return ref.target.replace(/^x:/, "")
    else if ((ref.edge === "call" || ref.edge === "value") && !seen.has(ref.target) && program.declaration(ref.target)?.kind === "function") {
      seen.add(ref.target)
      open.push(program.references(ref.target).values())
    }
  }
  return null
}

/** Why the function `id` has no value at load, whichever constant calls it (`null`: it can have one). */
function ownBlocker(id: string, fn: TsirFunction, program: ProgramIndex): string | null {
  const name = `\`${idName(id)}\``
  // An opaque external is named before the throw it is also counted as (an unmodelled call's result, and whether it
  // throws, are unknown): the refusal says which call has no value Lean can compute (T-OUT-19).
  const external = program.reachesExternal(id) ? firstExternal(id, program) : null
  if (external !== null) return `it calls ${name}, which reaches an external library operation that has no model: \`${external}\` (it has no value Lean can compute)`
  if (program.throws(id) || fn.throws !== null || fn.effects.throws) return `it calls ${name}, which may throw (JavaScript fails to load the module when an initialiser throws)`
  // A pure facade form is no blocker (T-OUT-19): the reference run and Lean judge it, as in the initialiser itself.
  const unmodelled = unmodelledLibraryCall(fn)
  if (unmodelled !== null) return `it calls ${name}, which uses the library call \`${unmodelled}\`, which has no facade form (it has no value Lean can compute)`
  if (fn.effects.async) return `it calls ${name}, which is asynchronous`
  if (program.reachesExternal(id)) return `it calls ${name}, which reaches an external library operation that has no model`
  if (program.fixedError(id)) return `it calls ${name}, whose error type is fixed to TslValue`
  if (fn.effects.mutatesParams.length > 0) return `it calls ${name}, which writes into its parameters`
  if (containsStmtKind(fn.body, LOOP_KINDS)) return `it calls ${name}, which contains a while loop (Lean cannot compute it)`
  return null
}

/** T-OUT-15 (C10.12): why the initialiser of constant `constant` cannot be evaluated to a value in its `def` (`null`: it
 * can). JavaScript evaluates the initialiser once, at module load, in source order. So the initialiser is a value only
 * when everything it reaches over call and value edges is
 *
 *  - a function that cannot fail or hang the load: no `throws` (a throw fails the load of the module), no opaque
 *    external and no library call without a facade form (no value Lean can hold; a pure facade form such as `Math.floor`
 *    or `reduce` is judged by the reference run, as in the initialiser, T-OUT-19), no write into a parameter and loop-free (a `Loop.run`
 *    is not reduced by Lean, which checks that the computation completes: the proof in the `def`);
 *  - declared BEFORE the constant, when it is a declaration of the same module: the callee is evaluated at the
 *    constant's place in the load, and a `const` function, or a constant, declared later is still in its temporal dead
 *    zone (a `ReferenceError`), while the translator orders callee-first and would give a value. A hoisted `function`
 *    declaration (`TsirFunction.hoisted`, `tsir/0.5`, T-OUT-16) is exempt: it exists from the start of the module.
 *    The exemption is the callee's alone: what a hoisted callee reaches is checked against the same place, so one that
 *    reaches a constant or an arrow `const` declared after the constant still refuses (that binding is uninitialised
 *    when the call runs at load). A document of `tsir/0.4` or older states no `hoisted`: such a callee stays refused.)
 *
 * Constants it reads are not followed: each is placed, and checked, on its own. What a function that a constant holds does is judged by the
 * reference run ({@link checkConstant}), and so is every call of a recursive function (`model-run/calls.ts#callFunction`). The first blocker found, in reference
 * order, is named. */
function evaluationBlocker(constant: TsirConst, program: ProgramIndex): string | null {
  const id = constant.id as string
  if (containsStmtKind(constant.value, LOOP_KINDS)) return "its initialiser contains a while loop (Lean cannot compute it)"
  const local = (target: string): string => `\`${idName(target)}\``
  const home = program.declaration(id)?.module
  const { calls } = loadOf(program)
  const isClear = home !== undefined && program.references(id).every((ref) => {
    if (ref.edge !== "call" && ref.edge !== "value") return ref.edge !== "external"
    if (lastOf(program, ref.target, home) > constant.span.start) return false
    if (program.declaration(ref.target)?.kind !== "function") return true
    const { isBlocked, last } = calls(ref.target)
    return !isBlocked && (last.get(home) ?? -Infinity) <= constant.span.start
  })
  if (isClear) return null
  const seen = new Set<string>([id])
  const queue = [id]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const ref of program.references(current)) {
      if (ref.edge === "external") return `${current === id ? "its initialiser" : local(current)} calls an external library operation that has no model: \`${ref.target.replace(/^x:/, "")}\` (it has no value Lean can compute)`
      if (ref.edge !== "call" && ref.edge !== "value") continue
      const decl = program.declaration(ref.target)
      if (decl === undefined || decl.kind === "type") continue // a missing declaration is TSL-E507's
      const name = local(ref.target)
      // A `function` declaration is hoisted (T-OUT-16, TsirFunction.hoisted): it exists before its place in the module, so
      // being declared below the constant is no dead zone. An arrow or expression `const`, and a constant, declared
      // below still are (a ReferenceError), whoever of the hoisted functions reaches them: the rule is applied to every
      // reference of the transitive walk, against the constant's own place.
      const hoistedFunction = decl.kind === "function" && decl.node.hoisted === true
      if (decl.module === home && !hoistedFunction && decl.node.span.start > constant.span.start) return `it reaches ${name}, declared after it in the module (JavaScript evaluates the initialiser at its place in the load, when ${name} is not yet initialised: a ReferenceError)`
      if (decl.kind === "constant" || seen.has(ref.target)) continue
      seen.add(ref.target)
      const fn = decl.node
      const blocker = ownBlocker(ref.target, fn, program)
      if (blocker !== null) return blocker
      queue.push(ref.target)
    }
  }
  return null
}

/** A module constant: `def NAME : T := <pure term>`. An initialiser that needs bindings (a call of a module function,
 * an operation that is a `JsResult`) is a value only when it is total and pure (T-OUT-15, {@link evaluationBlocker})
 * and its run stays inside the verified model (T-OUT-17, {@link checkConstant}): the `def` then evaluates the
 * `JsResult Empty` computation and extracts its value (`Option.get` of the run), and Lean checks, by evaluation, that
 * the computation completes normally (the run is `some`). The kernel evaluates it (`by decide +kernel`, which adds no axiom):
 * the elaborator (`rfl`) stops at its recursion limit, at a text of some 100 units (T-P6-222). Every other binding initialiser
 * is refused (`TSL-E502`), naming why. The reference run refuses, located at the constant, what that proof would reject
 * (`0.1 + 0.2`, `Math.floor(1.5)`, a product past 2^53 - 1, a text past `model-run/costs.ts#TEXT_LIMIT`), which used to make the
 * whole module fail to elaborate; it never supplies the value, so a disagreement with Lean stays loud. */
export function emitConstant(constant: TsirModule["constants"][number], program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): ConstantEmission {
  const names = lean.forDeclaration(constant.id as string)
  const source = names.source as TsirConst
  const value = source.value
  const largeType = largeTypeIn(source, program.facts.types)
  if (largeType !== undefined) refuse("TSL-E500", largeType)
  // A constant has no enclosing function to `return` from: its scope's result is `void` (what a lambda inheriting it
  // coerces to is nothing), exactly the "no result type" an unset field used to mean.
  // A constant that meets a function-typed record field is typed under `TslValue`, not an auto-bound `ε` (T-OUT-11).
  const fixed = program.fixedError(constant.id as string)
  const clockUse = clockUses(value, program.clockReaders)[0]
  if (clockUse !== undefined) refuse("TSL-E502", clockConstantProblem(clockUse))
  const scope = declarationScope(names, program, lean, flowContext, EMITTERS)
  const mixed = mixedErrorTypes(constant.id as string, program)
  if (mixed !== undefined) {
    const thrown = mixed.map(({ by, kind }) => `${by} at \`${errorTypeText(kind, program, lean)}\``).join(" and ")
    refuse("TSL-E500", `holds functions that throw at two types, ${thrown}: a function value of the model has one error type`)
  }
  refuseVoidReads(source, program.facts.types)
  const emitted = emitExpr(value, scope)
  const name = lean.site(constant.id as string)
  // Every constant, pure term or not, is read in source order by JavaScript (T-OUT-18): judged here, before the bindings branch.
  const deadZone = deadZoneBlocker(source, program)
  if (deadZone !== null) refuse("TSL-E502", `reads a constant declared after it (temporal dead zone): ${deadZone}`)
  refuseOverweight("TSL-E502", "an initialiser with literals", listsWeight(value), LITERAL_WEIGHT)
  if (emitted.bindings.length === 0) return { lines: [`def ${name} : ${tyOf(constant.type, scope)} := ${print(emitted.doc)}`], invented: [...names.invented], operations: scope.operations.operations(value) }
  const refusal = (why: string): never => refuse("TSL-E502", `has a fallible initialiser (not a pure term): ${why}`)
  const blocker = evaluationBlocker(source, program)
  if (blocker !== null) refusal(blocker)
  if (fixed) refusal(program.meetsFunctionField(constant.id as string) ? "its error type is fixed to TslValue (it meets a function-typed record field)" : "it uses a function that may throw (JavaScript fails to load the module when an initialiser throws)")
  const type = tyOf(constant.type, scope)
  // The computation runs in `JsResult Empty`: a function that never throws is generic in `ε`, so the calls unify with it.
  // A name of `ε` in the type or the emission (a function-typed value) would be unbound there.
  if ([type, ...emitted.bindings, print(emitted.doc)].some((t) => t.includes("ε"))) refusal("its type or emission holds a function (a value of it is not a closed computation)")
  // The computation must complete inside the verified model (T-OUT-17): Lean checks it with the proof below, and a computation
  // that does not makes the whole module fail to elaborate, where every other uncoverable constant is a located refusal.
  const verdict = checkConstant(source, program)
  if (verdict.k === "fails") refuse("TSL-E502", `has an initialiser that leaves the verified model when the module loads: ${verdict.why}`)
  if (verdict.k === "undecided") refuse("TSL-E502", `has an initialiser the translator cannot check against the verified model, so it does not emit a value Lean would have to compute: ${verdict.why}`)
  const block = [...emitted.bindings, `pure ${print(paren(emitted.doc))}`].flatMap((b) => b.split("\n"))
  const deep = tooDeep(block)
  if (deep !== null) refuse("TSL-E502", `has an initialiser too deep for Lean to elaborate: ${deep}; split it into functions or constants`)
  refuseOverweight("TSL-E502", "an initialiser with literals", computedWeight(value), COMPUTED_WEIGHT)
  const inner = block.map((l) => `      ${l}`)
  const unproven: UnprovenRead | undefined = verdict.k !== "blocked" ? undefined : {
    reads: verdict.reads,
    refusal: { code: "TSL-E502", detail: `has an initialiser that reads \`${idName(verdict.reads.at(-1)!)}\`, which is not proven to have a value Lean computes: ${verdict.why}` },
  }
  return {
    ...(unproven === undefined ? {} : { unproven }),
    lines: [[
      `def ${name} : ${type} :=`,
      "  (_root_.Option.get",
      "    (((do",
      ...inner,
      `    ) : TsLean.JsResult _root_.Empty (${type})).run.bind _root_.Except.toOption)`,
      "    (by decide +kernel))",
    ].join("\n")],
    invented: [...names.invented],
    operations: scope.operations.operations(value),
  }
}

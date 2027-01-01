import { WHOLE_WEIGHT, literalsWeight, pieces, crowdedParts } from "./literal-size.ts"
import { OperationLog } from "./operations.ts"
import { baseTypeOf, constantFlows, functionFlows, idName, stronglyConnected, walkExpr } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import type { DeclFlows, ProgramFlowContext, TsirConst, TsirExpr, TsirFunction, TsirPart, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { DeclarationNames, LeanNames } from "./lean-names.ts"
import { mentionsFunction, thrownInside } from "./program.ts"
import type { ProgramIndex } from "./program.ts"
import { backwardModeOf, callsOf, placeRootId, writeBacksOf } from "./backward-mode.ts"
import type { BackwardState } from "./backward-mode.ts"
import { localBuilderRebindings } from "./builders.ts"
import type { Rebinding } from "./builders.ts"
import type { EmittedLink } from "./chain-link.ts"
import type { ConversionOverride, Emission, StmtEmission } from "./emission.ts"
import type { MatchedCarrier } from "./unknown-match.ts"
import { typeText } from "./shapes.ts"

/** How the parts of a declaration are emitted, for the module that meets a part of another kind. A lambda holds statements, statements hold
 * expressions, and a computation of a library adapter holds both: each asks the scope, so that no two modules import each other
 * (T-P6-372). There is one table, `emitters.ts#EMITTERS`. */
export interface Emitters {
  readonly expr: (expr: TsirExpr, ctx: DeclarationScope, override?: ConversionOverride) => Emission
  /** The body of a function, a lambda or a generator block: a frame of its own. */
  readonly stmts: (stmts: readonly TsirStmt[], ctx: DeclarationScope) => StmtEmission
  /** A text of the program (`model-run.ts#literalTerm`): how it is written depends on the runs of all constants, and a run imports emission modules. */
  readonly text: (text: string, program: ProgramIndex) => string
  /** In how many elements of a list `text` writes it. */
  readonly elements: (text: string, program: ProgramIndex) => number
}

/** Everything the emission of ONE declaration (a function or a module constant) reads (D-05 Decision 6).
 *
 * Internal to the translator: never exported from the package. Every field but `carrying` is required, so an emission
 * cannot silently fall back to a default (a scope without the program made every callee local and
 * unqualified, with no error). The only constructor is {@link declarationScope}, which derives every field from
 * the program and the declaration's names; `funs.ts` (`emitFunction`, `emitConstant`) calls it, and a lambda's
 * scope is its enclosing scope with its own `locals` and `resultType`. No test builds one by hand (T-FLOW-37):
 * a test goes through `translate()`, or asks {@link declarationScope} for the scope of a probe declaration. */
export interface DeclarationScope {
  /** The reference graph and facts of the whole program (the types, constants and signatures it declares). */
  readonly program: ProgramIndex
  /** The emitters of the other kinds of parts. */
  readonly emit: Emitters
  /** The one speller of every qualified reference. */
  readonly lean: LeanNames
  /** The declaration's renamed source, its reserving fresh supply and the names it handed out. */
  readonly names: DeclarationNames
  /** The error type in scope: `ε` for a function that never throws, else the Lean name of its error type
   * (`TsLean.TslValue`, or the declared thrown type's). */
  readonly errName: string
  /** `null` in forward mode. In backward mode (T-OUT-03, `backward-mode.ts`) the declaration returns its mutated
   * parameters with the result and on the throw channel, and `errName` is the paired error type `(E × P)`. */
  readonly backward: BackwardState | null
  /** The ids of the locals a call of a backward function writes back to anywhere in the declaration, and of the local
   * builders a rebinding updates (T-P2-31, `builders.ts`): Lean needs them `let mut` even when the TSIR `let` is
   * `mutable: false` (that describes JavaScript's binding, not the object). */
  readonly writtenBack: ReadonlySet<string>
  /** The receiver-mutating statements of the declaration that are rebindings of a local builder, keyed by the call
   * (T-P2-31, `builders.ts#localBuilderRebindings`): `emitExpr` emits such a call as the local's updated value. */
  readonly rebindings: ReadonlyMap<TsirExpr, Rebinding>
  /** The declared thrown type when `errName` is the Lean name of a declared record or union: a thrown value is
   * coerced to it. `null` when the error type is `ε` or the opaque `TsLean.TslValue`. */
  readonly thrownType: TsirType | null
  /** The enclosing function's (or lambda's) result type, for `return` coercion. */
  readonly resultType: TsirType
  /** Declared types of the locals in scope, by their emitted TSIR id (`l:x`, `l:x#2`; `scoped-names.ts`), for
   * narrowing. Scoped: `stmt.ts` restores it when a block ends, so it holds exactly the bindings visible at the
   * point of emission, whose ids are pairwise distinct (T-P2-37). A module declaration (`v:`) is never in it. */
  readonly locals: Map<string, TsirType>
  /** The flow sites of the declaration (T-FLOW-03): where each value lands and at which declared type. `emitExpr`
   * converts a value to the target of its site, once (`convert.ts`). Built over the declaration's emission source
   * (`names.source`), whose nodes are the ones emitted. */
  readonly flows: DeclFlows
  /** The `unknown` locals a match arm holds at one constructor (T-P0-76, `unknown-match.ts`), by local id: inside the arm
   * a read of the local at that constructor's kind is the arm's payload. Shared by a lambda's scope (the arm is in its
   * lexical scope); set and undone only by `withMatched`. */
  readonly matched: Map<string, MatchedCarrier>
  /** The long lists of the declaration are written in pieces (`literal-size.ts`, T-P6-256). */
  readonly cutsLists: boolean
  /** The literals and the long texts that are pieces of the declaration, each a function of its own, and the concatenations written in pieces ({@link pieces},
   * {@link crowdedParts}). */
  readonly pieces: ReadonlySet<TsirExpr>
  /** The clock of a function that reads the host clock (T-P6-60, H-18): `null` for every other declaration. A lambda's
   * scope shares it, but no lambda reads it (`emitFunction` refuses the function, `clockUseProblem`). */
  readonly clock: ClockScope | null
  /** What the text of each expression adds (T-P6-429). Shared by the scopes inside the declaration's. */
  readonly operations: OperationLog
  /** The operands whose value the text of the declaration does not have: a test its type decides (`if (f)`, `typeof f === "function"`,
   * `f === undefined`) is written as its answer (`emission.ts#answering`, T-P6-358). */
  readonly unread: Set<TsirExpr>
  /** The conditionals the text runs as a step (`let c ← if … then … else …`), because a branch has steps of its own. Lean proves nothing
   * of a function that such a step gives (`monotone.ts`, T-P6-358). */
  readonly chosenByStep: Set<TsirExpr>
  /** Whether the statements emitted are a block of a `try` that carries locals (T-P2-33): its steps run at the error type
   * `ε × σ`, and a call that hands a function on names its own, `ε` (T-P6-190). A lambda's body is no such block: it runs at
   * the error type of the place the lambda lands in. Absent (optional, as `link`): a declaration starts in no such block,
   * and only the emission of a `try` says otherwise. */
  readonly carrying?: boolean
  /** The link of a chain under a `!` that is emitted now. Absent outside one. */
  readonly link?: EmittedLink | undefined
}

/** The clock parameter of a function and the supply of its sites (`lean/TsLean/Lib/Clock.lean`). */
export interface ClockScope {
  /** The parameter's Lean name (a reserving fresh name, so no local of the function shadows it). */
  readonly name: string
  /** The next site: every emission of a read, or of a call of a reader, takes one, in evaluation order, and none is
   * handed out twice, so two emitted reads never share a value. */
  site(): number
}

function clockScope(names: DeclarationNames): ClockScope {
  let sites = 0
  return { name: names.fresh("clock"), site: () => sites++ }
}

/** What a function's `JsResult` is parameterised by: `generic` (the function never throws: `{ε : Type}`), `opaque`
 * (`TsLean.TslValue`: the thrown value has no declared type) or the declared thrown type. */
export type ErrorType = "generic" | "opaque" | { readonly declared: TsirType }

/** The error type of `fn`: the thrown type when it throws a declared record (`ref`), `opaque` (`TsLean.TslValue`) for
 * an opaque thrown value (the front-end could not name it) or for a function that throws only because it calls (or
 * reads) a thrower, and `generic` when it never throws: it is emitted generic in `{ε : Type}`, so it composes with
 * every caller's error type (an `Empty` fixed at the definition would not unify with a throwing caller's `ε`).
 *
 * The front-end's effect summary is intraprocedural (a caller of a throwing function can still have `throws: null`),
 * so `fixed` is the PROGRAM's closure (`ProgramIndex.fixedError`), across modules (T-P2-55). It also holds for a
 * function that reads a function value out of a record field, or writes one into it: a record shape is a plain
 * `structure` with no `ε`, so the field is `_ → JsResult TslValue _` and only a `TslValue`-typed function meets it
 * (T-OUT-11). */
export function errorTypeOf(fn: TsirFunction, fixed: boolean, meetsField = false): ErrorType {
  if (meetsField) return "opaque"
  if (fn.throws === null) return fixed ? "opaque" : "generic"
  return thrownKind(fn.throws)
}

const thrownKind = (type: TsirType): ErrorType => (type.k === "ref" ? { declared: type } : "opaque")

/** Does the constant `id` give a record a function? A record shape is a plain `structure` with no `ε`, so its function field is
 * `_ → JsResult TslValue _` (T-OUT-11). */
function fillsFunctionField(id: string, program: ProgramIndex): boolean {
  const decl = program.declaration(id)
  let found = false
  if (decl?.kind === "constant") {
    walkExpr(decl.node.value, {
      expr: (e) => {
        if ("fields" in e && e.fields.some(({ value }) => mentionsFunction(value.type, program.facts.types))) found = true
      },
    })
  }
  return found
}

/** One error type a constant holds a function at, and which function has it, as a refusal says it. */
interface HeldErrorType {
  readonly by: string
  readonly kind: ErrorType
}

/** The error type of the functions a constant holds, `generic` where it holds none that throws; `mixed`: they have two or more. */
type HeldKind = ErrorType | "mixed"

const kindKey = (kind: HeldKind): string => (typeof kind === "string" ? kind : JSON.stringify(kind.declared))
const joined = (a: HeldKind, b: HeldKind): HeldKind => (a === "generic" ? b : b === "generic" || kindKey(a) === kindKey(b) ? a : "mixed")

/** Of each constant of a program, the error type of the functions that it holds, written in it or named by it, itself or through other
 * constants. What it has by a record field of its own is not in here: a constant that names it does not have that. */
const HELD = new WeakMap<ProgramIndex, ReadonlyMap<string, HeldKind>>()

function heldByConstants(program: ProgramIndex): ReadonlyMap<string, HeldKind> {
  const known = HELD.get(program)
  if (known !== undefined) return known
  const named = (id: string): readonly string[] => program.references(id).filter(({ edge }) => edge === "call" || edge === "value").map(({ target }) => target)
  const found = new Map<string, HeldKind>()
  for (const group of stronglyConnected(program.facts.constants.keys(), named)) {
    let kind: HeldKind = "generic"
    for (const id of group) {
      const constant = program.declaration(id)
      if (constant?.kind === "constant") for (const type of thrownInside(constant.node)) kind = joined(kind, thrownKind(type))
      for (const target of named(id)) {
        const decl = program.declaration(target)
        kind = joined(kind, decl?.kind === "function" ? errorTypeOf(decl.node, program.fixedError(target), program.meetsFunctionField(target)) : (found.get(target) ?? "generic"))
      }
    }
    for (const id of group) found.set(id, kind)
  }
  HELD.set(program, found)
  return found
}

/** The error type of the functions that the constant `id` holds, a record field of its own counted. */
function heldErrorType(id: string, program: ProgramIndex): HeldKind {
  const own = program.meetsFunctionField(id) || fillsFunctionField(id, program) ? "opaque" : "generic"
  return joined(own, heldByConstants(program).get(id) ?? "generic")
}

/** The error types of the functions that the constant `id` holds, each with the first that has it: what a refusal says. It walks all that
 * the constant names, so it is asked only of one that holds two ({@link heldErrorType}). */
function heldErrorTypes(id: string, program: ProgramIndex): readonly HeldErrorType[] {
  const found = new Map<string, HeldErrorType>()
  if (program.meetsFunctionField(id) || fillsFunctionField(id, program)) found.set("opaque", { by: "a record field", kind: "opaque" })
  const add = (by: string, kind: ErrorType): void => {
    const key = typeof kind === "string" ? kind : JSON.stringify(kind.declared)
    if (kind !== "generic" && !found.has(key)) found.set(key, { by, kind })
  }
  const seen = new Set<string>([id])
  const queue = [id]
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const constant = program.declaration(next)
    if (constant?.kind === "constant") for (const type of thrownInside(constant.node)) add("a function in its place", thrownKind(type))
    for (const { edge, target } of program.references(next)) {
      if ((edge !== "call" && edge !== "value") || seen.has(target)) continue
      seen.add(target)
      const decl = program.declaration(target)
      if (decl?.kind === "constant") queue.push(target)
      if (decl?.kind !== "function") continue
      add(`\`${idName(target)}\``, errorTypeOf(decl.node, program.fixedError(target), program.meetsFunctionField(target)))
    }
  }
  return [...found.values()]
}

/** The error type of a declaration of the program: of a function, {@link errorTypeOf}; of a constant, the one of the functions it holds
 * (T-P6-351). A constant that holds functions of two error types has none: `emitConstant` refuses it ({@link mixedErrorTypes}). */
export function errorTypeOfDeclaration(id: string, program: ProgramIndex): ErrorType {
  const fixed = program.fixedError(id)
  const decl = program.declaration(id)
  if (decl?.kind === "function") return errorTypeOf(decl.node, fixed, program.meetsFunctionField(id))
  if (!fixed) return "generic"
  const held = heldErrorType(id, program)
  return held === "generic" || held === "mixed" ? "opaque" : held
}

/** Two error types the constant `id` holds functions at, each with the first that has it; `undefined`: it holds none, or all at one. */
export function mixedErrorTypes(id: string, program: ProgramIndex): readonly HeldErrorType[] | undefined {
  const type = program.facts.constants.get(id)
  if (type === undefined || !(mentionsFunction(type, program.facts.types) || fillsFunctionField(id, program))) return undefined
  return heldErrorType(id, program) === "mixed" ? heldErrorTypes(id, program).slice(0, 2) : undefined
}

/** The Lean text of an error type (`null`: generic). */
export function errorTypeText(kind: ErrorType, program: ProgramIndex, lean: LeanNames): string | null {
  if (kind === "generic") return null
  if (kind === "opaque") return "TsLean.TslValue"
  return typeText(kind.declared, { program: program.facts.types, names: lean })
}

/** The ids of the locals a call of a backward function writes back to anywhere in `fn` (lambdas included): the
 * caller's `let mut`s ({@link DeclarationScope.writtenBack}). */
export function writtenBackOf(fn: TsirFunction, program: ProgramIndex): Set<string> {
  const writtenBack = new Set<string>()
  for (const call of callsOf(fn.body, true)) {
    for (const place of writeBacksOf(call, program)) if (place !== null) writtenBack.add(placeRootId(place))
  }
  return writtenBack
}

const literalCuts = (root: TsirPart, program: ProgramIndex, emit: Emitters): Pick<DeclarationScope, "cutsLists" | "pieces"> => {
  const isTuple = (e: TsirExpr): boolean => baseTypeOf(e.type, program.facts.types).k === "tuple"
  const literals = pieces(root, isTuple)
  return { cutsLists: literalsWeight(root) > WHOLE_WEIGHT, pieces: new Set([...literals, ...crowdedParts(root, isTuple, literals, (text) => emit.elements(text, program))]) }
}

/** The error type of a constant that holds no function: the one its initialiser is run at (`emitConstant`). */
const NO_ERROR = "_root_.Empty"

/** The one constructor of a {@link DeclarationScope} (T-FLOW-37, D-05 Decision 6): every field is derived from the
 * program, the speller and the declaration's names (`names.source` is the function or constant emitted), so no caller
 * can leave one out or set it inconsistently.
 *
 * - A function: its error type (`errorTypeOf` over the program's closure), its mode (`backwardModeOf`: in backward
 *   mode the throw channel carries the mutated parameters' post-state, `E × P`), the locals its backward calls write
 *   back to, its declared thrown type, its result type and its flow sites.
 * - A module constant: `ε` (`Empty` when its type holds no function, T-P6-190), or the error type of the throwing functions it
 *   holds, `TsLean.TslValue` when it meets a function-typed record field (T-OUT-11, T-P6-351); forward; a `void` result (a constant has no enclosing function to `return`
 *   from); its flow sites.
 *
 * It hands out a fresh name only for the clock parameter of a function that reads the clock (T-P6-60); building any other
 * scope does not move the declaration's fresh supply.
 * A function whose mode is refused is the caller's to refuse first (`emitFunction`); here it is read as forward. */
export function declarationScope(names: DeclarationNames, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext, emit: Emitters): DeclarationScope {
  const source = names.source
  if (!("params" in source)) {
    const constant = source as TsirConst
    // Lean binds `ε` where the constant's own type names it. A constant that holds no function has no error type to bind: it
    // is a value, and a function its initialiser holds in place (`[(n) => n].length`) runs at the empty one (T-P6-190).
    const typed = (err: string): string => typeText(constant.type, { program: program.facts.types, names: lean, err })
    const kind = errorTypeOfDeclaration(constant.id as string, program)
    const errName = errorTypeText(kind, program, lean) ?? (typed("ε") === typed(NO_ERROR) ? NO_ERROR : "ε")
    return { program, emit, lean, names, errName, backward: null, writtenBack: new Set(), rebindings: new Map(), thrownType: null, resultType: { k: "void" }, locals: new Map(), flows: constantFlows(constant, flowContext, BUILTIN_FLOW_FACTS), matched: new Map(), unread: new Set(), chosenByStep: new Set(), ...literalCuts(constant.value, program, emit), clock: null, operations: new OperationLog() }
  }
  const fn = source as TsirFunction
  const mode = backwardModeOf(fn)
  const mutated = mode.k === "backward" ? mode.mutated : []
  const rebindings = localBuilderRebindings(fn)
  const writtenBack = writtenBackOf(fn, program)
  for (const rebinding of rebindings.values()) writtenBack.add(rebinding.local)
  const kind = errorTypeOf(fn, program.fixedError(fn.id as string), program.meetsFunctionField(fn.id as string))
  const errorType = errorTypeText(kind, program, lean)
  // Backward mode: the throw channel carries the parameters' post-state, `E × P`, and the result is `R × P`.
  const postType = mutated
    .map((id) => typeText(fn.params.find((p) => String(p.id) === id)!.type, { program: program.facts.types, names: lean, err: errorType ?? "ε" }))
    .map((t) => (/\s/.test(t) ? `(${t})` : t))
    .join(" × ")
  const backward: BackwardState | null = mode.k === "backward" ? { mutated, errBase: errorType ?? "ε", postType, returns: true } : null
  return {
    program,
    emit,
    lean,
    names,
    errName: backward === null ? (errorType ?? "ε") : `(${errorType ?? "ε"} × ${postType})`,
    backward,
    writtenBack,
    rebindings,
    thrownType: typeof kind === "object" ? kind.declared : null,
    resultType: fn.result,
    locals: new Map(),
    flows: functionFlows(fn, flowContext, BUILTIN_FLOW_FACTS),
    matched: new Map(),
    unread: new Set(),
    chosenByStep: new Set(),
    ...literalCuts(fn.body, program, emit),
    clock: program.clockReaders.has(fn.id as string) ? clockScope(names) : null,
    operations: new OperationLog(),
  }
}

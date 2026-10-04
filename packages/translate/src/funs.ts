import type { LeanDoc } from "./leandoc.ts"
import { leanDo, raw } from "./leandoc.ts"
import type { TsirConst, TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { idModule, idName } from "@ts-lean/tsir"
import { emitStmts, unreachableEnd } from "./stmt.ts"
import type { EmitContext, ProgramFacts } from "./expr.ts"
import { emitExpr, tyOf } from "./expr.ts"
import { print } from "./print.ts"
import { mangleIdent } from "./names.ts"
import { leanType } from "./types.ts"
import type { TypeDecls } from "./types.ts"
import { indexOfFacts, indexProgram, programTypes } from "./program.ts"
import type { DeclRefusal, EmitGroup, Linked, ProgramIndex } from "./program.ts"
import { assignedOuterLocals } from "./loops.ts"
import { leanNames, scopeNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { refuse, refusalLine, TranslatorRefusal } from "./refusal.ts"
import type { TranslatorCode } from "./refusal.ts"

/** Function emission (T-P2-06, ADR-EL-007/010).
 *
 * Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the
 * thrown type (`TsLean.TslValue` for an opaque thrown value, the record for a
 * declared one) and a generic `{ε : Type}` when the function never throws.
 * Definitions are emitted callee-first (SCC order). Self- and mutual
 * recursion use `partial_fixpoint` (a `mutual` block ordered by id);
 * there is NO termination synthesis (the two Lean modifiers other emitters
 * append): termination is a separate proof obligation, not a generation-time
 * synthesis (ADR-EL-007: this is the class of legacy-emitter complexity the
 * new pipeline removes). */

export interface FunctionEmission {
  readonly name: string
  /** The `def`/`partial_fixpoint` lines, in placement order. */
  readonly lines: readonly string[]
}

/** The Lean error type of a function: the thrown type when it throws a
 * declared record (`ref`), `TsLean.TslValue` for an opaque thrown value
 * (the front-end could not name it), and `null` — "polymorphic" — when the
 * function never throws: it is emitted generic in `{ε : Type}`, so it
 * composes with every caller's error type (an `Empty` fixed at the
 * definition would not unify with a throwing caller's `ε`). */
export function errorTypeName(fn: TsirFunction, decls?: TypeDecls, throwers?: ReadonlySet<string>, program?: TypeDecls, names?: LeanNames): string | null {
  if (fn.throws === null) return throwers?.has(fn.name) === true ? "TsLean.TslValue" : null
  if (fn.throws.k === "ref") return leanType(fn.throws, { decls, program, names })
  return "TsLean.TslValue"
}

/** The names of `module`'s functions that throw, from the program's throwers (by id). */
const throwerNames = (module: TsirModule, facts: ProgramFacts): ReadonlySet<string> => new Set(module.functions.filter((f) => facts.throwers.has(f.id as string)).map((f) => f.name))

/** The functions that throw, closed over the call graph. The front-end's
 * effect summary is intraprocedural (a caller of a throwing function can
 * still have `throws: null`), so the translator closes it: a function
 * that calls (or reads) a thrower throws too, or its `JsResult ε` would not
 * unify. The closure is the program's (`ProgramIndex.throws`): with the facts
 * of a program it crosses modules (T-P2-55); without, `module` is the
 * program. The result is the module's own function names either way.
 *
 * @deprecated transitional (T-REF-01): a view of `indexProgram(…).throws`; deleted by T-OUT-01. */
export function throwingFunctions(module: TsirModule, program?: ProgramFacts): ReadonlySet<string> {
  return throwerNames(module, program ?? indexProgram([module]).facts)
}

const nameOf = (id: string): string => idName(id)

/** Which functions of the module call (or read) which of the SAME module, by
 * name (a callee of another module is not an edge, T-P2-55).
 *
 * @deprecated transitional (T-REF-01): a view of `indexProgram(…).references`; deleted by T-OUT-01. */
export function callGraph(module: TsirModule): ReadonlyMap<string, readonly string[]> {
  const index = indexProgram([module])
  const own = `v:${module.path}#`
  return new Map(module.functions.map((f) => [f.name, index.references(f.id as string).filter((r) => (r.edge === "call" || r.edge === "value") && r.target.startsWith(own)).map((r) => nameOf(r.target))]))
}

/** The functions grouped into strongly-connected components of the call
 * graph, callees before callers (Lean needs a definition before its uses);
 * ties keep source order, so the order is deterministic. A group with more
 * than one member is a `mutual` block; a singleton may still self-recurse.
 *
 * @deprecated transitional (T-REF-01): a view of `indexProgram(…).emitOrder`; deleted by T-OUT-01. */
export function mutualGroups(module: TsirModule): readonly (readonly string[])[] {
  return indexProgram([module]).emitOrder(module.path).map((group) => group.members.map(nameOf))
}

/** Every declaration the emitter attempted, in order, since the last
 * {@link resetEmissionLog}: the single-emission counter. Test-only: exported
 * from this module, never from the package. */
export const emissionLog: string[] = []
export function resetEmissionLog(): void {
  emissionLog.length = 0
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` clause after the body and no termination evidence. */
export function emitFunction(source: TsirFunction, module: TsirModule, recursive: boolean, ctx: EmitContext): FunctionEmission {
  // Every local is emitted under a name no visible binding shares (T-P0-58).
  emissionLog.push(source.id as string)
  const names = scopeNames(ctx, module)
  const declared = names.forDeclaration(source.id as string)
  const fn = declared.source as TsirFunction
  // The effect summary is the ownership contract the translator consumes
  // (T-P3-08, spec 007 §4): a write into a parameter's value is an update the
  // caller observes in JavaScript, which a forward `def` returning only the
  // result would drop. The backward emission (`backward.ts`, T-P3-05) carries
  // it once the front-end admits such a function (T-P2-31 / T-P0-48 narrow
  // TSL-E313/E314); until then any producer that hands one over gets a loud
  // refusal (`TSL-E501`, and `TSL-E507` for its users), never a silent
  // forward def. (`mutatesCaptures` is not consulted: the front-end sets it
  // for any local reassignment, and R-Capture is enforced at lowering,
  // TSL-E302.)
  if (fn.effects.mutatesParams.length > 0) {
    const writes = fn.effects.mutatesParams.map((p) => `its parameter ${String(p)}`)
    refuse("TSL-E501", `writes ${writes.join(", ")}; the forward emission would drop the update (spec 007 §4, backward functions)`)
  }
  // A parameter the body reassigns (`n = n - 1`) is a JS local: it becomes a
  // `let mut` copy (a Lean parameter is immutable).
  const paramNames = new Set(fn.params.map((p) => declared.local(String(p.id)) || p.name))
  const reassigned = assignedOuterLocals(fn.body).filter((name) => paramNames.has(name))
  const locals = new Map<string, TsirType>()
  const errorType = errorTypeName(fn, ctx.decls, ctx.throwers, programTypes(ctx), names)
  // Invented names avoid every name of the declaration (T-P2-40): `declared.fresh`.
  const thrownType = fn.throws?.k === "ref" && errorType !== "TsLean.TslValue" ? fn.throws : undefined
  const inner: EmitContext = { ...ctx, lean: names, fresh: declared.fresh, locals, resultType: fn.result, errName: errorType ?? "ε", ...(thrownType === undefined ? {} : { thrownType }) }
  const params = fn.params.map((p) => {
    const name = declared.local(String(p.id)) || p.name
    locals.set(String(p.id), p.type)
    return { name, text: `(${mangleIdent(name)} : ${tyOf(p.type, inner)})` }
  })
  const binder = errorType === null ? "{ε : Type} " : ""
  const resultType = tyOf(fn.result, inner)
  const signature = `def ${names.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${errorType ?? "ε"} ${resultType} :=`
  const lines: string[] = [signature.replace(/ +:/, " :")]
  if (fn.body.length === 0) {
    lines.push("  pure ()")
  } else {
    lines.push("  do")
    const body = emitStmts(fn.body, inner)
    const closing = unreachableEnd(fn.body, fn.result)
    const copies = reassigned.map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`)
    for (const line of body.lines.length === 0 ? ["pure ()"] : [...copies, ...body.lines, ...closing]) lines.push(`    ${line}`)
  }
  if (recursive) lines.push("partial_fixpoint")
  return { name: fn.name, lines }
}

/** Lean type text of a TSIR type outside any declaration context. */
export function typeText(type: { readonly k: string; readonly decl?: string }): string {
  return leanType(type as TsirType)
}

/** The pure-vs-monadic emission discipline from T-P2-04 carries: a
 * function whose body needs no `do` bindings emits a pure term. */
export function isPureBody(fn: TsirFunction): boolean {
  return fn.throws === null && fn.effects.throws === false && fn.effects.libEffects.length === 0
}

export type { DeclRefusal } from "./program.ts"

const isRefusal = (x: readonly string[] | DeclRefusal): x is DeclRefusal => !Array.isArray(x)

function attempt(emit: () => readonly string[]): readonly string[] | DeclRefusal {
  try {
    return emit()
  } catch (error) {
    if (error instanceof TranslatorRefusal) return { code: error.code, detail: error.detail }
    throw error
  }
}

/** The emitted lines of every constant and function of one module, or the
 * refusal the emission itself made (by declaration id). Each declaration is
 * attempted exactly ONCE, whatever the other declarations do: a refusal that
 * depends on another declaration (`TSL-E507`, `TSL-E511`) is not decided here
 * but by {@link ProgramIndex.link}, which replaces the text. */
export interface ModuleEmission {
  readonly module: TsirModule
  readonly order: readonly EmitGroup[]
  readonly constants: ReadonlyMap<string, readonly string[] | DeclRefusal>
  readonly functions: ReadonlyMap<string, readonly string[] | DeclRefusal>
}

/** Attempt every declaration of `module` once: its constants in source order,
 * then its functions in emit order (callees first). The order is observable:
 * the module's fresh counter hands out `add_3`, `loop_12`, … in it. */
export function emitDeclarations(module: TsirModule, baseCtx: EmitContext, index: ProgramIndex): ModuleEmission {
  const program = baseCtx.program ?? index.facts
  const ctx: EmitContext = { ...baseCtx, program, throwers: throwerNames(module, program), constants: new Map(module.constants.map((c) => [c.id as string, c.type])) }
  const constants = new Map<string, readonly string[] | DeclRefusal>()
  for (const constant of module.constants) constants.set(constant.id as string, attempt(() => emitConstant(constant, ctx, module)))
  const functions = new Map<string, readonly string[] | DeclRefusal>()
  const byId = new Map(module.functions.map((f) => [f.id as string, f]))
  const order = index.emitOrder(module.path)
  for (const group of order) {
    for (const id of group.members) {
      const fn = byId.get(id)!
      functions.set(id, attempt(() => emitFunction(fn, module, group.recursive, ctx).lines))
    }
  }
  return { module, order, constants, functions }
}

/** The refusals an emission made itself, by declaration id: the input of {@link ProgramIndex.link}. */
export function localRefusals(emission: ModuleEmission): ReadonlyMap<string, DeclRefusal> {
  const out = new Map<string, DeclRefusal>()
  for (const table of [emission.constants, emission.functions]) for (const [id, emitted] of table) if (isRefusal(emitted)) out.set(id, emitted)
  return out
}

/** The emission context of `module`: its own counter, type declarations and
 * function signatures, and what it can see of the program (the facts of a
 * program, or of the module alone). The translator's entry points
 * (`emit.ts`, `oracle.ts`) all emit through it, so they agree on every
 * refusal. */
export function moduleContext(module: TsirModule, lean: LeanNames, program: ProgramFacts = indexProgram([module]).facts): EmitContext {
  // The module's own type declarations, then every other one of the program:
  // a reference to another module's union or record (its constructor, its
  // narrowing, its fields) is emitted from its declaration.
  const own = module.types.map((d) => [d.id as string, d] as const)
  const others = [...program.types].filter(([id]) => idModule(id) !== module.path)
  const decls: TypeDecls = new Map([...own, ...others])
  const fnSigs = new Map(module.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }]))
  return { fresh: lean.moduleFresh(module.path), decls, fnSigs, modulePath: module.path, program, lean }
}

/** Assemble a module's function block (constants, then defs callee-first,
 * mutual blocks grouped and ordered by id; a refused declaration is its
 * refusal line). `refusal` is the program's: a linked refusal replaces what
 * the emission produced. */
export function assembleModule(emission: ModuleEmission, refusal: (id: string) => DeclRefusal | undefined): readonly string[] {
  const { module } = emission
  const lines: string[] = []
  for (const constant of module.constants) {
    const id = constant.id as string
    const c = refusal(id) ?? emission.constants.get(id)!
    lines.push(...(isRefusal(c) ? [refusalLine(c.code, "constant", constant.name, c.detail)] : c))
  }
  const names = new Map(module.functions.map((f) => [f.id as string, f.name]))
  for (const group of emission.order) {
    const kept: (readonly string[])[] = []
    for (const id of group.members) {
      const out = refusal(id) ?? emission.functions.get(id)!
      if (isRefusal(out)) lines.push(refusalLine(out.code, "function", names.get(id)!, out.detail))
      else kept.push(out)
    }
    if (group.members.length > 1 && kept.length > 0) {
      lines.push("mutual")
      for (const out of kept) for (const line of out) lines.push(`  ${line}`)
      lines.push("end")
    } else {
      for (const out of kept) lines.push(...out)
    }
  }
  return lines
}

/** The whole program, emitted ONCE: every declaration attempted a single
 * time, then the refusals closed over the program (`link`). Everything that
 * needs the translator's answer — the Lean text, the source map, the oracle,
 * the census — reads this. */
export interface ProgramEmission {
  readonly index: ProgramIndex
  /** By module path. */
  readonly emissions: ReadonlyMap<string, ModuleEmission>
  readonly linked: Linked
  /** The names every file of the translation is spelled with. */
  readonly lean: LeanNames
}

/** Index `modules` as one program, emit every declaration once, link; all of
 * it spelled under the root namespace `root`. */
export function emitProgram(modules: readonly TsirModule[], root: string, shared?: { readonly index: ProgramIndex; readonly lean: LeanNames }): ProgramEmission {
  resetEmissionLog()
  const index = shared?.index ?? indexProgram(modules)
  const lean = shared?.lean ?? leanNames(index, root)
  const emissions = new Map<string, ModuleEmission>()
  const local = new Map<string, DeclRefusal>()
  for (const module of modules) {
    const emission = emitDeclarations(module, moduleContext(module, lean, index.facts), index)
    emissions.set(module.path, emission)
    for (const [id, refusal] of localRefusals(emission)) local.set(id, refusal)
  }
  return { index, emissions, linked: index.link(local), lean }
}

/** The translator's refusals of a program, by declaration id, and the import
 * cycles they cannot break, with the facts the emission consulted.
 *
 * @deprecated transitional (T-REF-01): a view of {@link emitProgram}; deleted by T-OUT-01. */
export function programFacts(modules: readonly TsirModule[]): ProgramFacts & { readonly refusals: ReadonlyMap<string, DeclRefusal>; readonly cycles: readonly (readonly string[])[] } {
  // The facts and refusals do not depend on the root: the hand-built default emits the same as any.
  const { index, linked } = emitProgram(modules, scopeNames({}).root)
  const refusals = new Map<string, DeclRefusal>()
  for (const m of index.modules) for (const [id, refusal] of refusalsOf(m, linked)) refusals.set(id, refusal)
  return Object.assign(index.facts, { refusals, cycles: linked.typeOnlyCycles })
}

/** The translator's refusals of a module, keyed by TSIR declaration id.
 *
 * @deprecated transitional (T-REF-01): a view of {@link emitDeclarations} and `link`; deleted by T-OUT-01. */
export function moduleRefusals(module: TsirModule, baseCtx: EmitContext): ReadonlyMap<string, DeclRefusal> {
  const { index, whole } = indexOfFacts(module, baseCtx.program)
  const emission = emitDeclarations(module, baseCtx, index)
  return refusalsOf(module, index.link(localRefusals(emission), { closed: whole }))
}

/** The refusals of `module`'s declarations, as plain `{ code, detail }`. */
function refusalsOf(module: TsirModule, linked: Linked): ReadonlyMap<string, DeclRefusal> {
  const out = new Map<string, DeclRefusal>()
  for (const d of [...module.constants, ...module.functions]) {
    const refusal = linked.refusal(d.id as string)
    if (refusal !== undefined) out.set(d.id as string, { code: refusal.code, detail: refusal.detail })
  }
  return out
}

/** Assemble a module's function block, emitted under `baseCtx`: the module
 * is a program of its own unless the context carries the facts of a larger
 * one. */
export function emitFunctions(module: TsirModule, baseCtx: EmitContext): readonly string[] {
  const { index, whole } = indexOfFacts(module, baseCtx.program)
  const emission = emitDeclarations(module, baseCtx, index)
  const linked = index.link(localRefusals(emission), { closed: whole })
  return assembleModule(emission, linked.refusal)
}

/** A module constant: `def NAME : T := <pure term>`; a fallible initialiser
 * (one that needs bindings) is refused. */
function emitConstant(constant: TsirModule["constants"][number], ctx: EmitContext, module: TsirModule): readonly string[] {
  emissionLog.push(constant.id as string)
  const names = scopeNames(ctx, module)
  const declared = names.forDeclaration(constant.id as string)
  const value = (declared.source as TsirConst).value
  const emitted = emitExpr(value, { ...ctx, lean: names, fresh: declared.fresh, locals: new Map() })
  if (emitted.bindings.length > 0) refuse("TSL-E502", "has a fallible initialiser (not a pure term)")
  return [`def ${names.site(constant.id as string)} : ${tyOf(constant.type, { ...ctx, lean: names })} := ${print(emitted.doc)}`]
}

/** Module constants (their `def`s or refusal lines). */
export function emitConstants(module: TsirModule, ctx: EmitContext): readonly string[] {
  return module.constants.map((constant) => {
    const c = attempt(() => emitConstant(constant, ctx, module))
    return isRefusal(c) ? refusalLine(c.code, "constant", constant.name, c.detail) : c.join("\n")
  })
}

/** The module's function block as one LeanDoc. */
export function emitFunctionBlock(module: TsirModule, ctx: EmitContext): LeanDoc {
  return leanDo(emitFunctions(module, ctx).map((l) => raw(l)))
}

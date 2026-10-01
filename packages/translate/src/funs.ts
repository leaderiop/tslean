import type { LeanDoc } from "./leandoc.ts"
import { leanDo, raw } from "./leandoc.ts"
import type { TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emitStmts, unreachableEnd } from "./stmt.ts"
import type { EmitContext, ProgramFacts } from "./expr.ts"
import { emitExpr, tyOf } from "./expr.ts"
import { print } from "./print.ts"
import { leanName, leanType, localName, moduleOfId } from "./types.ts"
import type { TypeDecls } from "./types.ts"
import { assignedOuterLocals } from "./loops.ts"
import { exprWithEmissionNames, withEmissionNames } from "./scoped-names.ts"
import { declLeanName, declarationNames, generatedFor, reservingFresh } from "./fresh-names.ts"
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
export function errorTypeName(fn: TsirFunction, decls?: TypeDecls, throwers?: ReadonlySet<string>, program?: TypeDecls): string | null {
  if (fn.throws === null) return throwers?.has(fn.name) === true ? "TsLean.TslValue" : null
  if (fn.throws.k === "ref") return leanType(fn.throws, { decls, program })
  return "TsLean.TslValue"
}

/** The functions that throw, closed over the call graph. The front-end's
 * effect summary is intraprocedural (a caller of a throwing function can
 * still have `throws: null`), so the emitter closes it: a function
 * that calls a thrower throws too, or its `JsResult ε` would not unify.
 * With the program's facts the closure crosses modules (a caller of another
 * module's thrower throws too, T-P2-55); the result is the module's own
 * function names either way. */
export function throwingFunctions(module: TsirModule, program?: ProgramFacts): ReadonlySet<string> {
  if (program !== undefined) return new Set(module.functions.filter((f) => program.throwers.has(f.id as string)).map((f) => f.name))
  const graph = callGraph(module)
  const throwers = new Set(module.functions.filter((f) => f.throws !== null).map((f) => f.name))
  for (let changed = true; changed; ) {
    changed = false
    for (const [name, callees] of graph) {
      if (!throwers.has(name) && callees.some((c) => throwers.has(c))) {
        throwers.add(name)
        changed = true
      }
    }
  }
  return throwers
}

function throwUnionDecl(_fn: TsirFunction): readonly string[] {
  // No per-function `Thrown_*` inductives: one shared error type per
  // function class keeps calls between corpus functions well-typed.
  return []
}

/** Every module declaration `value` calls or reads, by id (`v:<module>#name`):
 * a `call` callee, and a module function read as a VALUE (`const g = seven`,
 * `run(five)`, emitted `(fun () => seven)` or `seven`), which Lean needs defined
 * first too (reviewer, T-P2-38). A local callee (`l:f`) is a function value
 * bound in the body, never a module declaration (T-P0-54); a bare callee (no
 * `v:`/`l:` prefix, hand-written TSIR only) is a declaration of the module. */
function collectCalleeIds(value: unknown, modulePath: string, out: string[]): void {
  if (value === null || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const item of value) collectCalleeIds(item, modulePath, out)
    return
  }
  const view = value as Record<string, unknown>
  const ref = view.k === "call" ? String(view.callee) : view.k === "var" && String(view.ref).startsWith("v:") ? String(view.ref) : undefined
  if (ref !== undefined && !ref.startsWith("l:")) out.push(ref.startsWith("v:") ? ref : `v:${modulePath}#${ref}`)
  for (const child of Object.values(view)) collectCalleeIds(child, modulePath, out)
}

/** Recursion detection: which functions of the module call (or read) which
 * of the SAME module, by name. A callee of another module is not an edge,
 * even when this module declares a function of the same name (T-P2-55: the
 * name alone conflated `import { twice as aTwice }` with a local `twice`). */
export function callGraph(module: TsirModule): ReadonlyMap<string, readonly string[]> {
  const graph = new Map<string, string[]>()
  const own = `v:${module.path}#`
  for (const fn of module.functions) {
    const ids: string[] = []
    collectCalleeIds(fn.body, module.path, ids)
    graph.set(fn.name, ids.filter((id) => id.startsWith(own)).map((id) => id.slice(own.length)))
  }
  return graph
}

/** The functions grouped into strongly-connected components of the call
 * graph, callees before callers (Lean needs a definition before its uses);
 * ties keep source order, so the order is deterministic. A group with more
 * than one member is a `mutual` block; a singleton may still self-recurse. */
export function mutualGroups(module: TsirModule): readonly (readonly string[])[] {
  const graph = callGraph(module)
  const names = module.functions.map((f) => f.name)
  const known = new Set(names)
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const groups: string[][] = []
  let counter = 0
  const visit = (v: string): void => {
    index.set(v, counter)
    low.set(v, counter)
    counter++
    stack.push(v)
    onStack.add(v)
    for (const w of graph.get(v) ?? []) {
      if (!known.has(w)) continue
      if (!index.has(w)) {
        visit(w)
        low.set(v, Math.min(low.get(v)!, low.get(w)!))
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!))
      }
    }
    if (low.get(v) === index.get(v)) {
      const group: string[] = []
      let w: string
      do {
        w = stack.pop()!
        onStack.delete(w)
        group.push(w)
      } while (w !== v)
      groups.push(group.sort((a, b) => names.indexOf(a) - names.indexOf(b)))
    }
  }
  for (const name of names) if (!index.has(name)) visit(name)
  // Tarjan emits components callee-first already.
  return groups.map((g) => (g.length > 1 ? [...g].sort() : g))
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` clause after the body and no termination evidence. */
export function emitFunction(source: TsirFunction, module: TsirModule, recursive: boolean, ctx: EmitContext): FunctionEmission {
  // Every local is emitted under a name no visible binding shares (T-P0-58).
  const fn = withEmissionNames(source)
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
  const paramNames = new Set(fn.params.map((p) => localName(String(p.id)) || p.name))
  const reassigned = assignedOuterLocals(fn.body).filter((name) => paramNames.has(name))
  const locals = new Map<string, TsirType>()
  const errorType = errorTypeName(fn, ctx.decls, ctx.throwers, ctx.program?.types)
  // Invented names avoid every name of the declaration (T-P2-40).
  const fresh = reservingFresh(ctx.fresh, declarationNames(fn, module), generatedFor(ctx.generated, `f:${fn.name}`))
  const thrownType = fn.throws?.k === "ref" && errorType !== "TsLean.TslValue" ? fn.throws : undefined
  const inner: EmitContext = { ...ctx, fresh, locals, resultType: fn.result, errName: errorType ?? "ε", ...(thrownType === undefined ? {} : { thrownType }) }
  const params = fn.params.map((p) => {
    const name = localName(String(p.id)) || p.name
    locals.set(String(p.id), p.type)
    return { name, text: `(${leanName(name)} : ${tyOf(p.type, inner)})` }
  })
  const binder = errorType === null ? "{ε : Type} " : ""
  const resultType = tyOf(fn.result, inner)
  const signature = `def ${declLeanName(fn.name)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${errorType ?? "ε"} ${resultType} :=`
  const lines: string[] = [...throwUnionDecl(fn), signature.replace(/ +:/, " :")]
  if (fn.body.length === 0) {
    lines.push("  pure ()")
  } else {
    lines.push("  do")
    const body = emitStmts(fn.body, inner)
    const closing = unreachableEnd(fn.body, fn.result)
    const copies = reassigned.map((n) => `let mut ${leanName(n)} := ${leanName(n)}`)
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

/** A declaration the translator refused: the registered code and why. */
export interface DeclRefusal {
  readonly code: TranslatorCode
  readonly detail: string
}

/** The emitted lines of every constant and function of the module, or its
 * refusal. A declaration that USES a refused one (a call, a constant read) is
 * refused too (`TSL-E507`), transitively: its `def` would name a declaration
 * that is not emitted. */
interface ModuleEmission {
  readonly constants: ReadonlyMap<string, readonly string[] | DeclRefusal>
  readonly functions: ReadonlyMap<string, readonly string[] | DeclRefusal>
}

const isRefusal = (x: readonly string[] | DeclRefusal): x is DeclRefusal => !Array.isArray(x)

function attempt(emit: () => readonly string[]): readonly string[] | DeclRefusal {
  try {
    return emit()
  } catch (error) {
    if (error instanceof TranslatorRefusal) return { code: error.code, detail: error.detail }
    throw error
  }
}

/** The same-module declarations `value` uses: callees and constant reads. */
function declUses(value: unknown, module: TsirModule, out: Set<string>): void {
  if (value === null || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const item of value) declUses(item, module, out)
    return
  }
  const view = value as Record<string, unknown>
  const ref = view.k === "call" ? String(view.callee) : view.k === "var" ? String(view.ref) : undefined
  if (ref !== undefined && ref.startsWith(`v:${module.path}#`)) out.add(ref.slice(ref.indexOf("#") + 1))
  else if (ref !== undefined && view.k === "call" && !ref.startsWith("v:")) out.add(localName(ref))
  for (const child of Object.values(view)) declUses(child, module, out)
}

function emitModule(module: TsirModule, baseCtx: EmitContext): { readonly emission: ModuleEmission; readonly ctx: EmitContext } {
  const program = baseCtx.program
  const ctx: EmitContext = { ...baseCtx, throwers: throwingFunctions(module, program), constants: new Map(module.constants.map((c) => [c.id as string, c.type])) }
  // A refusal decided for the whole program (a use of another module's refused
  // declaration, an import cycle; `programFacts`) replaces the emission. Every
  // declaration is still attempted, in the same order, so the names the
  // module's supply hands out do not depend on the other modules.
  const decided = (id: string, emitted: readonly string[] | DeclRefusal): readonly string[] | DeclRefusal => program?.refusals?.get(id) ?? emitted
  const constants = new Map<string, readonly string[] | DeclRefusal>()
  for (const constant of module.constants) constants.set(constant.name, decided(constant.id as string, attempt(() => emitConstant(constant, ctx, module))))
  const functions = new Map<string, readonly string[] | DeclRefusal>()
  const byName = new Map(module.functions.map((f) => [f.name, f]))
  for (const group of mutualGroups(module)) {
    const recursive = group.length > 1 || bodyCallsSelf(byName.get(group[0]!), module)
    for (const name of group) {
      const fn = byName.get(name)!
      functions.set(name, decided(fn.id as string, attempt(() => emitFunction(fn, module, recursive, ctx).lines)))
    }
  }
  // Close over uses: a declaration that uses a refused one is refused.
  const uses = new Map<string, ReadonlySet<string>>()
  for (const constant of module.constants) {
    const out = new Set<string>()
    declUses(constant.value, module, out)
    uses.set(`c:${constant.name}`, out)
  }
  for (const fn of module.functions) {
    const out = new Set<string>()
    declUses(fn.body, module, out)
    uses.set(`f:${fn.name}`, out)
  }
  const refusedOf = (name: string): DeclRefusal | undefined => {
    const c = constants.get(name)
    if (c !== undefined && isRefusal(c)) return c
    const f = functions.get(name)
    return f !== undefined && isRefusal(f) ? f : undefined
  }
  for (let changed = true; changed; ) {
    changed = false
    for (const [key, used] of uses) {
      const table = key.startsWith("c:") ? constants : functions
      const name = key.slice(2)
      const own = table.get(name)
      if (own === undefined || isRefusal(own)) continue
      const culprit = [...used].sort().find((u) => u !== name && refusedOf(u) !== undefined)
      if (culprit === undefined) continue
      const cause = refusedOf(culprit)!
      table.set(name, { code: "TSL-E507", detail: `uses ${culprit}, which the translator refused (${cause.code})` })
      changed = true
    }
  }
  return { emission: { constants, functions }, ctx }
}

/** The emission context of `module`: its own counter, type declarations and
 * function signatures, and (when given) what it can see of the program. The
 * translator's entry points (`emit.ts`, `oracle.ts`, {@link programFacts})
 * all emit through it, so they agree on every refusal. */
export function moduleContext(module: TsirModule, program?: ProgramFacts): EmitContext {
  let counter = 0
  // The module's own type declarations, then every other one of the program:
  // a reference to another module's union or record (its constructor, its
  // narrowing, its fields) is emitted from its declaration.
  const own = module.types.map((d) => [d.id as string, d] as const)
  const others = program === undefined ? [] : [...program.types].filter(([id]) => moduleOfId(id) !== module.path)
  const decls: TypeDecls = new Map([...own, ...others])
  const fnSigs = new Map(module.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }]))
  return { fresh: (base: string) => `${base}_${++counter}`, decls, fnSigs, modulePath: module.path, ...(program === undefined ? {} : { program }) }
}

/** Every declaration id (`v:`/`t:`, any module) `value` — TSIR — refers to:
 * a `var` reference, a `call` callee, a `ref` type, an `object`'s
 * declaration, a union variant's record. Only those fields: a string
 * literal spelled like an id (`"t:x#y"`) is a value, not a reference. */
export function referencedIds(value: unknown, out: Set<string> = new Set()): Set<string> {
  // Every object under `value` — tagged nodes and untagged records alike
  // (`{ name, value }` fields, `{ tag, record }` variants) — is visited by the
  // serializer, so no child is skipped (the T-P0-38 hazard of kind-filtered walks).
  JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return v
    const node = v as Record<string, unknown>
    const add = (id: unknown): void => {
      if (typeof id === "string" && (id.startsWith("v:") || id.startsWith("t:"))) out.add(id)
    }
    if (node.k === "var") add(node.ref)
    if (node.k === "call") add(node.callee)
    if (node.k === "ref" || node.k === "object") add(node.decl)
    if (typeof node.tag === "string" && typeof node.record === "string") add(node.record)
    return v
  })
  return out
}

/** What a module constant or function mentions of the program: the parts the
 * translator emits (a function's parameter types, result, thrown type and
 * body; a constant's type and value), never its own id, span or specs. */
function declarationReferences(decl: TsirModule["functions"][number] | TsirModule["constants"][number]): ReadonlySet<string> {
  const out = new Set<string>()
  if ("body" in decl) {
    for (const p of decl.params) referencedIds(p.type, out)
    referencedIds(decl.result, out)
    referencedIds(decl.throws, out)
    referencedIds(decl.body, out)
  } else {
    referencedIds(decl.type, out)
    referencedIds(decl.value, out)
  }
  out.delete(decl.id as string)
  return out
}

/** What a type declaration mentions of the program (its fields, target,
 * variants), never its own id. */
function typeReferences(decl: TsirTypeDecl): ReadonlySet<string> {
  const out = referencedIds(decl.k === "record" ? decl.fields : decl.k === "alias" ? decl.target : decl.k === "union" ? decl.variants : [])
  out.delete(decl.id as string)
  return out
}

/** The strongly connected components of a directed graph with more than one
 * node (Tarjan), each sorted, in a deterministic order. */
function cyclicComponents(nodes: readonly string[], edges: ReadonlyMap<string, ReadonlySet<string>>): readonly (readonly string[])[] {
  const index = new Map<string, number>()
  const low = new Map<string, number>()
  const onStack = new Set<string>()
  const stack: string[] = []
  const out: string[][] = []
  let counter = 0
  const visit = (v: string): void => {
    index.set(v, counter)
    low.set(v, counter)
    counter++
    stack.push(v)
    onStack.add(v)
    for (const w of [...(edges.get(v) ?? [])].sort()) {
      if (!index.has(w)) {
        visit(w)
        low.set(v, Math.min(low.get(v)!, low.get(w)!))
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!))
    }
    if (low.get(v) === index.get(v)) {
      const group: string[] = []
      let w: string
      do {
        w = stack.pop()!
        onStack.delete(w)
        group.push(w)
      } while (w !== v)
      if (group.length > 1) out.push(group.sort())
    }
  }
  for (const v of [...nodes].sort()) if (!index.has(v)) visit(v)
  return out.sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0))
}

/** A declaration id as a diagnostic names it: `name` in its own module,
 * `name` of `<module>` otherwise. */
const displayDecl = (id: string, from: string): string => {
  const path = moduleOfId(id)
  const name = id.slice(id.indexOf("#") + 1)
  return path === null || path === from ? name : `${name} of ${path}`
}

/** The facts of the whole program the emission of each module consults
 * (T-P2-55): every type declaration, constant type and function signature by
 * id, the throwing functions closed over calls ACROSS modules, and the
 * program-wide refusals —
 *
 *  - every refusal a module's own emission makes (`moduleRefusals`);
 *  - `TSL-E507`, to a fixpoint over the whole program: a declaration that uses
 *    another module's refused declaration, or a declaration the translated
 *    program does not contain, would name a Lean constant that is not there;
 *  - `TSL-E511`: every module constant and function that mentions a
 *    declaration of ANOTHER module of the same import cycle. TypeScript
 *    resolves cyclic imports; a Lean `import` cannot be cyclic, and each
 *    module is one Lean module importing the modules it mentions
 *    (`moduleDependencies`). Every reference between the modules of a cycle is
 *    refused (none is preferred over another), then `TSL-E507` closes over
 *    them again.
 *
 * `cycles` lists the import cycles the refusals cannot break, the ones made
 * by type declarations alone (no declaration refusal exists for a type; the
 * front-end synthesizes each module's types in the module, so it never
 * produces one): the caller refuses the project (`TSL-E511`). */
export function programFacts(modules: readonly TsirModule[]): ProgramFacts & { readonly refusals: ReadonlyMap<string, DeclRefusal>; readonly cycles: readonly (readonly string[])[] } {
  const types: TypeDecls = new Map(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
  const constants = new Map(modules.flatMap((m) => m.constants.map((c) => [c.id as string, c.type] as const)))
  const functions = new Map(modules.flatMap((m) => m.functions.map((f) => [f.id as string, { params: f.params.map((p) => p.type), result: f.result }] as const)))
  // Throwers, closed over calls across modules (by id).
  const callees = new Map<string, readonly string[]>()
  for (const m of modules) {
    for (const f of m.functions) {
      const ids: string[] = []
      collectCalleeIds(f.body, m.path, ids)
      callees.set(f.id as string, ids)
    }
  }
  const throwers = new Set(modules.flatMap((m) => m.functions.filter((f) => f.throws !== null).map((f) => f.id as string)))
  for (let changed = true; changed; ) {
    changed = false
    for (const [id, ids] of callees) {
      if (!throwers.has(id) && ids.some((c) => throwers.has(c))) {
        throwers.add(id)
        changed = true
      }
    }
  }
  const base: ProgramFacts = { types, constants, functions, throwers }

  // Each module's own refusals, under the program's facts.
  const refusals = new Map<string, DeclRefusal>()
  const refs = new Map<string, ReadonlySet<string>>()
  const owner = new Map<string, string>()
  for (const m of modules) {
    for (const [id, r] of moduleRefusals(m, moduleContext(m, base))) refusals.set(id, r)
    for (const d of [...m.constants, ...m.functions]) {
      refs.set(d.id as string, declarationReferences(d))
      owner.set(d.id as string, m.path)
    }
  }
  const typeEdges = new Map<string, Set<string>>()
  for (const m of modules) {
    const out = new Set<string>()
    for (const t of m.types) for (const id of typeReferences(t)) {
      const path = moduleOfId(id)
      if (path !== null && path !== m.path) out.add(path)
    }
    typeEdges.set(m.path, out)
  }

  // Visited in id order, whatever order the modules came in: which refused
  // declaration a refusal names does not depend on it (the determinism gate
  // translates the modules reversed).
  const byId = [...refs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const closeOverUses = (): void => {
    for (let changed = true; changed; ) {
      changed = false
      for (const [id, mentioned] of byId) {
        if (refusals.has(id)) continue
        const from = owner.get(id)!
        const used = [...mentioned].filter((u) => u.startsWith("v:") && u !== id).sort()
        const missing = used.find((u) => !owner.has(u)) ?? [...mentioned].filter((u) => u.startsWith("t:") && !types.has(u)).sort()[0]
        const refused = used.find((u) => refusals.has(u))
        if (missing !== undefined) {
          refusals.set(id, { code: "TSL-E507", detail: `uses ${missing.startsWith("t:") ? "the type " : ""}${displayDecl(missing, from)}, which is not a declaration of the translated program` })
          changed = true
        } else if (refused !== undefined) {
          refusals.set(id, { code: "TSL-E507", detail: `uses ${displayDecl(refused, from)}, which the translator refused (${refusals.get(refused)!.code})` })
          changed = true
        }
      }
    }
  }
  const moduleGraph = (): Map<string, Set<string>> => {
    const edges = new Map<string, Set<string>>(modules.map((m) => [m.path, new Set(typeEdges.get(m.path))]))
    for (const [id, mentioned] of refs) {
      if (refusals.has(id)) continue
      const from = owner.get(id)!
      for (const u of mentioned) {
        const path = moduleOfId(u)
        if (path !== null && path !== from && edges.has(path)) edges.get(from)!.add(path)
      }
    }
    return edges
  }

  closeOverUses()
  for (const cycle of cyclicComponents(modules.map((m) => m.path), moduleGraph())) {
    const members = new Set(cycle)
    const described = `modules ${cycle.join(", ")} import one another, and a Lean import cannot be cyclic`
    for (const [id, mentioned] of byId) {
      const from = owner.get(id)!
      if (refusals.has(id) || !members.has(from)) continue
      const across = [...mentioned].filter((u) => {
        const path = moduleOfId(u)
        return path !== null && path !== from && members.has(path)
      }).sort()
      if (across.length > 0) refusals.set(id, { code: "TSL-E511", detail: `mentions ${displayDecl(across[0]!, from)}: ${described}` })
    }
  }
  closeOverUses()
  const cycles = cyclicComponents(modules.map((m) => m.path), moduleGraph())
  return { ...base, refusals, cycles }
}

/** The translator's refusals of a module, keyed by TSIR declaration id (the
 * oracle and the census consume them; the emitted text carries them as
 * refusal lines). */
export function moduleRefusals(module: TsirModule, baseCtx: EmitContext): ReadonlyMap<string, DeclRefusal> {
  const { emission } = emitModule(module, baseCtx)
  const out = new Map<string, DeclRefusal>()
  for (const constant of module.constants) {
    const c = emission.constants.get(constant.name)
    if (c !== undefined && isRefusal(c)) out.set(constant.id as string, c)
  }
  for (const fn of module.functions) {
    const f = emission.functions.get(fn.name)
    if (f !== undefined && isRefusal(f)) out.set(fn.id as string, f)
  }
  return out
}

/** Assemble a module's function block (constants, then defs callee-first,
 * mutual blocks grouped and ordered by id; a refused declaration is its
 * refusal line). */
export function emitFunctions(module: TsirModule, baseCtx: EmitContext): readonly string[] {
  const { emission } = emitModule(module, baseCtx)
  const lines: string[] = []
  for (const constant of module.constants) {
    const c = emission.constants.get(constant.name)!
    lines.push(...(isRefusal(c) ? [refusalLine(c.code, "constant", constant.name, c.detail)] : c))
  }
  for (const group of mutualGroups(module)) {
    const kept: (readonly string[])[] = []
    for (const name of group) {
      const out = emission.functions.get(name)!
      if (isRefusal(out)) lines.push(refusalLine(out.code, "function", name, out.detail))
      else kept.push(out)
    }
    if (group.length > 1 && kept.length > 0) {
      lines.push("mutual")
      for (const out of kept) for (const line of out) lines.push(`  ${line}`)
      lines.push("end")
    } else {
      for (const out of kept) lines.push(...out)
    }
  }
  return lines
}

/** A module constant: `def NAME : T := <pure term>`; a fallible initialiser
 * (one that needs bindings) is refused. */
function emitConstant(constant: TsirModule["constants"][number], ctx: EmitContext, module?: TsirModule): readonly string[] {
  const value = exprWithEmissionNames(constant.value)
  const fresh = reservingFresh(ctx.fresh, declarationNames(value, module), generatedFor(ctx.generated, `c:${constant.name}`))
  const emitted = emitExpr(value, { ...ctx, fresh, locals: new Map() })
  if (emitted.bindings.length > 0) refuse("TSL-E502", "has a fallible initialiser (not a pure term)")
  return [`def ${declLeanName(constant.name)} : ${tyOf(constant.type, ctx)} := ${print(emitted.doc)}`]
}

/** Module constants (their `def`s or refusal lines). */
export function emitConstants(module: TsirModule, ctx: EmitContext): readonly string[] {
  return module.constants.map((constant) => {
    const c = attempt(() => emitConstant(constant, ctx, module))
    return isRefusal(c) ? refusalLine(c.code, "constant", constant.name, c.detail) : c.join("\n")
  })
}

function bodyCallsSelf(fn: TsirFunction | undefined, module: TsirModule): boolean {
  if (fn === undefined) return false
  const graph = callGraph(module)
  return (graph.get(fn.name) ?? []).includes(fn.name)
}

/** The module's function block as one LeanDoc. */
export function emitFunctionBlock(module: TsirModule, ctx: EmitContext): LeanDoc {
  return leanDo(emitFunctions(module, ctx).map((l) => raw(l)))
}

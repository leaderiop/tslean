import { idName, isPrimitiveType, type SourceSpan, pushAll, typeTable, walkExpr, walkStmts, type DeclId, type ExternalContract, type ExternalPlace, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl, type TsirVisitor, type TypeTable } from "@ts-lean/tsir"
import { builtinCallOf, type FlowSource } from "@ts-lean/tsir/builtins"
import { effectRowContract, PORT_CONTRACT_NOTE, PORT_OPERATION_CONTRACT } from "../registry/effect.ts"
import { freshnessWitness, isFreshStorage, isUniquelyOwned } from "../value-sources.ts"

/** R-External (spec 007 §9, `TSL-E309`; T-P3-10): a value handed to code whose body is not in the program.
 *
 * T-P0-47's receiver-mutation check (`lower/receiver-mutation.ts`, `TSL-E313`) is exact for the ES built-ins
 * the catalogue names: their `writes` fact says which operand they change. Three callees are outside it, and
 * each can write the value it is handed while the emitted Lean, which has no in-place update, keeps the
 * value from before the call (`const box = { v: 1 }; sink(box); return box.v` is 2 in JavaScript when the
 * host's `sink` writes `box.v = 2`, and 1 in the model):
 *
 *  1. an **external**: an `extCall` or `libCall` whose id is no ES built-in of the catalogue
 *     (`builtinCallOf` answers `undefined`): a package export (`x:<pkg>/…`, a `pkg:` model) or a host
 *     global outside ECMA-262 (DOM, Node). It is judged by its contract (`TsirExternal.contract`,
 *     `tsir/0.9`, T-P3-17: copied from its registry entry), place by place ({@link contractedHandOff}); an
 *     `extCall` whose record carries none, and every `libCall` (a `pkg:` model's TSIR node has no external
 *     record), is UNCONTRACTED: every place may be written and retained. The exception is an Effect row
 *     (T-P5-13, `effectRowContract` of `registry/effect.ts`): it captures every place and modifies none, and its
 *     capture is MODELLED (the Effect value it returns holds the operand, in JavaScript and in the Lean
 *     encoding), so a captured operand is accepted whoever else reaches it. A port operation call (T-P6-72,
 *     `pkg:effect/Context#Service.op`) has the port contract (`PORT_OPERATION_CONTRACT`: it modifies and captures
 *     nothing), the ASSUMED contract of the Layer binding (EL-COMP-011 §5), only where the program records that
 *     assumption at the call's own span (the Effect adapter does, at every call handing an operand a slot could be
 *     written in), so it is never silently trusted; a port operation call without the record is uncontracted;
 *  2. a **function value whose body is not in the program**: a `call` whose callee is a parameter (below), a lambda
 *     parameter, a mutable local, a module constant that is not a lambda, or a program function that
 *     writes its own parameters (`mutatesParams`) reached through a value;
 *  3. a built-in that **calls such a function value** for each element (`xs.forEach(f)`, `xs.map(f)`,
 *     `m.forEach(f)`, `xs.reduce(f, acc)`): it hands the callback its elements, the receiver itself (the
 *     third argument of every `Array` iteration callback, `(x, i, arr) => arr.push(1)` is assignable to
 *     `(x: number) => void`) and its other operands.
 *
 * A function value is KNOWN, and not this rule's business, when its body is in the program and the other
 * rules already judge what it does with its arguments: a lambda literal (the lowering refuses a write to
 * its parameters, `TSL-E313` / `TSL-E314`, and its own calls are walked here), a program function with an
 * empty `mutatesParams` (R-UniqueParam, `params.ts`, judges a direct call of one that writes), a module
 * constant or an immutable local bound to a known value, a choice (`c ? f : g`, `f ?? g`) of known values.
 *
 * A function value the program is SUPPLIED is judged by who can call the function it is a parameter of (D-30, T-P6-110;
 * {@link Callers}). Of a function that is not exported and whose every caller the program holds, the arguments of those
 * calls decide: each is known, or not, like any other function value. Of an exported one, the function comes from code
 * outside the program: a parameter, or a function-typed field of one, is admitted under a {@link HandOffReliance}, which
 * the extraction states in the call's `a:function-input.…` entry ("writes nothing it is handed and keeps none of it"),
 * unless a call of the program hands it a writer. Any other value of unknown body (an element, a lambda's parameter, a
 * call's result, a mutable local) is refused.
 *
 * The refusal: an uncontracted case-1 call or a case-2 call is refused when one of its operands can hold a writable value
 * ({@link holdsWritable}: anything but a primitive, an option of one, or a function) and is not uniquely
 * owned (`isUniquelyOwned`, `value-sources.ts`: a fresh allocation holding nothing another name reaches,
 * so no one can observe the callee's write), nor a fresh allocation whose contents cannot hold a writable slot
 * (`[...ys]` over numbers: the callee can write only the allocation). A case-3 call is refused when what the catalogue row says the
 * callback receives (`CallbackFlow.params`: the receiver, its elements, keys or values, an accumulator
 * seeded by an operand) can hold a writable value; the receiver and its contents fresh or not, since the
 * built-in itself reads them again after each callback (`[1, 2].map(f)` with `f` writing `arr[1]` changes
 * the result). A comparator (`sort`: two elements) over primitives, or a callback of a string method, is
 * handed nothing writable.
 *
 * A contracted case-1 call (T-P3-17) is judged at each operand's place (`"receiver"`, or the argument index): a place
 * its contract neither `modifies` nor `captures` is only read, so its operand is accepted whatever it is; a `captures`
 * place is refused like an uncontracted one (the retained value can be written after the call, by code the model does
 * not run), unless the operand is uniquely owned; a `modifies` place too: the write is declared, but the translator
 * does not carry an external's write back to the call site (an external is an opaque Lean constant with no body to
 * return its post-state), so a written operand another name reaches is refused, `TSL-E309`, naming the declared place.
 *
 * `readonly` is not a contract (spec 007 §2: readonly is not frozen), and neither is a declared parameter
 * list: an implementation `(x: unknown, i?: unknown, a?: unknown) => { if (Array.isArray(a)) a.push(1) }`
 * is assignable to `(x: number) => void` and to `(x: readonly number[]) => number` without a cast. A
 * function argument is not a writable operand: a lambda's captures cannot be written by it (R-Capture),
 * and what an external does with the values IT passes to a callback is not observable by the program.
 *
 * Wiring (T-P3-10): `integrate.ts#ownershipFindings` runs this pass with the other ownership rules, so a
 * finding refuses its declaration (`TSL-E309`, `CODES` in `diagnostics.ts`) and, transitively, its users
 * (`TSL-E217`). Tested over extracted programs (`external-and-callback-mutation.test.ts`). */

export interface ExternalHandOffViolation {
  readonly decl: DeclId
  readonly code: "TSL-E309"
  readonly message: string
}

/** Whether a value of this type can hold a slot a callee can write: everything but a primitive, an
 * option of one, a function, and a reference to a declaration whose values are primitives
 * ({@link declHoldsWritable}). A type the table cannot resolve is writable. */
function holdsWritable(type: TsirType | undefined, types: TypeTable): boolean {
  if (type === undefined) return true
  if (isPrimitiveType(type)) return false
  switch (type.k) {
    case "option":
      return holdsWritable(type.some, types)
    case "fn":
      return false
    case "lib":
      // An Effect value is an immutable description of a computation (EL-COMP-011 §2, T-P5-03b): the model holds it as a
      // function of the services record, and it has no slot a callee can write itself. It does RETAIN what its rows
      // captured (`Effect.fail(e)`, `Effect.sync(() => b)`; T-P5-13), and a callee that runs it receives that value, the
      // success or the failure: it holds a writable slot exactly when its success or error channel can (`Effect<A, E, R>`;
      // the requirement `R` is provided by whoever runs it, not carried). `never` has no value at all.
      if (type.model === "pkg:effect/Effect#Effect") return type.args.slice(0, 2).some((channel) => holdsWritable(channel, types))
      return type.model !== "lib:ts/never#type"
    case "ref": {
      const resolved = types.resolve(type)
      if (resolved.k === "type") return holdsWritable(resolved.ty, types)
      return resolved.k !== "decl" || declHoldsWritable(resolved.decl, types)
    }
    default:
      return true
  }
}

/** Whether a value of this declared type can hold a writable slot, by declaration kind: a record or a
 * tagged union holds fields; an enum's values are strings or numbers; a `typeofUnion` (`tsir/0.7`,
 * T-P6-08: `string | number`) holds a value of one of its members, each a primitive or a `ref` to an
 * enum, so it holds a slot only when a member does (none does today). An alias never reaches here:
 * `TypeTable.resolve` follows aliases. */
function declHoldsWritable(decl: TsirTypeDecl, types: TypeTable): boolean {
  switch (decl.k) {
    case "record":
    case "union":
    case "alias":
      return true
    case "enum":
      return false
    case "typeofUnion":
      return decl.members.some((member) => holdsWritable(member, types))
  }
}

const typeOf = (expr: TsirExpr): TsirType | undefined => (expr as { readonly type?: TsirType }).type

/** One declaration's view of its names. */
interface Scope {
  /** The declaration, a function or a module constant: the id of a local or a parameter is unique only inside one. */
  readonly decl: string
  /** The declaration's own function; absent for a module constant, which has no parameter. */
  readonly fn?: TsirFunction
  /** Each `let`: its value when bound once, immutably; `null` when bound more than once or without an initialiser. */
  readonly locals: ReadonlyMap<string, TsirExpr | null>
  /** Every value assigned to a name (`f = g`). */
  readonly assigned: ReadonlyMap<string, readonly TsirExpr[]>
}

function scopeOf(decl: string, root: readonly TsirStmt[] | TsirExpr, fn?: TsirFunction): Scope {
  const locals = new Map<string, TsirExpr | null>()
  const assigned = new Map<string, TsirExpr[]>()
  const stmt = (s: TsirStmt): void => {
    if (s.k === "let") {
      const id = String(s.id)
      locals.set(id, locals.has(id) || s.mutable || s.init === null ? null : s.init)
    } else if (s.k === "assign" && s.target.k === "local") {
      const id = String(s.target.local)
      const values = assigned.get(id)
      if (values === undefined) assigned.set(id, [s.value])
      else values.push(s.value)
    }
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt })
  else walkExpr(root as TsirExpr, { stmt })
  return { decl, ...(fn === undefined ? {} : { fn }), locals, assigned }
}

type CallExpr = Extract<TsirExpr, { readonly k: "call" }>

/** Who can call a program function (D-30): `outside` too, when its module exports it; only the calls the program holds
 * (`shown`); or, for a function its module does not export, also code of the module the program does not hold
 * (`hidden`: a call in a refused declaration, or the function used as a value). */
export type Callers = "outside" | "shown" | "hidden"

/** Who can call `fn`, given the spans ({@link spanKey}) of the calls of it the program holds. */
export type CallersOf = (fn: TsirFunction, calls: ReadonlySet<string>) => Callers

interface ProgramView {
  readonly types: TypeTable
  readonly functions: ReadonlyMap<string, TsirFunction>
  /** Every call of a program function by its name, with the scope the call sits in. */
  readonly callsOf: ReadonlyMap<string, readonly { readonly call: CallExpr; readonly scope: Scope }[]>
  readonly callers: (fn: TsirFunction, calls: ReadonlySet<string>) => Callers
  readonly constants: ReadonlyMap<string, TsirExpr>
  readonly externals: ReadonlyMap<string, string>
  /** The contract of each contracted external, by id (an id names one origin, so every module's record of it agrees). */
  readonly contracts: ReadonlyMap<string, ExternalContract>
  /** The spans ({@link spanKey}) of the port operation calls that carry the port contract's ASSUMED record (T-P6-72). */
  readonly portContracts: ReadonlySet<string>
}

const PORT_OP_MODEL = "pkg:effect/Context#Service.op"

/** A span's identity: the file and the offsets. */
export const spanKey = (span: SourceSpan): string => `${span.file}:${span.start}:${span.end}`

/** The contract of a port operation call (T-P6-72): {@link PORT_OPERATION_CONTRACT} when the program records its
 * ASSUMED port contract at the call's own span (an `external` assumption whose note starts with
 * {@link PORT_CONTRACT_NOTE}, which the Effect adapter writes), so the assumption reaches the register; else none. */
function portOperationContract(expr: TsirExpr, view: ProgramView): ExternalContract | undefined {
  const span = (expr as { readonly span?: SourceSpan }).span
  return span !== undefined && view.portContracts.has(spanKey(span)) ? PORT_OPERATION_CONTRACT : undefined
}

/** Where a function value can come from (D-30): a `body` of the program that writes no parameter, which the other rules
 * judge; `supplied`, from the caller of an exported function; a `writer`, a program function that writes its parameters;
 * `unknown`, anywhere else. */
type Origin = "body" | "supplied" | "writer" | "unknown"

/** What a function value is to R-External: `known` when every value it can be is a body of the program, `supplied` when
 * some come from the caller of an exported function, and else refused: `unknown`, a value nothing is known of included. */
type Standing = "known" | "supplied" | "unknown"

/** One search for the origins of a function value. */
interface Search {
  readonly view: ProgramView
  readonly found: Set<Origin>
  /** The names already followed: a name met again adds no origin of its own. */
  readonly seen: Set<string>
  /** The names still to follow. A function can be handed on through as many calls as the program has. */
  readonly names: { readonly ref: string; readonly scope: Scope; readonly search: Search }[]
  /** Only a writer matters below an exported function's parameter: whatever else reaches it is already supplied. */
  readonly writersOnly: boolean
}

function find(search: Search, origin: Origin): void {
  if (!search.writersOnly || origin === "writer") search.found.add(origin)
}

/** Finds the origins of the values `expr` can be. */
function searchValue(expr: TsirExpr, scope: Scope, search: Search): void {
  switch (expr.k) {
    case "lambda":
      return find(search, "body")
    case "lit":
    case "libConst":
      // A nil has no body to run, and no constant of either kind is a function.
      return
    case "assumeCast":
      return searchValue(expr.arg, scope, search)
    case "cond":
      searchValue(expr.then, scope, search)
      return searchValue(expr.else, scope, search)
    case "logic":
      searchValue(expr.l, scope, search)
      return searchValue(expr.r, scope, search)
    case "var":
      return void search.names.push({ ref: String(expr.ref), scope, search })
    case "field":
      return find(search, isSuppliedRecord(expr.obj, scope, search.view) ? "supplied" : "unknown")
    default:
      return find(search, "unknown")
  }
}

/** Where the constants that only name another one lead from `ref`: a name adds no origin of its own. A chain of them can be as long as the
 * program, and each of them is asked about, so what is found is kept for all on the way. In a ring any of them stands for the others. */
function lastNamed(ref: string, constant: TsirExpr, view: ProgramView): Named {
  let known = LAST_NAMED.get(view)
  if (known === undefined) LAST_NAMED.set(view, (known = new Map()))
  const way = new Set<string>()
  let last: Named = { decl: ref, value: constant }
  while (!way.has(last.decl)) {
    const kept = known.get(last.decl)
    if (kept !== undefined) {
      last = kept
      break
    }
    way.add(last.decl)
    let { value } = last
    while (value.k === "assumeCast") value = value.arg
    const next = value.k === "var" ? String(value.ref) : undefined
    const named = next === undefined || view.functions.has(next) ? undefined : view.constants.get(next)
    if (named === undefined) break
    last = { decl: next!, value: named }
  }
  for (const decl of way) known.set(decl, last)
  return last
}
interface Named {
  readonly decl: string
  readonly value: TsirExpr
}
const LAST_NAMED = new WeakMap<ProgramView, Map<string, Named>>()

function searchName(ref: string, scope: Scope, search: Search): void {
  const { view, seen, writersOnly } = search
  // Two declarations may call a local by one id, and a name followed for writers only is not followed for the rest.
  const key = `${writersOnly} ${ref.startsWith("v:") ? "" : scope.decl} ${ref}`
  if (seen.has(key)) return
  seen.add(key)
  const fn = view.functions.get(ref)
  if (fn !== undefined) return find(search, fn.effects.mutatesParams.length > 0 ? "writer" : "body")
  const constant = view.constants.get(ref)
  if (constant !== undefined) {
    const { decl, value } = lastNamed(ref, constant, view)
    return searchValue(value, scopeOf(decl, value), search)
  }
  const index = scope.fn?.params.findIndex((p) => String(p.id) === ref) ?? -1
  if (scope.fn !== undefined && index >= 0) {
    for (const value of scope.assigned.get(ref) ?? []) searchValue(value, scope, search)
    return searchParam(scope.fn, index, search)
  }
  const init = scope.locals.get(ref)
  if (init === undefined || init === null) find(search, "unknown")
  else searchValue(init, scope, search)
}

/** Finds the origins of what a program function's parameter is handed (D-30): an exported function's is supplied, and a
 * writer the program hands it still counts; another's is what its calls hand it, when the program holds them all. */
function searchParam(fn: TsirFunction, index: number, search: Search): void {
  const calls = search.view.callsOf.get(fn.id) ?? []
  const callers = search.view.callers(fn, new Set(calls.map(({ call }) => spanKey(call.span))))
  if (callers === "hidden") return find(search, "unknown")
  if (callers === "outside") find(search, "supplied")
  const below = callers === "outside" ? { ...search, writersOnly: true } : search
  for (const { call, scope } of calls) {
    const arg = call.args[index]
    // An omitted argument is `undefined`: no function reaches the parameter by this call.
    if (arg !== undefined) searchValue(arg, scope, below)
  }
}

/** Whether `expr` is a record the caller of an exported function supplies: one of its parameters that nothing assigns, an
 * immutable local bound to one, or a field of one. */
function isSuppliedRecord(expr: TsirExpr, scope: Scope, view: ProgramView, seen: Set<string> = new Set()): boolean {
  if (expr.k === "field") return isSuppliedRecord(expr.obj, scope, view, seen)
  if (expr.k === "assumeCast") return isSuppliedRecord(expr.arg, scope, view, seen)
  if (expr.k !== "var") return false
  const ref = String(expr.ref)
  if (seen.has(ref)) return false
  seen.add(ref)
  const fn = scope.fn
  if (fn !== undefined && fn.params.some((p) => String(p.id) === ref)) {
    return !scope.assigned.has(ref) && view.callers(fn, new Set()) === "outside"
  }
  const init = scope.locals.get(ref)
  return init !== undefined && init !== null && isSuppliedRecord(init, scope, view, seen)
}

/** What is known of a function value: `search` finds its origins. */
function standing(view: ProgramView, search: (search: Search) => void): Standing {
  const found = new Set<Origin>()
  const names: Search["names"] = []
  search({ view, found, seen: new Set(), names, writersOnly: false })
  for (const name of names) searchName(name.ref, name.scope, name.search)
  if (found.has("unknown") || found.has("writer")) return "unknown"
  return found.has("supplied") ? "supplied" : found.has("body") ? "known" : "unknown"
}

/** Whether a value of the type can be a function. */
function mayBeCalled(type: TsirType, types: TypeTable): boolean {
  if (type.k === "option") return mayBeCalled(type.some, types)
  if (type.k !== "ref") return type.k === "fn"
  const resolved = types.resolve(type)
  return resolved.k === "type" ? mayBeCalled(resolved.ty, types) : resolved.k !== "decl"
}

/** How an argument place is named in a message. */
const placeLabel = (place: ExternalPlace): string => (place === "receiver" ? "its receiver" : `argument ${place}`)

/** What a contracted external may do with the operand at `place`: `modifies` wins over `captures` (both refuse; the
 * message names the write), and a place in neither list is only read. */
function contractedHandOff(contract: ExternalContract, place: ExternalPlace): "modifies" | "captures" | undefined {
  if (contract.modifies.includes(place)) return "modifies"
  if (contract.captures.includes(place)) return "captures"
  return undefined
}

/** How the callee of an external call is named in a message. */
function externalLabel(expr: Extract<TsirExpr, { k: "extCall" | "libCall" }>, view: ProgramView): string {
  if (expr.k === "libCall") return String(expr.model)
  return view.externals.get(String(expr.ext)) ?? String(expr.ext).replace(/^x:/, "")
}

/** A call that hands a writable value to a function the caller of an export supplies (D-30): the model holds only if that
 * function neither writes nor keeps it. */
export interface HandOffReliance {
  readonly decl: DeclId
  readonly span: SourceSpan
}

/** The callers of a function when nothing but the program is known: what is not exported may be called by code the program
 * does not hold. */
const CALLERS_UNSEEN: CallersOf = (fn) => (fn.exported ? "outside" : "hidden")

/** Every R-External finding of the program, one per (declaration, message), in declaration order. */
export function externalHandOffViolations(program: TsirProgram, callers: CallersOf = CALLERS_UNSEEN): readonly ExternalHandOffViolation[] {
  return externalHandOffs(program, callers).violations
}

/** The R-External findings of the program, and the calls it admits under a reliance (D-30), in declaration order. */
export function externalHandOffs(program: TsirProgram, callers: CallersOf = CALLERS_UNSEEN): { readonly violations: readonly ExternalHandOffViolation[]; readonly reliances: readonly HandOffReliance[] } {
  const functions = new Map<string, TsirFunction>()
  const constants = new Map<string, TsirExpr>()
  const externals = new Map<string, string>()
  const contracts = new Map<string, ExternalContract>()
  const portContracts = new Set<string>()
  const decls: TsirTypeDecl[] = []
  for (const module of program.modules) {
    pushAll(decls, module.types)
    for (const fn of module.functions) functions.set(fn.id, fn)
    for (const constant of module.constants) constants.set(constant.id, constant.value)
    for (const external of module.externals) {
      const origin = external.origin
      externals.set(external.id, origin.k === "package" ? `${origin.module}#${origin.export}` : origin.k === "lib" ? origin.name : String(external.id))
      if (external.contract !== undefined) contracts.set(external.id, external.contract)
    }
    for (const assumption of module.assumptions) {
      if (assumption.k === "external" && assumption.note.startsWith(PORT_CONTRACT_NOTE)) portContracts.add(spanKey(assumption.span))
    }
  }
  const scopes = new Map<string, Scope>()
  const callsOf = new Map<string, { readonly call: CallExpr; readonly scope: Scope }[]>()
  const enter = (decl: DeclId, scope: Scope, walk: (visitor: TsirVisitor) => void): void => {
    scopes.set(decl, scope)
    walk({
      expr: (e) => {
        if (e.k !== "call" || !functions.has(String(e.callee))) return
        const calls = callsOf.get(String(e.callee))
        if (calls === undefined) callsOf.set(String(e.callee), [{ call: e, scope }])
        else calls.push({ call: e, scope })
      },
    })
  }
  for (const module of program.modules) {
    for (const fn of module.functions) enter(fn.id, scopeOf(fn.id, fn.body, fn), (visitor) => walkStmts(fn.body, visitor))
    for (const constant of module.constants) enter(constant.id, scopeOf(constant.id, constant.value), (visitor) => walkExpr(constant.value, visitor))
  }
  const view: ProgramView = { types: typeTable(decls), functions, callsOf, callers, constants, externals, contracts, portContracts }
  const out: ExternalHandOffViolation[] = []
  const reliances: HandOffReliance[] = []

  const scan = (decl: DeclId, name: string, root: readonly TsirStmt[] | TsirExpr, params: ReadonlySet<string>): void => {
    const scope = scopes.get(decl) as Scope
    const messages = new Set<string>()
    // A fresh allocation whose elements, keys or values cannot hold a writable slot (`[...ys]` and the rest pack of `f(...ys)`
    // over numbers) is safe although it holds what another name reaches: the callee can write only the allocation itself,
    // which no other name holds. `isUniquelyOwned` follows the values, not their types, so it refuses those.
    const handedOff = (operand: TsirExpr): string | undefined =>
      holdsWritable(typeOf(operand), view.types) && !isUniquelyOwned(operand) && !(isFreshStorage(operand) && !contentsWritable(typeOf(operand), view.types))
        ? (freshnessWitness(operand, params) ?? "a fresh value that holds a value another name reaches")
        : undefined
    const visit = (expr: TsirExpr): void => {
      if (expr.k === "extCall" || expr.k === "libCall") {
        const builtin = builtinCallOf(expr)
        if (builtin === undefined) {
          // Case 1: an external, judged by its contract place by place; without one, every place may be written. An Effect
          // row (T-P5-13) is a `libCall` with a contract, `EFFECT_ROWS` in `registry/effect.ts`: its captures are MODELLED. A
          // port operation (T-P6-72) has the port contract where the program records it as an assumption, else none.
          const row = expr.k === "libCall" ? effectRowContract(String(expr.model)) : undefined
          const contract = expr.k === "extCall" ? view.contracts.get(String(expr.ext)) : expr.model === PORT_OP_MODEL ? portOperationContract(expr, view) : row
          const receiver = (expr as { readonly receiver?: TsirExpr | null }).receiver
          const operands: ReadonlyArray<readonly [ExternalPlace, TsirExpr]> = [
            ...(receiver === undefined || receiver === null ? [] : [["receiver", receiver] as const]),
            ...expr.args.map((arg, index) => [index, arg] as const),
          ]
          for (const [place, operand] of operands) {
            const clause = contract === undefined ? "uncontracted" : contractedHandOff(contract, place)
            if (clause === undefined) continue
            // An Effect row retains a captured operand in the Effect value it returns, and the model holds that value too
            // (EL-COMP-011 §10): no code outside the model keeps it. A later write to the operand is a write to a value
            // another name holds, which the program's own write rules judge (spec 007 §3, §4a: an external's argument
            // escapes); an uncontracted callee the Effect value is handed to is judged by its channels ({@link holdsWritable}).
            if (clause === "captures" && row !== undefined) continue
            const what = handedOff(operand)
            if (what === undefined) continue
            const label = externalLabel(expr, view)
            messages.add(
              clause === "uncontracted"
                ? `${name} hands ${what} to the external \`${label}\`, whose contract declares no \`modifies\` clause: a write by the external would not reach the model (spec 007 R-External)`
                : clause === "modifies"
                ? `${name} hands ${what} to the external \`${label}\`, whose contract declares that it modifies ${placeLabel(place)}: the model does not carry an external's write back to the call site (spec 007 R-External)`
                : `${name} hands ${what} to the external \`${label}\`, whose contract declares that it captures ${placeLabel(place)}: a later write to the retained value would not reach the model (spec 007 R-External)`,
            )
          }
          return
        }
        // Case 3: a built-in that calls an unknown function value with what its catalogue row says the
        // callback receives (`CallbackFlow.params`).
        const receiver = (expr as { readonly receiver?: TsirExpr | null }).receiver ?? undefined
        const slots = new Set(builtin.row.facts.callbacks.map((callback) => callback.arg))
        // The collection whose elements, keys or values the callback receives: the receiver, or for a static
        // (`Array.from(xs, f)`, `Map.groupBy(xs, f)`) the first operand that is no callback.
        const collection = receiver ?? expr.args.find((_, i) => !slots.has(i))
        for (const callback of builtin.row.facts.callbacks) {
          const value = expr.args[callback.arg]
          // JavaScript throws before it calls anything that is no function (`xs.map(text)`, where a comment silences the error).
          if (value === undefined || !mayBeCalled(value.type, view.types)) continue
          const known = standing(view, (search) => searchValue(value, scope, search))
          if (known === "known") continue
          const handed = callback.params
            .map((source) => handedToCallback(source, receiver, collection, expr.args.filter((_, i) => !slots.has(i)), view.types))
            .find((what) => what !== undefined)
          if (handed === undefined) continue
          if (known === "supplied") {
            reliances.push({ decl, span: expr.span })
            continue
          }
          const label = `${builtin.ref.spelledOwner}${builtin.ref.placement === "instance" ? "#" : "."}${builtin.ref.member}`
          const what = handed.k === "itself" ? (freshnessWitness(handed.of, params) ?? "a fresh value") : `the ${handed.k} of ${freshnessWitness(handed.of, params) ?? "a fresh value"}`
          messages.add(
            `${name} passes ${calleeLabel(value, params)} to \`${label}\`, which calls it with ${what}; the function's body is not in the program, so a write by it would not reach the model (spec 007 R-External)`,
          )
        }
        return
      }
      if (expr.k === "call") {
        // Case 2: a call of a function value whose body is not in the program. A direct call of a declaration
        // (`v:`) is not one: a program function's call sites are R-UniqueParam's (`params.ts`), and a
        // declaration that is no longer in the program was refused, so its caller is `TSL-E217`.
        const callee = String(expr.callee)
        if (callee.startsWith("v:") && !view.constants.has(callee)) return
        const known = standing(view, (search) => searchName(callee, scope, search))
        if (known === "known") return
        if (known === "supplied") {
          if (expr.args.some((operand) => handedOff(operand) !== undefined)) reliances.push({ decl, span: expr.span })
          return
        }
        for (const operand of expr.args) {
          const what = handedOff(operand)
          if (what !== undefined) {
            messages.add(`${name} hands ${what} to the function value \`${idName(String(expr.callee))}\`, whose body is not in the program: a write by it would not reach the model (spec 007 R-External)`)
          }
        }
      }
    }
    if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { expr: visit })
    else walkExpr(root as TsirExpr, { expr: visit })
    for (const message of messages) out.push({ decl, code: "TSL-E309", message })
  }

  for (const module of program.modules) {
    for (const fn of module.functions) scan(fn.id, fn.name, fn.body, new Set(fn.params.map((p) => String(p.id))))
    for (const constant of module.constants) scan(constant.id, constant.name, constant.value, new Set())
  }
  return { violations: out, reliances }
}

/** What a built-in hands its callback for one parameter source of its catalogue row, when that can hold a
 * writable slot: the operand itself (`receiver`; an `accumulator` seeded by an operand) or its contents
 * (`element`, `key`, `value`, and an `accumulator` seeded by an element). Freshness does not matter: the
 * built-in reads the receiver and its contents again after each callback (and every catalogue row with an
 * `accumulator` also hands the receiver). `index` is a number; no catalogue row hands a callback a `result`
 * source today, and one that did would be judged writable. */
function handedToCallback(
  source: FlowSource,
  receiver: TsirExpr | undefined,
  collection: TsirExpr | undefined,
  others: readonly TsirExpr[],
  types: TypeTable,
): { readonly k: "itself" | "elements"; readonly of: TsirExpr } | undefined {
  switch (source) {
    case "index":
      return undefined
    case "receiver":
      // Every catalogue row whose callback receives its receiver is an `Array`, typed-array, `Map` or `Set` member.
      return receiver !== undefined ? { k: "itself", of: receiver } : undefined
    case "element":
    case "key":
    case "value":
      return collection !== undefined && contentsWritable(typeOf(collection), types) ? { k: "elements", of: collection } : undefined
    case "accumulator": {
      const seed = others.find((operand) => operand !== collection && holdsWritable(typeOf(operand), types))
      if (seed !== undefined) return { k: "itself", of: seed }
      return collection !== undefined && contentsWritable(typeOf(collection), types) ? { k: "elements", of: collection } : undefined
    }
    default:
      return collection !== undefined ? { k: "itself", of: collection } : receiver !== undefined ? { k: "itself", of: receiver } : undefined
  }
}

/** Whether the elements, keys or values of a collection of this type can hold a writable slot. A string
 * iterates strings; a type whose contents this does not know is judged writable. */
function contentsWritable(type: TsirType | undefined, types: TypeTable): boolean {
  if (type === undefined) return true
  switch (type.k) {
    case "str":
    case "lit":
      return false
    case "array":
    case "set":
      return holdsWritable(type.elem, types)
    case "tuple":
      return type.elems.some((elem) => holdsWritable(elem, types))
    case "map":
      return holdsWritable(type.key, types) || holdsWritable(type.value, types)
    case "option":
      return contentsWritable(type.some, types)
    case "ref": {
      const resolved = types.resolve(type)
      return resolved.k === "type" ? contentsWritable(resolved.ty, types) : true
    }
    default:
      return true
  }
}

/** How a function value handed to a built-in is named in a message. */
function calleeLabel(expr: TsirExpr, params: ReadonlySet<string>): string {
  if (expr.k !== "var") return "a function value"
  const ref = String(expr.ref)
  if (ref.startsWith("v:")) return `the function value \`${idName(ref)}\``
  return params.has(ref) ? `the parameter \`${idName(ref)}\`` : `the function value \`${idName(ref)}\``
}

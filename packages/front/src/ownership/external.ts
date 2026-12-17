import { idName, isPrimitiveType, type SourceSpan, pushAll, typeTable, walkExpr, walkStmts, type DeclId, type ExternalContract, type ExternalPlace, type TsirExpr, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl, type TypeTable } from "@ts-lean/tsir"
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
 *  2. a **function value whose body is not in the program**: a `call` whose callee is a parameter, a lambda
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
 * constant or an immutable local bound to a known value.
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

/** One declaration's view: which locals are bound once, immutably, and to what. */
function immutableBindings(root: readonly TsirStmt[] | TsirExpr): ReadonlyMap<string, TsirExpr | null> {
  // `null`: bound more than once (or without an initialiser), never known.
  const bound = new Map<string, TsirExpr | null>()
  const stmt = (s: TsirStmt): void => {
    if (s.k !== "let") return
    const id = String(s.id)
    bound.set(id, bound.has(id) || s.mutable || s.init === null ? null : s.init)
  }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt })
  else walkExpr(root as TsirExpr, { stmt })
  return bound
}

interface ProgramView {
  readonly types: TypeTable
  readonly functions: ReadonlyMap<string, { readonly mutatesParams: readonly string[] }>
  readonly constants: ReadonlyMap<string, TsirExpr>
  readonly externals: ReadonlyMap<string, string>
  /** The contract of each contracted external, by id (an id names one origin, so every module's record of it agrees). */
  readonly contracts: ReadonlyMap<string, ExternalContract>
  /** The spans ({@link spanKey}) of the port operation calls that carry the port contract's ASSUMED record (T-P6-72). */
  readonly portContracts: ReadonlySet<string>
}

const PORT_OP_MODEL = "pkg:effect/Context#Service.op"

/** A span's identity: the file and the offsets. */
const spanKey = (span: SourceSpan): string => `${span.file}:${span.start}:${span.end}`

/** The contract of a port operation call (T-P6-72): {@link PORT_OPERATION_CONTRACT} when the program records its
 * ASSUMED port contract at the call's own span (an `external` assumption whose note starts with
 * {@link PORT_CONTRACT_NOTE}, which the Effect adapter writes), so the assumption reaches the register; else none. */
function portOperationContract(expr: TsirExpr, view: ProgramView): ExternalContract | undefined {
  const span = (expr as { readonly span?: SourceSpan }).span
  return span !== undefined && view.portContracts.has(spanKey(span)) ? PORT_OPERATION_CONTRACT : undefined
}

/** Whether `expr`, a function value, has a body in the program that the other rules judge. */
function isKnownFunctionValue(expr: TsirExpr, locals: ReadonlyMap<string, TsirExpr | null>, view: ProgramView, seen: Set<string> = new Set()): boolean {
  if (expr.k === "lambda") return true
  if (expr.k !== "var") return false
  return isKnownCallee(String(expr.ref), locals, view, seen)
}

function isKnownCallee(ref: string, locals: ReadonlyMap<string, TsirExpr | null>, view: ProgramView, seen: Set<string>): boolean {
  if (seen.has(ref)) return false
  seen.add(ref)
  const fn = view.functions.get(ref)
  if (fn !== undefined) return fn.mutatesParams.length === 0
  const constant = view.constants.get(ref)
  if (constant !== undefined) return isKnownFunctionValue(constant, new Map(), view, seen)
  const init = locals.get(ref)
  return init !== undefined && init !== null && isKnownFunctionValue(init, locals, view, seen)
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

/** Every R-External finding of the program, one per (declaration, message), in declaration order. */
export function externalHandOffViolations(program: TsirProgram): readonly ExternalHandOffViolation[] {
  const functions = new Map<string, { readonly mutatesParams: readonly string[] }>()
  const constants = new Map<string, TsirExpr>()
  const externals = new Map<string, string>()
  const contracts = new Map<string, ExternalContract>()
  const portContracts = new Set<string>()
  const decls: TsirTypeDecl[] = []
  for (const module of program.modules) {
    pushAll(decls, module.types)
    for (const fn of module.functions) functions.set(fn.id, { mutatesParams: fn.effects.mutatesParams })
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
  const view: ProgramView = { types: typeTable(decls), functions, constants, externals, contracts, portContracts }
  const out: ExternalHandOffViolation[] = []

  const scan = (decl: DeclId, name: string, root: readonly TsirStmt[] | TsirExpr, params: ReadonlySet<string>): void => {
    const locals = immutableBindings(root)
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
          if (value === undefined || isKnownFunctionValue(value, locals, view)) continue
          const handed = callback.params
            .map((source) => handedToCallback(source, receiver, collection, expr.args.filter((_, i) => !slots.has(i)), view.types))
            .find((what) => what !== undefined)
          if (handed === undefined) continue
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
        if (callee.startsWith("v:") ? !view.constants.has(callee) || isKnownCallee(callee, locals, view, new Set()) : isKnownCallee(callee, locals, view, new Set())) return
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
  return out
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

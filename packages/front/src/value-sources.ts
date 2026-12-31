import { pushAll } from "@ts-lean/tsir"
import { exprParts, idName, isPrimitiveType, type ArrayItem, type LocalId, type ObjectSource, type TsirExpr, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf, builtinRow, isDateValueType, type BuiltinRef } from "@ts-lean/tsir/builtins"

/** Value sources (D-09 "SRC: value sources", T-SRC-03).
 *
 * The one module that answers, for a TSIR expression, how its VALUE relates to
 * the values of its operands: which children the result IS, which it is a PART
 * of, which it is a live VIEW of, which fresh storage HOLDS, and whether it
 * allocates. The ownership analyses (`effects.ts`, `ownership/local.ts`, and, as
 * T-SRC-04 and T-FLOW-10 migrate them, the freshness predicates and
 * `flowExact`) read these answers instead of each re-deciding "which operand
 * does this value come from". An intentional difference between two analyses is
 * a named property of a source (`retyped`, `view`, `is`), not an accidental
 * `case` list.
 *
 * Exactness stops at a cast; aliasing and freshness look through it. That is why
 * `assumeCast` is `is(arg, retyped: true)`: `identitySources` honours
 * `acrossRetyping: false`, while `isFreshStorage` and `valueRoots` do not stop. */
export type ValueSource =
  | { readonly k: "is"; readonly of: TsirExpr; readonly retyped: boolean } // cond arms, logic operands; assumeCast (retyped: true); valueOf / returns-operand mutators (retyped: false)
  | { readonly k: "part"; readonly of: TsirExpr } // field/index reads; a non-fresh library or user call result may be part of any operand
  | { readonly k: "view"; readonly of: TsirExpr } // live values/keys/entries iterator: shares the operand's storage
  | { readonly k: "held"; readonly of: TsirExpr } // fresh storage holding the operand's value
  | { readonly k: "local"; readonly local: LocalId } // leaf: a local's value
  | { readonly k: "captured"; readonly local: LocalId } // a lambda's capture
  | { readonly k: "opaque" } // unknown origin

export interface ValueShape {
  /** The static type is primitive (`PRIMITIVE_KINDS`): carries no reference, `sources` is empty. */
  readonly primitive: boolean
  /** This node itself creates new top-level storage. */
  readonly allocates: boolean
  readonly sources: readonly ValueSource[]
}

// --- the one reader of built-in result facts ---------------------------------

/** How the result of a built-in call relates to its operands. */
type ResultRelation =
  | { readonly k: "fresh"; readonly holds: boolean } // allocates its result (a constructor, a member returning a new container); `holds`: it may hold its operands

  | { readonly k: "operand"; readonly operand: TsirExpr } // returns one of its operands itself (`arr.sort()`, `o.valueOf()`)
  | { readonly k: "view"; readonly receiver: TsirExpr } // a live iterator over the receiver's storage
  | { readonly k: "other" } // a result that may be, or be part of, any operand

/** The calls that make a match array, or give `null` (T-P6-356, ECMA-262 §22.2.7.2 step 22, §22.2.6.8 step 6.e): a new array of texts at each call. It is
 * said of the form and not of the member: `s.match(o)` gives what the `Symbol.match` of another object returns. */
const MATCH_FORMS: ReadonlySet<string | null> = new Set(["String.match:regexp", "RegExp.exec"])

/** The ONLY place in this module that reads built-in facts: the catalogue row's `result`
 * relation (`@ts-lean/tsir/builtins`, T-BLT-02). `part`, `value` and `opaque` are all "may be, or
 * be part of, any operand" here (a sound over-approximation: loud, never silent). */
function resultRelation(expr: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>): ResultRelation {
  const call = builtinCallOf(expr)
  if (call === undefined) return { k: "other" }
  if (expr.k === "libCall" && MATCH_FORMS.has(expr.form)) return { k: "fresh", holds: false }
  const result = call.row.facts.result
  const receiver = expr.receiver ?? undefined
  switch (result.k) {
    case "fresh":
      return { k: "fresh", holds: !isDateConstructor(call.ref) }
    case "view":
      return receiver === undefined ? { k: "other" } : { k: "view", receiver }
    case "operand": {
      const operand = result.operand === "receiver" ? receiver : expr.args[0]
      return operand === undefined ? { k: "other" } : { k: "operand", operand }
    }
    default:
      return { k: "other" }
  }
}

/** `new Date(…)` (T-P6-75, spec 007 §1): a `Date` is a record of one slot, its [[DateValue]], a Number (ECMA-262
 * §21.4.2.1: step 4.a READS a `Date` argument's slot, steps 4.b-c compute a time value; nothing else is stored), so the new
 * object holds no reference to any operand. `new Date(x)` of a `Date` `x` is fresh storage holding nothing: uniquely owned. */
const isDateConstructor = (ref: BuiltinRef): boolean => ref.owner === "Date" && ref.member === "constructor" && ref.placement === "constructor"

/** A call of an ES built-in that writes one of its operands in place (`xs.push(x)`,
 * `Object.assign(t, s)`, `m.set(k, v)`): the catalogue row's `writes` fact, with the operand
 * expression it writes. Every analysis that attributes a mutation to a value reads it from here, so a
 * static's operand is always `args[0]`, never its (absent) receiver. A member of an owner the
 * catalogue does not list is judged by name (`builtinRow`'s conservative row): never assumed harmless. */
export interface WriteCall {
  readonly ref: BuiltinRef
  readonly returnsOperand: boolean
  /** Writes one value into several slots of its operand (`fill`, `copyWithin`). */
  readonly duplicatesSlots: boolean
  /** The call INVOKES a function value the IR does not carry (`f.call(…)`, `Reflect.apply`). */
  readonly indirect: boolean
  /** Which operand it writes. */
  readonly target: "receiver" | "arg0"
  /** The written operand's expression, or `null` when the call carries none (a receiver the lowering did not keep). */
  readonly operand: TsirExpr | null
}

export function writeCallOf(expr: TsirExpr): WriteCall | undefined {
  const call = builtinCallOf(expr)
  const writes = call?.row.facts.writes
  if (call === undefined || writes === undefined || writes === null) return undefined
  return {
    ref: call.ref,
    returnsOperand: writes.returnsOperand,
    duplicatesSlots: writes.duplicatesSlots,
    indirect: call.row.facts.indirect,
    target: writes.operand,
    operand: call.written ?? null,
  }
}

// --- the one-level shape ------------------------------------------------------

const isPrimitive = (expr: TsirExpr): boolean => isPrimitiveType(expr.type)

/** The non-primitive operand expressions of `expr`, as `exprParts` lists them
 * (statement blocks of a lambda body excluded), minus `except`. */
function operands(expr: TsirExpr, except?: TsirExpr): TsirExpr[] {
  const out: TsirExpr[] = []
  for (const part of exprParts(expr)) {
    if (Array.isArray(part)) continue
    const child = part as TsirExpr
    if (child !== except && !isPrimitive(child)) out.push(child)
  }
  return out
}

/** The values an object-source list stores. A `when` test is read, not stored
 * (`...(opts ? a : b)` tests `opts`' truthiness and copies one of the branches), so it
 * is not one of the merge's values (T-SRC-04 narrowed it: before, the test was counted
 * as held, as the old shared-contents predicate did). */
function sourceValues(list: readonly ObjectSource[], out: TsirExpr[]): void {
  for (const source of list) {
    if (source.k === "props") for (const field of source.fields) out.push(field.value)
    else if (source.k === "spread") out.push(source.value)
    else {
      sourceValues(source.then, out)
      sourceValues(source.else, out)
    }
  }
}

const itemValues = (items: readonly ArrayItem[]): TsirExpr[] => items.map((item) => item.value)

const held = (children: readonly TsirExpr[]): ValueSource[] => children.filter((child) => !isPrimitive(child)).map((of) => ({ k: "held", of }))
const part = (children: readonly TsirExpr[]): ValueSource[] => children.filter((child) => !isPrimitive(child)).map((of) => ({ k: "part", of }))

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: value sources reached an unhandled node ${JSON.stringify(value)}`)
}

/** A fresh container built by a callback (`xs.map(f)`, `Array.from(xs, f)`, `xs.flatMap(f)`) holds what
 * the callback RETURNS. A callback value does not say what it returns (a closure's captures are its only
 * sources; the module constants and calls in its body are not), so a callback with a non-primitive result
 * makes the container hold a value of unknown origin. A callback returning a primitive stores nothing. */
function callbackResults(expr: TsirExpr): ValueSource[] {
  const returnsReference = exprParts(expr).some((part) => {
    if (Array.isArray(part)) return false
    const type = (part as TsirExpr).type
    return type.k === "fn" && !isPrimitiveType(type.result)
  })
  return returnsReference ? [{ k: "opaque" }] : []
}

/** The user functions whose call result is fresh storage holding nothing another name reaches (T-P6-75, spec 007
 * §1 *Fresh result*): a program-wide fact (`freshResults`, `ownership/local.ts`), keyed by the callee's declaration id.
 * {@link NO_FRESH_RESULTS}, the default of every predicate below, reads every user call result as a value of unknown
 * origin; a `ReadonlySet<DeclId>` is one. */
export interface FreshResults {
  readonly has: (callee: string) => boolean
}

/** No user call has a fresh result: the conservative reading (spec 007 §1 before T-P6-75). */
export const NO_FRESH_RESULTS: FreshResults = { has: () => false }

/** How the value of `expr` relates to the values of its direct operands: one
 * level, exhaustive over `TsirExpr["k"]` (a new kind is a compile error here). A call of a user function `fresh`
 * names allocates its result and holds nothing (its every return is uniquely owned). */
export function valueShape(expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): ValueShape {
  if (isPrimitive(expr)) return { primitive: true, allocates: false, sources: [] }
  const shape = (allocates: boolean, sources: readonly ValueSource[]): ValueShape => ({ primitive: false, allocates, sources })
  switch (expr.k) {
    case "lit":
    case "num":
    case "strConcat":
    case "eq":
    case "rel":
    case "not":
    case "typeTest":
      return shape(false, [])
    case "libConst":
      return shape(false, [{ k: "opaque" }])
    case "var": {
      const ref = String(expr.ref)
      if (ref.startsWith("l:")) return shape(false, [{ k: "local", local: ref as LocalId }])
      // A module-level value: a function is not storage; anything else is shared.
      return shape(false, expr.type.k === "fn" ? [] : [{ k: "opaque" }])
    }
    case "field":
      return shape(false, part([expr.obj]))
    case "index":
      return shape(false, part([expr.arr]))
    case "call":
      // T-P6-75: the callee allocates what it returns and keeps no reference to it (`freshResults`); the arguments
      // still escape into the call as the callee's retention says (`ownership/local.ts`), but the result holds none.
      if (fresh.has(String(expr.callee))) return shape(true, [])
      return shape(false, [...part(expr.args), { k: "opaque" }])
    case "yieldStar":
      return shape(false, [...part([expr.arg]), { k: "opaque" }])
    case "logic":
      return shape(false, [{ k: "is", of: expr.l, retyped: false }, { k: "is", of: expr.r, retyped: false }])
    case "cond":
      return shape(false, [{ k: "is", of: expr.then, retyped: false }, { k: "is", of: expr.else, retyped: false }])
    case "assumeCast":
      return shape(false, [{ k: "is", of: expr.arg, retyped: true }])
    case "object":
      return shape(true, held(expr.fields.map((field) => field.value)))
    case "spreadUpdate":
      return shape(true, held([expr.base, ...expr.fields.map((field) => field.value)]))
    case "spreadMerge": {
      const values: TsirExpr[] = []
      sourceValues(expr.sources, values)
      return shape(true, held(values))
    }
    case "array":
      return shape(true, held(itemValues(expr.items)))
    case "lambda":
      return shape(true, expr.captures.map((local) => ({ k: "captured", local })))
    case "libCall":
    case "extCall": {
      const relation = resultRelation(expr)
      switch (relation.k) {
        case "fresh":
          return shape(true, relation.holds ? [...held(operands(expr)), ...callbackResults(expr)] : [])
        case "operand":
          return shape(false, [{ k: "is", of: relation.operand, retyped: false }, ...part(operands(expr, relation.operand))])
        case "view":
          return shape(false, [{ k: "view", of: relation.receiver }, ...part(operands(expr, relation.receiver))])
        case "other":
          return shape(false, [...part(operands(expr)), { k: "opaque" }])
        default:
          return assertNever(relation)
      }
    }
    default:
      return assertNever(expr)
  }
}

// --- transitive roots ----------------------------------------------------------

/** The locals a value can come from, by how it relates to them (transitive):
 * `same` the value IS the root's value (`b`, `c ? b : d`); `part` a part reached
 * from the root (`b.items`, `b.items[0]`, `f(b)`); `view` a live view of its
 * storage (`b.values()`); `held` fresh storage that CONTAINS a reference reached
 * from the root (`{ inner: b }`, `[b]`, `{ ...b }`, a closure capturing `b`).
 * `opaque`: the value may also come from somewhere the function cannot see (a
 * call result, a module constant, a `yield*`). */
export interface ValueRoots {
  readonly same: ReadonlySet<LocalId>
  readonly part: ReadonlySet<LocalId>
  readonly view: ReadonlySet<LocalId>
  readonly held: ReadonlySet<LocalId>
  readonly opaque: boolean
}

type MutableRoots = { same: Set<LocalId>; part: Set<LocalId>; view: Set<LocalId>; held: Set<LocalId>; opaque: boolean }

const emptyRoots = (): MutableRoots => ({ same: new Set(), part: new Set(), view: new Set(), held: new Set(), opaque: false })

/** Every local a value reaches, whatever the class. */
export const everyRoot = (roots: ValueRoots): Set<LocalId> => new Set([...roots.same, ...roots.part, ...roots.view, ...roots.held])

/** The roots of the value of `expr`, folding {@link valueShape} transitively. */
export function valueRoots(expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): ValueRoots {
  const out = emptyRoots()
  for (const source of valueShape(expr, fresh).sources) {
    switch (source.k) {
      case "local":
        out.same.add(source.local)
        break
      case "captured":
        out.held.add(source.local)
        break
      case "opaque":
        out.opaque = true
        break
      case "is": {
        const child = valueRoots(source.of, fresh)
        for (const root of child.same) out.same.add(root)
        for (const root of child.part) out.part.add(root)
        for (const root of child.view) out.view.add(root)
        for (const root of child.held) out.held.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "part": {
        const child = valueRoots(source.of, fresh)
        for (const root of everyRoot(child)) out.part.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "view": {
        const child = valueRoots(source.of, fresh)
        for (const root of everyRoot(child)) out.view.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "held": {
        const child = valueRoots(source.of, fresh)
        for (const root of everyRoot(child)) out.held.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      default:
        assertNever(source)
    }
  }
  return out
}

// --- freshness and identity ----------------------------------------------------

const isSource = (source: ValueSource): source is Extract<ValueSource, { readonly k: "is" }> => source.k === "is"

/** The value is storage nothing else references: the node allocates it, or it IS
 * (through `is` sources, casts included) fresh storage. A `part` source of a
 * returns-operand call (`[…].sort(cmp)`'s comparator) does not make the returned
 * operand any less fresh. */
export function isFreshStorage(expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): boolean {
  const shape = valueShape(expr, fresh)
  if (shape.allocates) return true
  const identical = shape.sources.filter(isSource)
  return identical.length > 0 && identical.every((source) => isFreshStorage(source.of, fresh))
}

/** `Object.assign` stores values into its operand and changes no attribute of it. */
const storesValues = (write: WriteCall): boolean => write.ref.owner === "Object" && write.ref.member === "assign"

/** `Object.freeze`, `seal` and `preventExtensions`: the call takes away the right to extend its operand, or to write its
 * properties (ECMA-262 §7.3.14 SetIntegrityLevel, §10.1.4 [[PreventExtensions]]), and returns it. Read from the catalogue:
 * the statics that return the operand they write, less `Object.assign` and the ones the realm refuses (`Object.defineProperty`,
 * `Object.setPrototypeOf`), so a new one is taken to restrict until someone says otherwise. Each succeeds on an object it, or
 * another of them, has already restricted, so its own operand need not be writable. */
export const restrictsItsOperand = (write: WriteCall): boolean =>
  write.target === "arg0" && write.returnsOperand && !storesValues(write) && builtinRow(write.ref).facts.realm !== "refused"

/** A value whose updates write an internal slot ([[MapData]], [[SetData]], [[DateValue]]), never a property: an integrity
 * level says nothing about the slot, so `Object.freeze(new Map()).set(k, v)` completes. A plain object carried as a
 * `map` (`Record<string, V>`) keeps its entries in properties. */
const updatesASlot = (type: TsirType): boolean => (type.k === "map" && type.plain !== true) || type.k === "set" || isDateValueType(type)

/** Whether the storage `write` returns can still be extended and written wherever its operand could. A method of the value
 * itself (`xs.sort()`, `m.set(k, v)`) and `Object.assign` store values and change no attribute; an integrity level leaves
 * a slot alone; every other static that returns its operand (`Object.defineProperty`, `Object.setPrototypeOf`) may make a
 * property read-only or take the methods away. */
const keepsWritable = (write: WriteCall): boolean =>
  write.target === "receiver" ||
  storesValues(write) ||
  (restrictsItsOperand(write) && write.operand !== null && updatesASlot(write.operand.type))

/** Whether what `restricting` ({@link returnedLocal}) restricts can still be written: a `Map`, a `Set` or a `Date`, no array or record. */
export const leavesWritable = (restricting: readonly TsirExpr[]): boolean => restricting.map(writeCallOf).every((write) => write !== undefined && keepsWritable(write))

/** Fresh storage the program can still extend and write (T-P6-294): the node allocates it, or it IS (through `is` sources)
 * such storage and no call on the way restricted it. Freshness alone says that no other name sees a write, not that the
 * write succeeds: `Object.seal([1])` is fresh, and `push` on it throws a `TypeError` where the emitted update completes.
 * `writable` names the user calls whose result is such storage (`writableResults`, `ownership/local.ts`). */
export function isWritableStorage(expr: TsirExpr, writable: FreshResults = NO_FRESH_RESULTS): boolean {
  const shape = valueShape(expr, writable)
  if (shape.allocates) return true
  const write = writeCallOf(expr)
  if (write !== undefined && !keepsWritable(write)) return false
  const identical = shape.sources.filter(isSource)
  return identical.length > 0 && identical.every((source) => isWritableStorage(source.of, writable))
}

/** The local a `return` of `value` moves out of its frame, and the calls on the way that restrict it (T-P6-299): `x` itself, a cast
 * of it, `Object.freeze(x)`, `Object.seal(x)` or `Object.preventExtensions(x)`, and any of these around another. Each is the
 * value of `x`, and no statement of the frame runs after it but those of a `finally`. */
export function returnedLocal(value: TsirExpr): { readonly local: LocalId; readonly restricting: readonly TsirExpr[] } | undefined {
  if (value.k === "var") return String(value.ref).startsWith("l:") ? { local: value.ref as LocalId, restricting: [] } : undefined
  if (value.k === "assumeCast") return returnedLocal(value.arg)
  const write = writeCallOf(value)
  if (write === undefined || write.operand === null || !restrictsItsOperand(write)) return undefined
  const moved = returnedLocal(write.operand)
  return moved === undefined ? undefined : { local: moved.local, restricting: [value, ...moved.restricting] }
}

/** Fresh storage that holds no value another name can reach: no local held (a
 * fresh literal around a shared value is not uniquely owned, 55baac12), no value of
 * unknown origin, and no local reached through a `part` source. The last is what the
 * other operands of a returns-operand mutator are (`new Map().set(k, a)`, `[].fill(a)`):
 * the call stores them into the fresh operand, so the container now holds `a`. A
 * `part` root of a fresh value is therefore a held value, never a harmless one. */
export function isUniquelyOwned(expr: TsirExpr, fresh: FreshResults = NO_FRESH_RESULTS): boolean {
  if (!isFreshStorage(expr, fresh)) return false
  const roots = valueRoots(expr, fresh)
  return roots.held.size === 0 && roots.part.size === 0 && roots.view.size === 0 && !roots.opaque
}

/** Why `expr` is not fresh storage: a one-line human reason naming the source that makes it
 * so (`the local \`xs\``, `the result of a call`), or `undefined` when it is fresh. The
 * reason follows the `is` sources (a conditional, a cast, a returned operand) down to the
 * first value that is not fresh. `params` are the ids of the function's parameters; they
 * only sharpen the wording of a local. */
export function freshnessWitness(expr: TsirExpr, params: ReadonlySet<string> = new Set()): string | undefined {
  if (isFreshStorage(expr)) return undefined
  const stale = valueShape(expr).sources.filter(isSource).find((source) => !isFreshStorage(source.of))
  if (stale !== undefined) return freshnessWitness(stale.of, params)
  return describeValue(expr, params)
}

/** A value that is not an allocation, described by where it comes from. */
function describeValue(expr: TsirExpr, params: ReadonlySet<string>): string {
  switch (expr.k) {
    case "var": {
      const ref = String(expr.ref)
      const name = idName(ref)
      if (ref.startsWith("v:")) return `the module constant \`${name}\``
      return params.has(ref) ? `the parameter \`${name}\`` : `the local \`${name}\``
    }
    case "field":
      return `the field \`${expr.name}\` of ${describeValue(expr.obj, params)}`
    case "index":
      return `an element of ${describeValue(expr.arr, params)}`
    case "call":
      return "the result of a call"
    case "libCall":
    case "extCall":
      return "the result of a call"
    case "libConst":
      return "a library constant"
    default:
      return "a value that is not fresh storage"
  }
}

/** The leaf expressions whose value `expr` evaluates to, following `is` sources
 * (`c ? a : b` is `a` or `b`). Stops at a retyped source (the cast itself is the
 * leaf: exactness does not look through it) unless `acrossRetyping`. */
export function identitySources(expr: TsirExpr, options: { readonly acrossRetyping: boolean }): readonly TsirExpr[] {
  const identical = valueShape(expr).sources.filter(isSource)
  if (identical.length === 0) return [expr]
  if (!options.acrossRetyping && identical.some((source) => source.retyped)) return [expr]
  const leaves: TsirExpr[] = []
  for (const source of identical) pushAll(leaves, identitySources(source.of, options))
  return leaves
}

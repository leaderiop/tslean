import { exprParts, isPrimitiveType, type ArrayItem, type LocalId, type ObjectSource, type TsirExpr } from "@ts-lean/tsir"
import { builtinCallOf, type BuiltinRef } from "@ts-lean/tsir/builtins"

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
  | { readonly k: "fresh" } // allocates its result (a constructor, a member returning a new container)
  | { readonly k: "operand"; readonly operand: TsirExpr } // returns one of its operands itself (`arr.sort()`, `o.valueOf()`)
  | { readonly k: "view"; readonly receiver: TsirExpr } // a live iterator over the receiver's storage
  | { readonly k: "other" } // a result that may be, or be part of, any operand

/** The ONLY place in this module that reads built-in facts: the catalogue row's `result`
 * relation (`@ts-lean/tsir/builtins`, T-BLT-02). `part`, `value` and `opaque` are all "may be, or
 * be part of, any operand" here: narrowing `part` to its receiver is T-SRC-04's, with probes. */
function resultRelation(expr: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>): ResultRelation {
  const call = builtinCallOf(expr)
  if (call === undefined) return { k: "other" }
  const result = call.row.facts.result
  const receiver = expr.receiver ?? undefined
  switch (result.k) {
    case "fresh":
      return { k: "fresh" }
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

/** The values an object-source list stores. A `when` test is counted too: it is
 * read, not stored, but the pre-T-SRC-03 analyses counted it (`holdsSharedValue`,
 * `valueFlow`), so it stays a held operand until T-SRC-04 probes narrowing it. */
function sourceValues(list: readonly ObjectSource[], out: TsirExpr[]): void {
  for (const source of list) {
    if (source.k === "props") for (const field of source.fields) out.push(field.value)
    else if (source.k === "spread") out.push(source.value)
    else {
      out.push(source.test)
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

/** How the value of `expr` relates to the values of its direct operands: one
 * level, exhaustive over `TsirExpr["k"]` (a new kind is a compile error here). */
export function valueShape(expr: TsirExpr): ValueShape {
  if (isPrimitive(expr)) return { primitive: true, allocates: false, sources: [] }
  const shape = (allocates: boolean, sources: readonly ValueSource[]): ValueShape => ({ primitive: false, allocates, sources })
  switch (expr.k) {
    case "lit":
    case "num":
    case "strConcat":
    case "eq":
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
          return shape(true, held(operands(expr)))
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

const everyRoot = (roots: ValueRoots): Set<LocalId> => new Set([...roots.same, ...roots.part, ...roots.view, ...roots.held])

/** The roots of the value of `expr`, folding {@link valueShape} transitively. */
export function valueRoots(expr: TsirExpr): ValueRoots {
  const out = emptyRoots()
  for (const source of valueShape(expr).sources) {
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
        const child = valueRoots(source.of)
        for (const root of child.same) out.same.add(root)
        for (const root of child.part) out.part.add(root)
        for (const root of child.view) out.view.add(root)
        for (const root of child.held) out.held.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "part": {
        const child = valueRoots(source.of)
        for (const root of everyRoot(child)) out.part.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "view": {
        const child = valueRoots(source.of)
        for (const root of everyRoot(child)) out.view.add(root)
        if (child.opaque) out.opaque = true
        break
      }
      case "held": {
        const child = valueRoots(source.of)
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
export function isFreshStorage(expr: TsirExpr): boolean {
  const shape = valueShape(expr)
  if (shape.allocates) return true
  const identical = shape.sources.filter(isSource)
  return identical.length > 0 && identical.every((source) => isFreshStorage(source.of))
}

/** Fresh storage that holds no value another name can reach: no local held (a
 * fresh literal around a shared value is not uniquely owned, 55baac12) and no
 * value of unknown origin. */
export function isUniquelyOwned(expr: TsirExpr): boolean {
  if (!isFreshStorage(expr)) return false
  const roots = valueRoots(expr)
  return roots.held.size === 0 && !roots.opaque
}

/** The leaf expressions whose value `expr` evaluates to, following `is` sources
 * (`c ? a : b` is `a` or `b`). Stops at a retyped source (the cast itself is the
 * leaf: exactness does not look through it) unless `acrossRetyping`. */
export function identitySources(expr: TsirExpr, options: { readonly acrossRetyping: boolean }): readonly TsirExpr[] {
  const identical = valueShape(expr).sources.filter(isSource)
  if (identical.length === 0) return [expr]
  if (!options.acrossRetyping && identical.some((source) => source.retyped)) return [expr]
  const leaves: TsirExpr[] = []
  for (const source of identical) leaves.push(...identitySources(source.of, options))
  return leaves
}

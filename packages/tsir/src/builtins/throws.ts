import { PRIMITIVE_KINDS } from "../decls.ts"
import type { TsirExpr, TsirType } from "../schema.ts"
import { builtinCallOf, GREATEST_TEXT_LENGTH, type BuiltinError, type ThrowArgKind, type ThrowCondition } from "./catalogue.ts"
import { libCallThrows, type TypeResolver } from "./forms.ts"
import { isRegExpValueType } from "./regex.ts"

/** What a library call can throw by itself (T-P6-322): the one reading of the catalogue's `throws` facts. The thrown types
 * and the catch policy (`TSL-E240`, `TSL-E239`), the effect summary and the throw-path rule (`TSL-E307`) all ask here, so
 * the three agree. What a callback throws is not here: it is counted where the callback is written or named. */

type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

export interface ThrowContext {
  readonly types: TypeResolver
  /** Whether the storage `call` writes is known to take the write: no `Object.freeze` or `seal` can have reached it. Asked only
   * of a call that writes. */
  readonly writable: (call: TsirExpr) => boolean
  /** The expression that gave a `const` its value, for a use of its name. `undefined` for any other name: a parameter, a `let`
   * that may be written, a name bound by a pattern. */
  readonly initialiser: (use: Extract<TsirExpr, { readonly k: "var" }>) => TsirExpr | undefined
}

/** The errors `call` can throw by itself, in the order of its row; `"anything"` for one the catalogue does not name. A
 * modelled call is judged by its form, any other by its row, and an id that is no ES built-in can throw anything. */
export function builtinCallThrows(call: LibraryCall, context: ThrowContext): readonly (BuiltinError | "anything")[] {
  if (call.k === "libCall") {
    const error = libCallThrows(call)
    return error === null ? [] : [error === "unknown" ? "anything" : error]
  }
  const rule = builtinCallOf(call)?.row.facts.throws
  if (rule === undefined || rule.k === "always") return ["anything"]
  if (rule.k === "never") return []
  return [...new Set(rule.cases.filter((c) => !c.unless.some((condition) => holds(condition, call, context))).map((c) => c.error))]
}

const typeOf = (expr: TsirExpr | undefined, types: TypeResolver): TsirType | undefined => (expr === undefined ? undefined : types.resolve(expr.type))

interface Known {
  readonly value: unknown
}

/** The value the program computes for `expr`, where it is written: a literal, its negation, `undefined`, or a `const` that is
 * initialised with one. A cast is transparent (`2 as const` is 2). A type is no evidence: `dyn() as 2`, a predicate
 * `n is 2` and a parameter `d: 2` give the type `2` to any number, and nothing tests it. */
function known(expr: TsirExpr, context: ThrowContext, seen: ReadonlySet<TsirExpr> = new Set()): Known | undefined {
  switch (expr.k) {
    case "lit":
      return { value: expr.value }
    case "libConst":
      return expr.model === "lib:es/undefined#value" ? { value: undefined } : undefined
    case "num": {
      const operand = expr.op === "neg" && expr.args[0] !== undefined ? known(expr.args[0], context, seen) : undefined
      return typeof operand?.value === "number" ? { value: -operand.value } : undefined
    }
    case "assumeCast":
      return known(expr.arg, context, seen)
    case "var": {
      const init = context.initialiser(expr)
      // Two modules that import each other can initialise two constants with each other.
      return init === undefined || seen.has(init) ? undefined : known(init, context, new Set([...seen, init]))
    }
    default:
      return undefined
  }
}

/** The value of argument `i`: `undefined` where there is none, as JavaScript passes it. */
const argument = (args: readonly TsirExpr[], i: number, context: ThrowContext): Known | undefined => (args[i] === undefined ? { value: undefined } : known(args[i], context))

/** ToIntegerOrInfinity of a number (ECMA-262 §7.1.5): the fraction is cut off, and NaN is 0. */
const toInteger = (value: number): number => (Number.isNaN(value) ? 0 : Math.trunc(value))

/** Whether converting a value of `type` to a text or a number runs no user code: a primitive, an option of one, or a list of
 * such (its `toString` is `join`). */
function isPrimitiveThrough(type: TsirType | undefined, types: TypeResolver): boolean {
  if (type === undefined) return false
  const resolved = types.resolve(type)
  switch (resolved.k) {
    case "option":
      return isPrimitiveThrough(resolved.some, types)
    case "array":
      return isPrimitiveThrough(resolved.elem, types)
    case "tuple":
      return resolved.elems.every((elem) => isPrimitiveThrough(elem, types))
    default:
      return PRIMITIVE_KINDS.has(resolved.k)
  }
}

function isOfKind(arg: TsirExpr, kind: ThrowArgKind, types: TypeResolver): boolean {
  const type = types.resolve(arg.type)
  switch (kind) {
    case "primitive":
      return PRIMITIVE_KINDS.has(type.k) || (type.k === "option" && PRIMITIVE_KINDS.has(types.resolve(type.some).k))
    case "regexp":
      return isRegExpValueType(type)
    case "function":
      return type.k === "fn"
    case "map":
      return type.k === "map" && type.plain !== true
    case "set":
      return type.k === "set"
    case "array":
      return type.k === "array" || type.k === "tuple"
    case "record":
      return (type.k === "map" && type.plain === true) || (type.k === "ref" && types.declares?.(type) === true)
    case "iterable":
      if (type.k === "str" || (type.k === "lit" && typeof type.value === "string")) return true
      return isOfKind(arg, "array", types) || isOfKind(arg, "map", types) || isOfKind(arg, "set", types) || builtinCallOf(arg)?.row.facts.result.k === "view"
    default:
      return assertNever(kind)
  }
}

function holds(condition: ThrowCondition, call: Extract<LibraryCall, { readonly k: "extCall" }>, context: ThrowContext): boolean {
  const { args } = call
  const { types } = context
  switch (condition.k) {
    case "argsAtMost":
      return args.slice(condition.n).every((arg) => {
        const given = known(arg, context)
        return given !== undefined && given.value === undefined
      })
    case "argsAtLeast":
      return args.length >= condition.n
    case "integerArg": {
      const inRange = (given: Known | undefined): boolean => {
        if (given === undefined) return false
        const { value } = given
        if (value === undefined) return condition.whole !== true
        if (typeof value !== "number" || (condition.whole === true && !Number.isInteger(value))) return false
        const integer = toInteger(value)
        return integer >= condition.min && integer <= condition.max
      }
      return condition.arg === "every" ? args.every((arg) => inRange(known(arg, context))) : inRange(argument(args, condition.arg, context))
    }
    case "textArg": {
      const given = argument(args, condition.arg, context)
      return given !== undefined && (given.value === undefined || condition.values.some((value) => value === given.value))
    }
    case "textFits": {
      const count = argument(args, 0, context)?.value
      if (typeof count !== "number") return true
      // What is written as often as `count` says: the receiver, or one unit of the filler.
      const text = condition.by === "padding" ? argument(args, 1, context)?.value : call.receiver === undefined ? undefined : known(call.receiver, context)?.value
      const unit = typeof text !== "string" ? 1 : condition.by === "padding" ? Math.min(text.length, 1) : text.length
      return unit === 0 || toInteger(count) * unit <= GREATEST_TEXT_LENGTH
    }
    case "argOf": {
      const arg = args[condition.arg]
      return arg !== undefined && condition.kinds.some((kind) => isOfKind(arg, kind, types))
    }
    case "argsPrimitive":
      return args.slice(condition.from).every((arg) => isPrimitiveThrough(arg.type, types))
    case "elementsPrimitive": {
      const receiver = typeOf(call.receiver, types)
      const list = receiver?.k === "option" ? types.resolve(receiver.some) : receiver
      return (list?.k === "array" || list?.k === "tuple") && isPrimitiveThrough(list, types)
    }
    case "writable":
      return builtinCallOf(call)?.row.facts.writes === null || context.writable(call)
    default:
      return assertNever(condition)
  }
}

function assertNever(value: never): never {
  throw new Error(`ts-lean internal error: unhandled throw condition ${JSON.stringify(value)}`)
}

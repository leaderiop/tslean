import type { BuiltinError } from "./catalogue.ts"
import { builtinRow } from "./catalogue.ts"
import { builtinRef } from "./ref.ts"
import { unaliased } from "../decls.ts"
import type { DeclTable } from "../decls.ts"
import type { TsirExpr, TsirType } from "../schema.ts"

/** Every call form of the catalogue, as data: `libCall.form` (`tsir/0.3`) is one of these or `null`. */
export const FORM_IDS = [
  "Array.map",
  "Array.map:idx",
  "Array.filter",
  "Array.filter:idx",
  "Array.find",
  "Array.find:idx",
  "Array.some",
  "Array.some:idx",
  "Array.every",
  "Array.every:idx",
  "Array.reduce",
  "Array.reduce:idx",
  "Array.flat",
  "Array.slice",
  "Array.concat",
  "Array.includes:num",
  "Array.indexOf:num",
  "Array.sort:default",
  "Array.sort:cmp",
  "Array.isArray",
  "String.split",
  "Math.max",
  "Math.min",
  "Math.floor",
  "Math.ceil",
  "Math.trunc",
  "Math.round",
  "Math.abs",
  "Math.sign",
  "Math.pow",
  "Set.has",
  "Map.new",
  "Map.new:copy",
  "Map.new:entries",
  "Set.new",
  "Set.new:array",
  "Set.new:copy",
] as const

export type FormId = (typeof FORM_IDS)[number]

export interface CallForm {
  readonly id: FormId
  readonly args: { readonly min: number; readonly max: number }
  readonly callback?: { readonly arg: number; readonly params: number; readonly indexAt?: number; readonly predicate?: boolean }
  readonly accepts: (call: FormCall, types: TypeResolver) => string | undefined
  readonly throws?: BuiltinError
}
export interface FormCall {
  readonly receiver: TsirType | null
  readonly args: readonly TsirType[]
  readonly result: TsirType
}
export interface TypeResolver {
  /** Follows alias refs to their target; a ref the table does not know, and a record, union or enum
   * declaration, resolve to themselves. */
  readonly resolve: (type: TsirType) => TsirType
  /** Whether a `ref` names a record, union or enum declaration (never `undefined`), as opposed to an alias or
   * an unknown id. Absent: every unresolved ref is taken to be unknown, conservatively. */
  readonly declares?: (type: TsirType) => boolean
}
export interface CallShapeFacts {
  readonly callbacks: ReadonlyMap<number, { readonly params: number; readonly rest: boolean } | "no-single-signature">
}

const isNumType = (type: TsirType): boolean => type.k === "num" || (type.k === "lit" && typeof type.value === "number")

function mayHoldUndefined(type: TsirType, types: TypeResolver, seen: ReadonlySet<TsirType> = new Set()): boolean {
  switch (type.k) {
    case "undef":
    case "void":
    case "opaque":
    case "lib":
      return true
    case "option":
      return type.none !== "null"
    case "ref": {
      if (seen.has(type)) return true
      if (types.declares?.(type) === true) return false
      const resolved = types.resolve(type)
      return resolved === type ? true : mayHoldUndefined(resolved, types, new Set([...seen, type]))
    }
    default:
      return false
  }
}

/** The callback arity the facade forms model (T-P2-30): the value (and,
 * `reduce`, the accumulator) and optionally the index. `facts`, when given,
 * is the checker's own signature shape (arity including optional parameters,
 * and the rest-parameter bit), which a lowered `TsirType["k"] === "fn"` alone
 * cannot distinguish; when absent (the translator's checker-less
 * re-derivation, `libCallThrows`), the arity check is skipped — the front end
 * has already refused every shape it does not model before any TSIR exists. */
function callbackShapeRejection(member: string, callback: TsirType | undefined, expected: number, arg: number, facts: CallShapeFacts | undefined): string | undefined {
  if (callback === undefined || callback.k !== "fn") return `the \`${member}\` callback is not a function value`
  const shape = facts?.callbacks.get(arg)
  if (shape === undefined) return undefined
  if (shape === "no-single-signature") return `the \`${member}\` callback has no single call signature`
  if (shape.rest || (shape.params !== expected && shape.params !== expected + 1)) {
    return `the \`${member}\` callback declares ${shape.rest ? "a rest parameter" : `${shape.params} parameter(s)`}: JavaScript passes (value, index, array), the facade form passes ${expected === 2 ? "(accumulator, value[, index])" : "(value[, index])"} only`
  }
  return undefined
}

function indexParameterRejection(member: string, callback: TsirType | undefined, indexAt: number): string | undefined {
  if (callback === undefined || callback.k !== "fn") return undefined
  if (callback.params.length === indexAt + 1 && callback.params[indexAt]!.k !== "num") {
    return `the \`${member}\` callback's index parameter is not typed \`number\``
  }
  return undefined
}

function predicateResultRejection(member: string, callback: TsirType | undefined): string | undefined {
  if (callback === undefined || callback.k !== "fn") return undefined
  const result = callback.result
  if (result.k !== "bool" && !(result.k === "lit" && typeof result.value === "boolean")) {
    return `the \`${member}\` callback does not return a boolean (JavaScript tests its truthiness)`
  }
  return undefined
}

const elementCallbackForm = (id: FormId, member: string, idx: boolean, predicate: boolean, resultFn?: "resultElement"): CallForm => ({
  id,
  args: { min: 1, max: 1 },
  callback: { arg: 0, params: idx ? 2 : 1, predicate, ...(idx ? { indexAt: 1 } : {}) },
  accepts: (call, types) => {
    const callback = call.args[0]
    if (callback === undefined || callback.k !== "fn") return `the \`${member}\` callback is not a function value`
    // This form's own arity (idx or not) is exactly the TSIR `fn` type's
    // parameter count; a sibling form (`<member>:idx`) accepts the other
    // count, so `selectForm` falls through to it instead of rejecting here.
    if (callback.params.length !== (idx ? 2 : 1)) return `the \`${member}\` callback declares ${callback.params.length} parameter(s)`
    if (idx) {
      const indexIssue = indexParameterRejection(member, callback, 1)
      if (indexIssue !== undefined) return indexIssue
    }
    if (predicate) {
      const predicateIssue = predicateResultRejection(member, callback)
      if (predicateIssue !== undefined) return predicateIssue
    }
    if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
    void types
    return undefined
  },
})

const reduceForm = (id: FormId, idx: boolean): CallForm => ({
  id,
  args: { min: 2, max: 2 },
  callback: { arg: 0, params: idx ? 3 : 2, ...(idx ? { indexAt: 2 } : {}) },
  accepts: (call) => {
    const callback = call.args[0]
    if (callback === undefined || callback.k !== "fn") return "the `reduce` callback is not a function value"
    if (callback.params.length !== (idx ? 3 : 2)) return `the \`reduce\` callback declares ${callback.params.length} parameter(s)`
    if (idx) {
      const indexIssue = indexParameterRejection("reduce", callback, 2)
      if (indexIssue !== undefined) return indexIssue
    }
    if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
    return undefined
  },
})

const FORMS: Record<FormId, CallForm> = {
  "Array.map": elementCallbackForm("Array.map", "map", false, false),
  "Array.map:idx": elementCallbackForm("Array.map:idx", "map", true, false),
  "Array.filter": elementCallbackForm("Array.filter", "filter", false, true),
  "Array.filter:idx": elementCallbackForm("Array.filter:idx", "filter", true, true),
  "Array.find": elementCallbackForm("Array.find", "find", false, true),
  "Array.find:idx": elementCallbackForm("Array.find:idx", "find", true, true),
  "Array.some": elementCallbackForm("Array.some", "some", false, true),
  "Array.some:idx": elementCallbackForm("Array.some:idx", "some", true, true),
  "Array.every": elementCallbackForm("Array.every", "every", false, true),
  "Array.every:idx": elementCallbackForm("Array.every:idx", "every", true, true),
  "Array.reduce": reduceForm("Array.reduce", false),
  "Array.reduce:idx": reduceForm("Array.reduce:idx", true),
  "Array.flat": {
    id: "Array.flat",
    args: { min: 0, max: 0 },
    accepts: (call) => (call.receiver !== null && (call.receiver.k === "array" || call.receiver.k === "tuple") ? undefined : "the receiver is not an array value"),
  },
  "Array.slice": {
    id: "Array.slice",
    args: { min: 0, max: 2 },
    accepts: (call) => {
      if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
      return call.args.every(isNumType) ? undefined : "a `slice` bound that is not a plain number"
    },
  },
  "Array.concat": {
    id: "Array.concat",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || (call.receiver.k !== "array" && call.receiver.k !== "tuple")) return "the receiver is not an array value"
      const arg = call.args[0]
      if (arg === undefined) return "`concat` is modelled only for exactly one array argument"
      const elem = call.receiver.k === "array" ? call.receiver.elem : undefined
      return arg.k === "array" && elem !== undefined && JSON.stringify(arg.elem) === JSON.stringify(elem) ? undefined : "a `concat` argument of a different element type than the receiver"
    },
  },
  "Array.includes:num": {
    id: "Array.includes:num",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (call.receiver.elem.k !== "num") return "an `includes` over an element type that is not number"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `includes` argument that is not a plain number"
    },
  },
  "Array.indexOf:num": {
    id: "Array.indexOf:num",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (call.receiver.elem.k !== "num") return "an `indexOf` over an element type that is not number"
      return call.args[0] !== undefined && isNumType(call.args[0]) ? undefined : "an `indexOf` argument that is not a plain number"
    },
  },
  "Array.sort:default": {
    id: "Array.sort:default",
    args: { min: 0, max: 0 },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      const elem = call.receiver.elem
      if (mayHoldUndefined(elem, types)) return "a `sort` over elements that may be `undefined`"
      return elem.k === "str" || elem.k === "num" ? undefined : "a comparator-less `sort` over an element type that is not string or number"
    },
  },
  "Array.sort:cmp": {
    id: "Array.sort:cmp",
    args: { min: 1, max: 1 },
    callback: { arg: 0, params: 2 },
    accepts: (call, types) => {
      if (call.receiver === null || call.receiver.k !== "array") return "the receiver is not an array value"
      if (mayHoldUndefined(call.receiver.elem, types)) return "a `sort` over elements that may be `undefined`"
      const cmp = call.args[0]
      if (cmp === undefined) return undefined
      const shapeIssue = callbackShapeRejection("sort", cmp, 2, 0, undefined)
      if (shapeIssue !== undefined) return shapeIssue
      if (cmp.k !== "fn") return "a `sort` comparator that is not a function value"
      // JavaScript calls the comparator with exactly `(x, y)`: the facade form passes both, so a comparator declaring one
      // (or none) is not this form (the checker-side shape check lets `expected - 1` through for the optional index of the
      // element-callback forms, which a comparator has none of).
      return cmp.params.length === 2 ? undefined : `the \`sort\` comparator declares ${cmp.params.length} parameter(s): the facade form passes exactly the two compared elements`
    },
  },
  "Array.isArray": { id: "Array.isArray", args: { min: 1, max: 1 }, accepts: () => undefined },
  // A string-literal-typed receiver (`s: "a,b"`, a `const` of literal type) is a string value: one rule, here.
  "String.split": { id: "String.split", args: { min: 0, max: 2 }, accepts: (call) => (call.receiver !== null && (call.receiver.k === "str" || (call.receiver.k === "lit" && typeof call.receiver.value === "string")) ? undefined : "the receiver is not a string value") },
  "Math.max": { id: "Math.max", args: { min: 0, max: Infinity }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.max` argument that is not a plain number") },
  "Math.min": { id: "Math.min", args: { min: 0, max: Infinity }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.min` argument that is not a plain number") },
  "Math.floor": { id: "Math.floor", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.floor` argument that is not a plain number") },
  "Math.ceil": { id: "Math.ceil", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.ceil` argument that is not a plain number") },
  "Math.trunc": { id: "Math.trunc", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.trunc` argument that is not a plain number") },
  "Math.round": { id: "Math.round", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.round` argument that is not a plain number") },
  "Math.abs": { id: "Math.abs", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.abs` argument that is not a plain number") },
  "Math.sign": { id: "Math.sign", args: { min: 1, max: 1 }, accepts: (call) => (isNumType(call.args[0]!) ? undefined : "a `Math.sign` argument that is not a plain number") },
  "Math.pow": { id: "Math.pow", args: { min: 2, max: 2 }, accepts: (call) => (call.args.every(isNumType) ? undefined : "a `Math.pow` argument that is not a plain number") },
  "Set.has": {
    id: "Set.has",
    args: { min: 1, max: 1 },
    accepts: (call) => {
      if (call.receiver === null || call.receiver.k !== "set") return "the receiver is not a set value"
      const kind = call.receiver.elem.k
      if (kind !== "str" && kind !== "num" && kind !== "bool") return "a `Set.prototype.has` over an element type that is not string, number or boolean"
      return call.args[0]?.k === kind ? undefined : "a `Set.prototype.has` argument of another kind than the element type"
    },
  },
  "Map.new": { id: "Map.new", args: { min: 0, max: 0 }, accepts: () => undefined },
  "Map.new:copy": { id: "Map.new:copy", args: { min: 1, max: 1 }, accepts: () => "not modelled yet (T-BLT-08)" },
  "Map.new:entries": { id: "Map.new:entries", args: { min: 1, max: 1 }, accepts: () => "not modelled yet (T-BLT-08)" },
  "Set.new": { id: "Set.new", args: { min: 0, max: 0 }, accepts: () => undefined },
  "Set.new:array": { id: "Set.new:array", args: { min: 1, max: 1 }, accepts: (call) => (call.args[0]?.k === "array" ? undefined : "not modelled yet (T-BLT-08)") },
  "Set.new:copy": { id: "Set.new:copy", args: { min: 1, max: 1 }, accepts: () => "not modelled yet (T-BLT-08)" },
}

export function formById(id: FormId): CallForm {
  return FORMS[id]
}

/** The checker-free derivation (the front's `selectForm` without checker facts, shared by the `tsir/0.2` migration): which
 * forms of a row apply, in declaration order, evaluated against `FormCall`'s
 * TSIR types alone. */
export function selectForm(row: { readonly forms: readonly { readonly id: string }[] }, call: FormCall, types: TypeResolver, facts?: CallShapeFacts):
  | { readonly k: "form"; readonly form: CallForm }
  | { readonly k: "unmodelled"; readonly reason: string } {
  if (row.forms.length === 0) return { k: "unmodelled", reason: "no facade row models this call" }
  let lastReason = "no facade form accepted this call"
  for (const { id } of row.forms) {
    const form = formById(id as FormId)
    if (call.args.length < form.args.min || call.args.length > form.args.max) {
      lastReason = `${id} expects ${form.args.min === form.args.max ? form.args.min : `${form.args.min}-${form.args.max}`} argument(s)`
      continue
    }
    if (form.callback !== undefined) {
      const shape = facts?.callbacks.get(form.callback.arg)
      if (shape !== undefined) {
        if (shape === "no-single-signature") {
          lastReason = `the callback has no single call signature`
          continue
        }
        const expected = form.callback.params
        if (shape.rest || (shape.params !== expected && shape.params !== expected - 1)) {
          lastReason = `the callback declares ${shape.rest ? "a rest parameter" : `${shape.params} parameter(s)`}, the form passes ${expected}`
          continue
        }
      }
    }
    const reason = form.accepts(call, types)
    if (reason === undefined) return { k: "form", form }
    lastReason = reason
  }
  return { k: "unmodelled", reason: lastReason }
}

/** The type resolver over a document's declarations (the front's `typeResolverOf` / `programTypeResolver`,
 * for a consumer that has only the TSIR): alias refs followed, and a ref that names a record, union or enum
 * declaration told apart from an unknown id. */
export function declResolver(decls: DeclTable): TypeResolver {
  const declOf = (id: string) => ("resolve" in decls ? decls.resolve(id) : decls.get(id))
  return {
    resolve: (type) => unaliased(type, decls),
    declares: (type) => {
      const resolved = unaliased(type, decls)
      return resolved.k === "ref" && (declOf(resolved.decl) ?? { k: "alias" }).k !== "alias"
    },
  }
}

type LibCall = Extract<TsirExpr, { readonly k: "libCall" }>

/** The form `selectForm` derives for an ES `libCall` from its TSIR types alone (no checker facts): the
 * ONLY derivation path, shared by the `tsir/0.2` migration (`schema.ts`) and the fallback of `libCallForm`.
 * `undefined` when the model is not an ES built-in (a `pkg:` model has no form). */
export function deriveLibCallForm(expr: LibCall, types: TypeResolver): ReturnType<typeof selectForm> | undefined {
  const ref = builtinRef(expr.model)
  if (ref === undefined) return undefined
  const call: FormCall = { receiver: expr.receiver === null ? null : expr.receiver.type, args: expr.args.map((a) => a.type), result: expr.type }
  return selectForm(builtinRow(ref), call, types)
}

/** The call form of a `libCall`: the recorded `form` (`tsir/0.3`, a decoded `tsir/0.2` document) when
 * present, else the derivation (hand-built nodes only). `null` for a `pkg:` model, and for an ES call no form
 * accepts. The translator and the SMT encoder read the form here and never derive it themselves. T-BLT-08
 * makes the field required and deletes the derivation branch. */
export function libCallForm(expr: LibCall, types: TypeResolver): FormId | null {
  if (expr.form !== undefined) return expr.form
  const derived = deriveLibCallForm(expr, types)
  return derived !== undefined && derived.k === "form" ? derived.form.id : null
}

/** Whether a lowered ES `libCall` throws, and which named error: its form's (`libCallForm`). */
export function libCallThrows(expr: LibCall, types: TypeResolver): BuiltinError | null | "unknown" {
  if (builtinRef(expr.model) === undefined) return "unknown"
  const form = libCallForm(expr, types)
  return form === null ? "unknown" : (formById(form).throws ?? null)
}

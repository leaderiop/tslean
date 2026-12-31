import { canDouble, isUnknownType, someType, unaliased } from "@ts-lean/tsir"
import { isDateValueType, isRegExpValueType } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirField, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"

/** TSIR type → Lean type text (T-P2-03 mapping, T-P2-09-F3).
 *
 * One mapper serves function signatures, structure fields, `let` types and
 * the corpus externals, so a value's Lean type is the same wherever it
 * appears:
 *
 *   num → `TsLean.JsNum`      str → `TsLean.JsString`   bool → `Bool`
 *   bigint → `Int`            undef/null → `Unit`, void → `TsLean.JsVoid`
 *   lit "s" / 1 / true → the carrier of the literal (JsString/JsNum/Bool)
 *   array → `List T`          tuple → `T × U`           option → `Option T`
 *   map → `TsLean.JsMap V`    set → `TsLean.JsSet`
 *   fn → `A → B → TsLean.JsResult ε R` (lambdas are emitted in `JsResult`);
 *        no parameter → `Unit → TsLean.JsResult ε R` (a thunk: its body runs
 *        at each call, never where it is created)
 *   ref → the declared record/enum/alias/union name, qualified by its
 *         module (`<Root>.<M>.Record_X`, `<Root>.<M>.Enum_X`…; `LeanNames.ref`)
 *   opaque `unknown` → `TsLean.Unknown` (an inspected `unknown` value, T-P0-45, `lean/TsLean/Value.lean`)
 *   opaque `es/RegExp` → `TsLean.RegExp` (a regular-expression value, T-P6-07, `lean/TsLean/Regex.lean`)
 *   lib Effect<A, E, R> → `TsLean.Lib.Effect.EffM R E A` (a `never` channel `Empty`, `Unit` as `R`), Result<A, E> →
 *         `TsLean.Lib.Effect.Either E A`, Option<A> → `Option A` (T-P5-03b, EL-COMP-011 §10)
 *   lib / opaque → `TsLean.TslValue` (uninterpreted in v0; a residual class)
 */

/** Declarations visible to the type mapper, by TSIR type id. */
export type TypeDecls = ReadonlyMap<string, TsirTypeDecl>

export interface TypeContext {
  /** Declarations, to name a `ref` by its kind. Absent: refs are records. */
  readonly decls?: TypeDecls | undefined
  /** Every type declaration of the program, by id: names the kind of a `ref`
   * to another module's declaration (T-P2-55). */
  readonly program?: TypeDecls | undefined
  /** Error-type variable in scope for `fn` types (`ε`); absent: `TsLean.TslValue`. */
  readonly err?: string
  /** The names of the translation (`lean-names.ts`): spells a `ref`. */
  readonly names: LeanNames
  /** Override the Lean text of a `ref` (used to name a record by its
   * canonical shape, `shapes.ts`). Absent: `LeanNames.ref` by declaration kind. */
  readonly refLean?: (declId: string) => string
  /** The local names in scope where the type is written: the fields of the structure declared before this one
   * (`shapes.ts#structureFields`, T-P6-242). A name of the type that one of them captures is written so that it does not.
   * Absent: none. */
  readonly captured?: ReadonlySet<string>
  /** The Lean text of a tuple or a function type that is written once (`shapes.ts#sharedType`): its name, with the error type `err`
   * where it holds a function. Absent, or `undefined` for a type: it is written here. */
  readonly shared?: (type: TsirType, err: string, captured: ReadonlySet<string> | undefined) => string | undefined
}

/** Where the inductive of a union is declared: in its module, or once for the program in `Shapes.lean` (`shapes.ts`, T-P6-295). */
export interface UnionPlace {
  /** The name the declaration has where it stands, and a reference to it. */
  readonly name: string
  readonly ref: string
  /** The Lean type of what a constructor carries. */
  readonly typeOf: (type: TsirType) => string
  /** Whether the inductive derives `Repr` and `BEq`. */
  readonly derive: boolean
}

/** Does a local name of `captured` take the global `name` over? Lean reads a dotted name whose first component is a local
 * as projections of that local. */
const isCaptured = (name: string, captured: ReadonlySet<string> | undefined): boolean => captured?.has(name.split(".", 1)[0]!) ?? false

/** The global `name` where the names of `captured` are local: itself, or from the root when one of them captures it. */
export const globalName = (name: string, captured: ReadonlySet<string> | undefined): string => (isCaptured(name, captured) ? `_root_.${name}` : name)

const SCALARS: Readonly<Record<string, string>> = {
  num: "TsLean.JsNum",
  bigint: "Int",
  str: "TsLean.JsString",
  bool: "Bool",
  undef: "Unit",
  null: "Unit",
  void: "TsLean.JsVoid",
}

/** Lean type text for `type`; compound types are parenthesized so the text
 * can be an application argument. */
export function leanType(type: TsirType, ctx: TypeContext): string {
  const global = (name: string): string => globalName(name, ctx.captured)
  const scalar = SCALARS[type.k]
  if (scalar !== undefined) return global(scalar)
  const err = global(ctx.err ?? "TsLean.TslValue")
  const once = isWrittenWithParts(type) ? ctx.shared?.(type, err, ctx.captured) : undefined
  if (once !== undefined) return once
  switch (type.k) {
    case "lit":
      return global(typeof type.value === "string" ? "TsLean.JsString" : typeof type.value === "number" ? "TsLean.JsNum" : "Bool")
    case "ref": {
      if (ctx.refLean !== undefined) return ctx.refLean(type.decl)
      const decl = ctx.decls?.get(type.decl) ?? ctx.program?.get(type.decl)
      // From the root namespace, which no field of a structure captures (`shapes.ts#structureFields` declares it last):
      // `_root_` would not reach a type that is still being declared.
      return ctx.names.ref(type.decl, decl?.k)
    }
    case "array":
      return `(${global("List")} ${leanType(type.elem, ctx)})`
    case "tuple":
      return type.elems.length === 0 ? global("Unit") : `(${type.elems.map((e) => leanType(e, ctx)).join(" × ")})`
    case "option":
      // One `none` stands for one absent value; `null === undefined` is false,
      // so a type holding both is the three-case `TsLean.Nilable` (`undef`, `null`, `val`; T-P6-56,
      // `lean/TsLean/Nullish.lean`), never an `Option`.
      if (type.none === "both") return `(${global("TsLean.Nilable")} ${leanType(type.some, ctx)})`
      return `(${global("Option")} ${leanType(type.some, ctx)})`
    case "map":
      return `(${global("TsLean.JsMap")} ${leanType(type.value, ctx)})`
    case "set":
      return global("TsLean.JsSet")
    case "fn": {
      // A function of no parameter is a function of `Unit`, like the lambda
      // `fun () => do …` that builds one (T-P2-38): a bare `JsResult` value
      // would be computed where the function is created.
      const params = type.params.length === 0 ? [global("Unit")] : type.params.map((p) => leanType(p, ctx))
      return `(${[...params, `${global("TsLean.JsResult")} ${err} ${leanType(type.result, ctx)}`].join(" → ")})`
    }
    case "lib": {
      // The Effect adapter's types (T-P5-03b, EL-COMP-011 §2, §4, §10): `Effect<A, E, R>` is `EffM R E A`, a `never`
      // channel is `Empty` (`Unit` in the requirement position), `Result<A, E>` is the adapter's `Either E A` and
      // `Option<A>` Lean's `Option A`. Every other library type stays the uninterpreted `TsLean.TslValue`.
      return effectLeanType(type, ctx) ?? global("TsLean.TslValue")
    }
    default:
      // A regular-expression value (T-P6-07): the modelled `TsLean.RegExp` (`lean/TsLean/Regex.lean`).
      if (isRegExpValueType(type)) return global("TsLean.RegExp")
      // A `Date` object (T-P6-52, realm.7): the time-value cell `TsLean.JsDate.Cell` (`lean/TsLean/Lib/Date.lean`).
      if (isDateValueType(type)) return global("TsLean.JsDate.Cell")
      return global(isUnknownType(type) ? "TsLean.Unknown" : "TsLean.TslValue")
  }
}

/** The library model of `Effect<A, E, R>` (EL-COMP-011 §10). */
export const EFFECT_MODEL = "pkg:effect/Effect#Effect"

/** The argument of a library's type that says which services a value of it waits for, for a type that has one. Whoever runs the value
 * supplies them. */
export const servicesOf = (type: Extract<TsirType, { readonly k: "lib" }>): TsirType | undefined => (type.model === EFFECT_MODEL ? type.args[2] : undefined)
/** The library model of an `Option` of Effect: an object in JavaScript, and Lean's `Option` (EL-COMP-011 §10). */
export const OPTION_MODEL = "pkg:effect/Option#Option"
/** The library model of a `never` channel (EL-COMP-011 §10). */
export const NEVER_MODEL = "lib:ts/never#type"

/** Lean's empty type, the carrier of `never`, spelled from the root: a source local named `Empty` cannot capture it. */
const EMPTY_TYPE = "_root_.Empty"

/** Is `type` the `never` of an Effect channel? */
export const isNeverType = (type: TsirType): boolean => type.k === "lib" && type.model === NEVER_MODEL

/** The Lean type of an Effect adapter type (T-P5-03b, EL-COMP-011 §2, §4, §10); `undefined` for another library type. */
function effectLeanType(type: Extract<TsirType, { readonly k: "lib" }>, ctx: TypeContext): string | undefined {
  const global = (name: string): string => globalName(name, ctx.captured)
  const channel = (t: TsirType, never: string): string => (isNeverType(t) ? never : leanType(t, ctx))
  if (type.model === NEVER_MODEL && type.args.length === 0) return EMPTY_TYPE
  if (type.model === EFFECT_MODEL && type.args.length === 3) {
    const [a, e, r] = type.args as readonly [TsirType, TsirType, TsirType]
    return `(${global("TsLean.Lib.Effect.EffM")} ${channel(r, global("Unit"))} ${channel(e, EMPTY_TYPE)} ${channel(a, EMPTY_TYPE)})`
  }
  if (type.model === "pkg:effect/Result#Result" && type.args.length === 2) {
    const [a, e] = type.args as readonly [TsirType, TsirType]
    return `(${global("TsLean.Lib.Effect.Either")} ${channel(e, EMPTY_TYPE)} ${channel(a, EMPTY_TYPE)})`
  }
  if (type.model === OPTION_MODEL && type.args.length === 1) return `(${global("Option")} ${channel(type.args[0]!, EMPTY_TYPE)})`
  return undefined
}

/** The constructors of the Lean type of a library type whose values say with `_tag` which member they are, each as a pattern with its tag
 * (EL-COMP-011 §4, T-P6-267); `undefined` for any other type. */
export function taggedConstructors(type: TsirType): ReadonlyArray<readonly [pattern: string, tag: string]> | undefined {
  if (type.k !== "lib") return undefined
  if (type.model === "pkg:effect/Option#Option") return [["some _", "Some"], ["none", "None"]]
  if (type.model === "pkg:effect/Result#Result") return [["TsLean.Lib.Effect.Either.right _", "Success"], ["TsLean.Lib.Effect.Either.left _", "Failure"]]
  return undefined
}

/** Can the Lean type of `type` double: is it written with the text of several types in it? That of another library type is `TsLean.TslValue`. */
export const isWrittenWithParts = (type: TsirType): boolean => canDouble(type) && (type.k !== "lib" || EFFECT_ADAPTER_MODELS.has(type.model))

/** The library models whose Lean type is the adapter's own (`effectLeanType`), not the `TsLean.TslValue` of a library value. */
const EFFECT_ADAPTER_MODELS: ReadonlySet<string> = new Set([EFFECT_MODEL, NEVER_MODEL, "pkg:effect/Result#Result", OPTION_MODEL])

/** Does `type` mention an Effect adapter type anywhere in it (an element, a component, a map's key or value, a library
 * type argument, a function's parameter, result or thrown type)? The positions are those of `someType`, and
 * references are not followed. Such a value is no `TslValue`, so it has no tsl-value/0 codec (T-P5-03b: the DRT oracle
 * and the record codecs refuse it, as `unknown` and `RegExp`). */
export const mentionsEffect = (type: TsirType): boolean => someType(type, (part) => part.k === "lib" && EFFECT_ADAPTER_MODELS.has(part.model))

/** Why an Effect adapter value has no codec (T-P5-03b). */
export const EFFECT_NO_CODEC = "an Effect value (`Effect`, `Result`, `Option` of the Effect adapter, or `never`) has no tsl-value/0 codec: it is modelled as `TsLean.Lib.Effect.EffM`, not as a value (EL-COMP-011 §2, T-P5-03b)"

/** Is this TSIR type modelled as `Option _` (a union with undefined/null)? */
export function isOptionType(type: TsirType): boolean {
  return type.k === "option"
}

/** Types with one Lean value: a nil, and a `void`, dropped. A read at one is that value, wherever it is read from. */
export function isUnitType(type: TsirType): boolean {
  return isNilType(type) || type.k === "void"
}

/** Types whose value is the unit (`undefined`/`null`). A `void` may be any value (`void-values.ts`). */
export function isNilType(type: TsirType): boolean {
  return type.k === "undef" || type.k === "null"
}

/** The Lean value of `undefined` at a type, or nothing when the type has none: a number, and `null` or `T | null`, whose `()` and `none`
 * are `null`. It is the value of a local that nothing has written yet, of a `return` without a value, of the end of a body and of an
 * argument that a call leaves out (T-P6-732). */
export function undefinedAt(type: TsirType, decls: TypeDecls): string | undefined {
  const at = unaliased(type, decls)
  if (at.k === "option") return { undef: "none", null: undefined, both: "TsLean.Nilable.undef" }[at.none]
  if (isUnknownType(at)) return "TsLean.Unknown.undef"
  return at.k === "undef" || at.k === "void" ? "()" : undefined
}

/** Is a field a `TsLean.Nilable`, and not an `Option`? An optional one of `T | null` is (T-P6-766): the missing key and `null` are two values. */
export const holdsBothNils = ({ type }: Pick<TsirField, "type">): boolean => type.k === "option" && type.none === "both"

/** The Lean value of an optional field that its record does not have: it reads as `undefined`. */
export const absentAt = (field: Pick<TsirField, "type">): string => (holdsBothNils(field) ? "TsLean.Nilable.undef" : "none")

/** The tuple a type is, looking through aliases (`undefined` when it is not one; an option of a tuple is not). */
export function tupleOfType(type: TsirType, decls: TypeDecls): Extract<TsirType, { readonly k: "tuple" }> | undefined {
  const resolved = unaliased(type, decls)
  return resolved.k === "tuple" ? resolved : undefined
}

/** A literal-index read of a tuple (`t[k]`) whose member is an `Option` read at its value type: the checker narrowed it
 * (`t[0] === undefined ? … : t[0]`), and Lean's `Option` does not follow narrowing, so the read unwraps the projection
 * (`.getDM`) like a narrowed local, record field or array element. `false` when the node is not such a read. */
export function tupleReadNarrows(expr: TsirExpr, decls: TypeDecls): boolean {
  if (expr.k !== "index" || tupleOfType(expr.arr.type, decls) === undefined) return false
  const tuple = tupleOfType(expr.arr.type, decls)!
  const k = expr.index.k === "lit" && typeof expr.index.value === "number" ? expr.index.value : undefined
  if (k === undefined || !Number.isInteger(k) || k < 0 || k >= tuple.elems.length) return false
  const member = unaliased(tuple.elems[Object.is(k, -0) ? 0 : k]!, decls)
  const read = unaliased(expr.type, decls)
  // A `T | null | undefined` member (`TsLean.Nilable`, T-P6-56) narrowed to the option of one nil is unwrapped too
  // (`notUndef?` / `notNull?`).
  if (member.k === "option" && member.none === "both" && read.k === "option" && read.none !== "both") return true
  return isOptionType(member) && !isOptionType(read) && !isNilType(read)
}

/** Does the index read `expr` yield the `unknown` carrier (T-P6-100): an element of an array of `unknown` values, a property of
 * an `unknown` value narrowed to an object, or a member typed `unknown` of a tuple (T-P6-149)? `undefined` is one of the
 * carrier's own values, so an element that is not there is that value, and so is the read of a receiver that is absent (an
 * optional chain, looked through; T-P6-216): the read has no `Option` to keep or to unwrap. The node's type may be a kind the
 * checker narrowed the read to. Aliases are followed. */
export function readsCarrierElement(expr: Extract<TsirExpr, { readonly k: "index" }>, decls: TypeDecls): boolean {
  const resolved = unaliased(expr.arr.type, decls)
  const receiver = resolved.k === "option" ? unaliased(resolved.some, decls) : resolved
  if (receiver.k === "tuple") {
    const member = expr.index.k === "lit" && typeof expr.index.value === "number" ? receiver.elems[expr.index.value] : undefined
    return member !== undefined && isUnknownType(unaliased(member, decls))
  }
  return isUnknownType(receiver) || (receiver.k === "array" && isUnknownType(unaliased(receiver.elem, decls)))
}

/** `type` as the library types it where the elements of a match array stand (T-P6-356, EL-COMP-012 *Match arrays*): a text that may be
 * absent is said to be a text. `undefined` where `type` holds no such list. The checker lets a `(string | undefined)[]` be a `string[]`
 * only where the library said so of a match array, or a cast or a type predicate did. */
export function libraryTexts(type: TsirType, decls: TypeDecls): TsirType | undefined {
  const at = unaliased(type, decls)
  if (at.k === "option") {
    const some = libraryTexts(at.some, decls)
    return some === undefined ? undefined : { ...at, some }
  }
  if (at.k !== "array") return undefined
  const elem = maybeText(at.elem, decls) ? { k: "str" as const } : libraryTexts(at.elem, decls)
  return elem === undefined ? undefined : { ...at, elem }
}

/** Is `type` a text that may be absent, as an element of a match array is? */
export function maybeText(type: TsirType, decls: TypeDecls): boolean {
  const at = unaliased(type, decls)
  return at.k === "option" && at.none === "undef" && unaliased(at.some, decls).k === "str"
}

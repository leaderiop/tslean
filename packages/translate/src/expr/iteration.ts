import { baseTypeOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { setKey } from "../facade.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { arg, ascribed, declsOf, render } from "./emission.ts"
import { emitExpr } from "./emit.ts"

/* What `for…of`, a spread and the like iterate: the list of the values of an array, a string, a map or a set. */

/** The list a `for…of` iterates (ECMA-262 §14.7.5): an array's elements, a
 * set's values in insertion order, a string's code points (§22.1.5) or a
 * map's entries in insertion order (§24.1.5), each a `[key, value]` pair
 * (T-P2-36). Any other iterable (a tuple, an option) has no emission. `open`: nothing in the loop gives the functions it
 * holds their type, so it carries its own (T-P6-190). */
export function iterableList(expr: TsirExpr, ctx: DeclarationScope, open = false): { readonly bindings: readonly string[]; readonly text: string } {
  const type = baseTypeOf(expr.type, declsOf(ctx))
  if (type.k !== "array" && type.k !== "set" && type.k !== "str" && type.k !== "map") {
    return refuse("TSL-E500", `\`for…of\` over a \`${type.k}\` value has no emission (arrays, sets, strings and maps only)`)
  }
  const read = emitExpr(expr, ctx)
  const e = open ? ascribed(read, expr.type, ctx) : read
  return { bindings: e.bindings, text: type.k === "array" ? render(e.doc) : iteratedList(arg(e.doc), type) }
}

/** What an iteration of the iterable `value` of `type` gives, as a list: see {@link iterableList}. */
export function iteratedList(value: string, type: TsirType): string {
  return type.k === "set" ? setValues(value, type.elem) : type.k === "str" ? codePoints(value) : type.k === "map" ? mapEntries(value, type.key) : value
}

/** The element type of a `for…of` over `type`, a {@link baseTypeOf} (see {@link iterableList}): a string's code point is a string, a map's
 * entry the pair `[key, value]` (a Lean product); `undefined` for an iterable without an emission. */
export function iterableElem(type: TsirType): TsirType | undefined {
  if (type.k === "array" || type.k === "set") return type.elem
  if (type.k === "str") return { k: "str" }
  if (type.k === "map") return { k: "tuple", elems: [type.key, type.value], readonly: false }
  return undefined
}

/** A string's code points (ECMA-262 §22.1.5.1, `%StringIteratorPrototype%.next`, through §11.1.4 CodePointAt) as a
 * `List JsString`: a high surrogate (0xD800–0xDBFF) followed by a low one (0xDC00–0xDFFF) is one element of two code
 * units, every other code unit (a lone surrogate included) an element of its own. The right fold pairs a unit with
 * the single-unit group after it. The closed term binds only `x`, `o`, `k`, `v` (the emitter's closed binders) and
 * spells the bounds in decimal; `s` is outside every binder. */
function codePoints(s: string): string {
  const pairs = "if (55296 : _root_.UInt16) ≤ x ∧ x ≤ 56319 ∧ (56320 : _root_.UInt16) ≤ k ∧ k ≤ 57343 then [x, k] :: v else [x] :: o"
  const step = `(fun (x : _root_.UInt16) (o : _root_.List (_root_.List _root_.UInt16)) => match o with | [k] :: v => ${pairs} | _ => [x] :: o)`
  return `(_root_.List.map (fun x => TsLean.JsString.ofUnits x.toArray) (_root_.List.foldr ${step} [] ${s}.units.toList))`
}

/** A map's entries in insertion order as a `List (K × V)`: `JsMap.entriesOf` yields `JsKey` keys, and a map keyed
 * by `K` only ever holds the key constructor `setKey(K)` builds (as for {@link setValues}). */
function mapEntries(map: string, key: TsirType): string {
  return `(_root_.List.filterMap (fun o => match o with | (${setKey(key)} k, v) => some (k, v) | _ => none) (TsLean.JsMap.entriesOf ${map}))`
}

/** The elements of a `JsSet` as a `List` of the element type: `JsSet.values`
 * yields `JsKey`s, and a set of `T` only ever holds the key constructor
 * `setKey(T)` builds, so the other constructors cannot occur. */
export function setValues(set: string, elem: TsirType): string {
  return `(_root_.List.filterMap (fun k => match k with | ${setKey(elem)} x => some x | _ => none) (TsLean.JsSet.values ${set}))`
}

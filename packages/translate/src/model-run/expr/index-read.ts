import { isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { isOptionType, readsCarrierElement, tupleOfType, isUnitType } from "../../types.ts"
import { extracted, narrowed } from "../claims.ts"
import { DEFER_DEPTH, INDEX_DEPTH, READ_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import { ownRead, plainObject } from "./plain-objects.ts"
import { storedType } from "../places.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { fail, Undecided } from "../stops.ts"
import { isArr, isNil, isNum, isRec } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** The read of an element. */

/** `a[i]` / `s[i]` (`expr/index-read.ts#emitIndex`): a property lookup, `undefined` out of range; read at a type without `undefined` it
 * is narrowed with `getDM` (`unwrap`), which fails on the absent value. A `const x = a[i]` keeps the option instead. An element
 * of `unknown` values is the carrier, absent or not (T-P6-100). A member of a tuple always exists (`emitTupleRead`): it is read
 * as a place declared at the member's type, so only a member that is an option, or `unknown`, is narrowed (T-P6-111). */
export function* indexRead(run: Run, e: Extract<TsirExpr, { readonly k: "index" }>, scope: Scope, fr: Frame, unwrap: boolean, use: ConversionOverride = {}): Walk<Value> {
  const obj = yield* ev(run, e.arr, scope, fr)
  if (isNil(obj) && run.types.resolve(e.arr.type).k === "option") return undefined
  const index = yield* ev(run, e.index, scope, fr)
  const what = `the index read at ${at(e)}`
  run.defer(typeof obj === "string" ? READ_DEPTH : isArr(obj) ? INDEX_DEPTH : DEFER_DEPTH)
  // `v[k]` of an `unknown` value (`TsLean.Unknown.getProp`): no initialiser the translator emits builds a plain object as the carrier.
  if (isUnknownType(e.arr.type)) throw new Undecided("a property read of an `unknown` value")
  const plain = plainObject(run, obj, e.arr.type)
  if (plain !== undefined) {
    if (typeof index !== "string") throw new Undecided("a property read of a plain object by a key that is not a string")
    return ownRead(run, plain, index, e, unwrap)
  }
  let v: Value
  if (isArr(obj)) {
    run.sized(obj)
    if (isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.a.length)) run.walk(Number(index.v) + 1)
    v = isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.a.length) ? obj.a[Number(index.v)] : undefined
  } else if (typeof obj === "string") {
    run.read(obj)
    v = isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.length) ? obj[Number(index.v)] : undefined
  } else if (isRec(obj) && typeof index === "string") {
    v = obj.f.get(index)
  } else {
    throw new Undecided("an index read of a value that is neither an array, a string nor a record")
  }
  if (readsCarrierElement(e, run.program.facts.types)) return extracted(run, v, e.type, what)
  const tuple = tupleOfType(e.arr.type, run.program.facts.types)
  if (tuple !== undefined && isNum(index) && index.k === "int") {
    const member = tuple.elems[Number(index.v)]
    if (member !== undefined) return narrowed(run, v, e, member, what, scope, use)
  }
  const resolved = run.types.resolve(e.type)
  if (unwrap && v === undefined && !isOptionType(resolved) && !isUnitType(resolved)) {
    run.bind()
    return fail("unsupported", `${what} is out of range, where its type has no \`undefined\``)
  }
  // An absent element is judged above; a `const x = a[i]` keeps it.
  return v === undefined ? v : narrowed(run, v, e, storedType(run, e, scope), what, scope, use)
}

export function* evalIndex(run: Run, e: Extract<TsirExpr, { readonly k: "index" }>, scope: Scope, fr: Frame, use: ConversionOverride): Walk<Value> {
  return yield* indexRead(run, e, scope, fr, true, use)
}

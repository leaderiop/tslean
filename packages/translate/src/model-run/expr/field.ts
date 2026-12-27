import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { isUnitType, isOptionType } from "../../types.ts"
import { narrowed } from "../claims.ts"
import { FIELD_DEPTH, LENGTH_DEPTH, READ_DEPTH } from "../costs.ts"
import { tagged } from "../evaluation.ts"
import { ownRead, plainObject } from "./plain-objects.ts"
import { int } from "../numbers.ts"
import { storedType } from "../places.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { fail, Undecided } from "../stops.ts"
import { isArr, isMap, isNil, isRec, isSet } from "../values.ts"
import type { Frame, MapV, Scope, SetV, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** The read of a field. */

/** `m.size` / `s.size`: the number of entries. Lean builds the whole carrier to count them, and compares its keys to build it. */
function sizeRead(run: Run, held: MapV | SetV): Value {
  const entries = isMap(held) ? held.e.length : held.a.length
  run.walk(entries)
  run.keyed(held)
  run.defer(LENGTH_DEPTH)
  return int(BigInt(entries))
}

export function* evalField(run: Run, e: Extract<TsirExpr, { readonly k: "field" }>, scope: Scope, fr: Frame, use: ConversionOverride): Walk<Value> {
  const obj = yield* tagged(run, e.obj, e.name, scope, fr)
  if (isNil(obj)) {
    if (e.optionalChain || run.types.resolve(e.obj.type).k === "option") return undefined
    return fail("unsupported", `reading \`.${e.name}\` of an absent value at ${at(e)}`)
  }
  run.read(obj)
  run.defer(e.name !== "length" ? FIELD_DEPTH : typeof obj === "string" ? READ_DEPTH : LENGTH_DEPTH)
  if (isArr(obj) && e.name === "length") run.sized(obj)
  if (e.name === "length" && (isArr(obj) || typeof obj === "string")) return int(BigInt(isArr(obj) ? obj.a.length : obj.length))
  const plain = plainObject(run, obj, e.obj.type)
  if (plain !== undefined) return ownRead(run, plain, e.name, e, true)
  // The one property of an ES `Map` or `Set` (`TsLean.JsMap.size`, `TsLean.JsSet.size`): a `Map` holds its entries apart from it.
  if (e.name === "size" && (isMap(obj) || isSet(obj))) return sizeRead(run, obj)
  if (!isRec(obj)) throw new Undecided(`the member \`.${e.name}\` of a value that is not a record`)
  // Whether the field is there, not what it holds: a field may hold `undefined`, which its declared type judges (T-P6-220). One
  // that is not there is the `none` of an optional field, which a read at a type with no option unwraps, `unknown` included.
  if (!obj.f.has(e.name) && !isOptionType(run.types.resolve(e.type)) && !isUnitType(run.types.resolve(e.type))) {
    return fail("unsupported", `reading the absent field \`.${e.name}\` at ${at(e)}`)
  }
  return narrowed(run, obj.f.get(e.name), e, storedType(run, e, scope), `reading \`.${e.name}\` at ${at(e)}`, scope, use)
}

import type { FormId } from "@ts-lean/tsir/builtins"
import { DEFER_DEPTH, INDEX_DEPTH, KEEP_DEPTH, KIND_DEPTH, READ_DEPTH, SETTLED, SLICE_DEPTH } from "../costs.ts"
import { arrayAtRow, everyRow, filterRow, findRow, mapRow, reduceRow, searchNumber, sliceRow, someRow, sortCompareRow, sortDefaultRow, spliced } from "./arrays.ts"
import { callingRow, noReference, row } from "./call.ts"
import type { ReferenceRow, Undecidable } from "./call.ts"
import { extremumRow, isFiniteRow, isNaNRow, parseFloatRow, parseIntRow, powRow, toBooleanRow, toNumberRow, toStringRow } from "./globals.ts"
import { fromEntriesRow, hasOwnRow, mapCopyRow, mapGetRow, mapHasRow, mapOfEntriesRow, ownEntriesRow, partOfPairsRow, setCopyRow, setHasRow, setOfArrayRow } from "./keyed.ts"
import { splitRow, stringAtRow, stringifyRow, trimRow } from "./texts.ts"
import { MAX_SAFE, abs, int, rounding, sameValueZero, sign, strictEq } from "../numbers.ts"
import { Undecided } from "../stops.ts"

/** The library calls: one row per call form. */

/** The reference evaluation of every call form (D-03: a closed table, exhaustive at compile time). A form added to
 * `FORM_IDS` fails `tsc` here until it is decided: a row, or `noReference` (never a row that answers `undefined` for a
 * form nobody modelled, which would be a `completes` verdict for a constant whose proof Lean cannot finish). */
export const REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable } = {
  "Array.map": callingRow(mapRow(false), DEFER_DEPTH, "receiver"),
  "Array.map:idx": callingRow(mapRow(true), DEFER_DEPTH, "receiver"),
  "Array.filter": callingRow(filterRow(false), DEFER_DEPTH, "receiver"),
  "Array.filter:idx": callingRow(filterRow(true), DEFER_DEPTH, "receiver"),
  "Array.find": callingRow(findRow(false), DEFER_DEPTH, "receiver"),
  "Array.find:idx": callingRow(findRow(true), DEFER_DEPTH, "receiver"),
  "Array.some": callingRow(someRow(false), SETTLED, "receiver"),
  "Array.some:idx": callingRow(someRow(true), SETTLED, "receiver"),
  "Array.every": callingRow(everyRow(false), SETTLED, "receiver"),
  "Array.every:idx": callingRow(everyRow(true), SETTLED, "receiver"),
  "Array.reduce": callingRow(reduceRow(false), DEFER_DEPTH, "receiver"),
  "Array.reduce:idx": callingRow(reduceRow(true), DEFER_DEPTH, "receiver"),
  "Array.flat": row((call) => spliced(call.run, [], call.list()), DEFER_DEPTH),
  "Array.slice": row(sliceRow, SLICE_DEPTH),
  "Array.at": row(arrayAtRow, INDEX_DEPTH),
  "Array.concat": row((call) => spliced(call.run, [...call.list()], call.args), DEFER_DEPTH),
  "Array.includes:num": row((call) => searchNumber(call, sameValueZero) >= 0, SETTLED),
  "Array.includes:unknown": noReference("Array.includes:unknown"),
  "Array.indexOf:num": row((call) => int(BigInt(searchNumber(call, strictEq))), SETTLED),
  "Array.sort:default": row(sortDefaultRow, READ_DEPTH),
  "Array.sort:cmp": callingRow(sortCompareRow, DEFER_DEPTH),
  "Array.toSorted:default": row(sortDefaultRow, READ_DEPTH),
  "Array.toSorted:cmp": callingRow(sortCompareRow, DEFER_DEPTH),
  // Decided to stop the run, with a reason of its own: not a form without a row.
  "Array.isArray": row(() => { throw new Undecided("`Array.isArray`") }, 0),
  "String.split": row(splitRow, READ_DEPTH),
  "String.at": row(stringAtRow, READ_DEPTH),
  "String.includes": noReference("String.includes"),
  "String.trim": row(trimRow("trim"), READ_DEPTH),
  "String.trimStart": row(trimRow("trimStart"), READ_DEPTH),
  "String.trimEnd": row(trimRow("trimEnd"), READ_DEPTH),
  "String.replace:regexp": noReference("String.replace:regexp"),
  "String.split:regexp": noReference("String.split:regexp"),
  "RegExp.literal": noReference("RegExp.literal"),
  "RegExp.test": noReference("RegExp.test"),
  "RegExp.exec": noReference("RegExp.exec"),
  "String.match:regexp": noReference("String.match:regexp"),
  "String.search:regexp": noReference("String.search:regexp"),
  "String.replaceAll:regexp": noReference("String.replaceAll:regexp"),
  "String.matchAll:regexp": noReference("String.matchAll:regexp"),
  "String.replace:regexp:fn": noReference("String.replace:regexp:fn"),
  "String.replaceAll:regexp:fn": noReference("String.replaceAll:regexp:fn"),
  "Math.max": row(extremumRow(true), 0, "arguments"),
  "Math.min": row(extremumRow(false), 0, "arguments"),
  "Math.floor": row((call) => rounding(call.num1(), "floor"), KEEP_DEPTH, "arguments"),
  "Math.ceil": row((call) => rounding(call.num1(), "ceil"), KEEP_DEPTH, "arguments"),
  "Math.trunc": row((call) => rounding(call.num1(), "trunc"), KEEP_DEPTH, "arguments"),
  "Math.round": row((call) => rounding(call.num1(), "round"), KEEP_DEPTH, "arguments"),
  "Math.abs": row((call) => abs(call.num1()), KIND_DEPTH, "arguments"),
  "Math.sign": row((call) => sign(call.num1()), KIND_DEPTH, "arguments"),
  "Math.pow": row(powRow, SETTLED),
  // `Number.isInteger` / `isSafeInteger` / `isFinite` / `isNaN` (T-P2-26, T-P6-328): the total `JsNum` predicates of `Num.lean`.
  "Number.isInteger": row((call) => call.num1().k === "int", KIND_DEPTH),
  "Number.isSafeInteger": row((call) => {
    const a = call.num1()
    return a.k === "int" && a.v >= -MAX_SAFE && a.v <= MAX_SAFE
  }, KIND_DEPTH),
  "Number.isFinite": row(isFiniteRow, KIND_DEPTH),
  "Number.isNaN": row(isNaNRow, KIND_DEPTH),
  "Set.has": row(setHasRow, 0),
  "Map.has": row(mapHasRow, 0),
  "Map.get": row(mapGetRow, DEFER_DEPTH),
  "Map.new": row(() => ({ k: "map", e: [] }), 0),
  "Map.new:copy": row(mapCopyRow, KEEP_DEPTH),
  "Map.new:entries": row(mapOfEntriesRow, DEFER_DEPTH),
  "Set.new": row(() => ({ k: "set", a: [] }), 0),
  "Set.new:array": row(setOfArrayRow, DEFER_DEPTH),
  "Set.new:copy": row(setCopyRow, KEEP_DEPTH),
  "JSON.stringify": row(stringifyRow, READ_DEPTH),
  "JSON.parse": noReference("JSON.parse"),
  "Object.hasOwn:unknown": noReference("Object.hasOwn:unknown"),
  "Object.keys:unknown": noReference("Object.keys:unknown"),
  "Object.values:unknown": noReference("Object.values:unknown"),
  "Object.entries:record": row(ownEntriesRow, DEFER_DEPTH),
  "Object.keys:record": row(partOfPairsRow("keys"), 2 * DEFER_DEPTH),
  "Object.values:record": row(partOfPairsRow("values"), 2 * DEFER_DEPTH),
  "Object.hasOwn:record": row(hasOwnRow, 0),
  "Object.fromEntries:record": row(fromEntriesRow, INDEX_DEPTH),
  "Reflect.has:unknown": noReference("Reflect.has:unknown"),
  "globalThis.parseInt": row(parseIntRow, SETTLED),
  "globalThis.parseFloat": row(parseFloatRow, SETTLED),
  // The global `isNaN` / `isFinite` (T-P6-18): the form accepts a number only, whose ToNumber is itself.
  "globalThis.isNaN": row(isNaNRow, KIND_DEPTH),
  "globalThis.isFinite": row(isFiniteRow, KIND_DEPTH),
  "globalThis.String": row(toStringRow, 0),
  "globalThis.Number": row(toNumberRow, 0),
  "globalThis.Boolean": row(toBooleanRow, 0),
  "Error.new": noReference("Error.new"),
  // No value of the run is a `Date`: the `instanceof` type test (`expr/type-test.ts`) relies on it.
  "Date.UTC": noReference("Date.UTC"),
  "Date.new:time": noReference("Date.new:time"),
  "Date.new:copy": noReference("Date.new:copy"),
  "Date.timeValue": noReference("Date.timeValue"),
  "Date.getUTC": noReference("Date.getUTC"),
  "Date.setUTC": noReference("Date.setUTC"),
  "Date.getLocal": noReference("Date.getLocal"),
  "Date.setLocal": noReference("Date.setLocal"),
  "Date.new:parse": noReference("Date.new:parse"),
  "Date.parse": noReference("Date.parse"),
  "Date.now": noReference("Date.now"),
  "Date.new:now": noReference("Date.new:now"),
}

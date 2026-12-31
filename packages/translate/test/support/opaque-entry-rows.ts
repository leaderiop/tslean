import type { TsirType } from "@ts-lean/tsir"

/** The built-ins that stay opaque (T-BLT-21), read by two tests: `opaque-entries.test.ts` holds the catalogue, the form
 * selection and the translator to them, and `opaque-entries-parity-end-to-end.test.ts` the registry of the front end. */

/** The opaque list of the deleted file, verbatim (`git show 891e1d1e^:packages/translate/test/libcall-rows.test.ts`,
 * "an entry the facade has no faithful row for is opaque"): 13 ids. */
export const RECOVERED = [
  "lib:es/Array#prototype.join",
  "lib:es/Number#isFinite",
  "lib:es/Number#isInteger",
  "lib:es/Number#isNaN",
  "lib:es/Object#entries",
  "lib:es/Object#hasOwn",
  "lib:es/Object#keys",
  "lib:es/String#prototype.endsWith",
  "lib:es/String#prototype.includes",
  "lib:es/String#prototype.indexOf",
  "lib:es/String#prototype.slice",
  "lib:es/String#prototype.startsWith",
  "lib:es/String#prototype.trim",
] as const

/** The entries of that list a task modelled ON PURPOSE, each with its one form and the task that did: `Number.isFinite` /
 * `isInteger` / `isNaN` over a number are the `Number.*` forms onto the `TsLean.JsNum` predicates (T-P2-26); a string
 * needle in a string value is the `String.includes` form onto `TsLean.JsString.includes` (T-P0-78), and `trim` of a string
 * value the `String.trim` form onto `TsLean.JsString.trim` (T-P6-99). Every other entry stays opaque. */
export const INTERPRETED = ["lib:es/Number#isFinite", "lib:es/Number#isInteger", "lib:es/Number#isNaN", "lib:es/String#prototype.includes", "lib:es/String#prototype.trim"] as const
export const INTERPRETED_FORM: Readonly<Record<(typeof INTERPRETED)[number], string>> = {
  "lib:es/Number#isFinite": "Number.isFinite",
  "lib:es/Number#isInteger": "Number.isInteger",
  "lib:es/Number#isNaN": "Number.isNaN",
  "lib:es/String#prototype.includes": "String.includes",
  "lib:es/String#prototype.trim": "String.trim",
}

/** The entries T-P0-45 gave a form over an `unknown` value ONLY (`Object.hasOwn` / `keys` of the carrier, onto
 * `TsLean.Unknown`), and the one T-P6-46 gave a form over a string-keyed plain object ONLY (`Object.entries` of a
 * `Record<string, V>`, onto `TsLean.JsMap.ownEntries`), which T-P6-786 gave `hasOwn` and `keys` too: over a record (this table's calls) form selection still finds
 * none, so those calls stay opaque. */
export const UNKNOWN_ONLY: Readonly<Record<string, readonly string[]>> = { "lib:es/Object#hasOwn": ["Object.hasOwn:unknown", "Object.hasOwn:record"], "lib:es/Object#keys": ["Object.keys:unknown", "Object.keys:record"], "lib:es/Object#entries": ["Object.entries:record"] }

export const NUM: TsirType = { k: "num" }
export const STR: TsirType = { k: "str" }
export const BOOL: TsirType = { k: "bool" }
export const PATH = "input.ts"
const REC: TsirType = { k: "ref", decl: `t:${PATH}#R` } as TsirType
export const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false }) as TsirType
export const RECORD = { k: "record", id: `t:${PATH}#R`, name: "R", exact: true, fields: [{ name: "n", type: NUM, optional: false }] } as never

/** One formerly pinned entry: its registry id, the `x:` id the lowering gives its opaque external (the SPELLED owner:
 * `Number.isFinite` resolves to `NumberConstructor`, `lower-expr.test.ts`), and a typical call's types. */
export interface Entry {
  readonly lib: Exclude<(typeof RECOVERED)[number], (typeof INTERPRETED)[number]>
  readonly ext: string
  readonly receiver: TsirType | null
  readonly args: readonly TsirType[]
  readonly result: TsirType
}

export const TABLE: readonly Entry[] = [
  { lib: "lib:es/Array#prototype.join", ext: "x:es/Array#prototype.join", receiver: arrayOf(STR), args: [STR], result: STR },
  { lib: "lib:es/Object#entries", ext: "x:es/ObjectConstructor#entries", receiver: null, args: [REC], result: arrayOf({ k: "tuple", elems: [STR, NUM], readonly: false } as TsirType) },
  { lib: "lib:es/Object#hasOwn", ext: "x:es/ObjectConstructor#hasOwn", receiver: null, args: [REC, STR], result: BOOL },
  { lib: "lib:es/Object#keys", ext: "x:es/ObjectConstructor#keys", receiver: null, args: [REC], result: arrayOf(STR) },
  { lib: "lib:es/String#prototype.endsWith", ext: "x:es/String#prototype.endsWith", receiver: STR, args: [STR], result: BOOL },
  { lib: "lib:es/String#prototype.indexOf", ext: "x:es/String#prototype.indexOf", receiver: STR, args: [STR], result: NUM },
  { lib: "lib:es/String#prototype.slice", ext: "x:es/String#prototype.slice", receiver: STR, args: [NUM], result: STR },
  { lib: "lib:es/String#prototype.startsWith", ext: "x:es/String#prototype.startsWith", receiver: STR, args: [STR], result: BOOL },
]

import type { LibModelId, Origin } from "../schema.ts"

export type Placement = "instance" | "static" | "constructor" | "value"

export interface BuiltinRef {
  readonly owner: string
  readonly member: string
  readonly placement: Placement
  readonly family?: "TypedArray" | "Iterator"
  readonly spelledOwner: string
  readonly readonlyView: boolean
}

const TYPED_ARRAYS: ReadonlySet<string> = new Set([
  "Int8Array",
  "Uint8Array",
  "Uint8ClampedArray",
  "Int16Array",
  "Uint16Array",
  "Int32Array",
  "Uint32Array",
  "Float16Array",
  "Float32Array",
  "Float64Array",
  "BigInt64Array",
  "BigUint64Array",
])

const ITERATOR_OWNER = /(?:Iterator|Generator|IteratorObject)$/

const GRAMMAR = /^(lib|x):es\/([A-Za-z0-9_$.]+)#(prototype\.)?([A-Za-z0-9_$]+)$/

/** Canonicalise a spelled owner (D-03 §2, T-BLT-01 step 2): `Readonly(Array|Map|Set)`
 * drops its prefix with `readonlyView: true`; every `*Constructor` owner becomes its base
 * name; `CallableFunction`/`NewableFunction` become `Function`; the 12 typed arrays and
 * every `*Iterator`/`*Generator`/`*IteratorObject` owner keep their own spelling but gain a
 * `family`. */
function canonicalOwner(spelledOwner: string): { readonly owner: string; readonly readonlyView: boolean; readonly family?: "TypedArray" | "Iterator" } {
  const readonlyMatch = /^Readonly(Array|Map|Set)$/.exec(spelledOwner)
  if (readonlyMatch !== null) return { owner: readonlyMatch[1]!, readonlyView: true }
  if (spelledOwner === "CallableFunction" || spelledOwner === "NewableFunction") return { owner: "Function", readonlyView: false }
  const constructorMatch = /^(.+)Constructor$/.exec(spelledOwner)
  if (constructorMatch !== null) return { owner: constructorMatch[1]!, readonlyView: false }
  if (TYPED_ARRAYS.has(spelledOwner)) return { owner: spelledOwner, readonlyView: false, family: "TypedArray" }
  if (ITERATOR_OWNER.test(spelledOwner)) return { owner: spelledOwner, readonlyView: false, family: "Iterator" }
  return { owner: spelledOwner, readonlyView: false }
}

function placementOf(spelledOwner: string, member: string, hasPrototypePrefix: boolean): Placement {
  if (hasPrototypePrefix) return "instance"
  if (member === "constructor") return "constructor"
  if ((spelledOwner === "NaN" || spelledOwner === "Infinity" || spelledOwner === "undefined") && member === "value") return "value"
  return "static"
}

/** The only parser of `lib:es/…` / `x:es/…` ids (D-03 §2). `undefined` for `pkg:`,
 * `x:<pkg>/…`, `lib:ts/…` and anything else that does not match the grammar. */
export function builtinRef(id: string): BuiltinRef | undefined {
  const match = GRAMMAR.exec(id)
  if (match === null) return undefined
  const spelledOwner = match[2]!
  const hasPrototypePrefix = match[3] !== undefined
  const member = match[4]!
  const { owner, readonlyView, family } = canonicalOwner(spelledOwner)
  return { owner, member, placement: placementOf(spelledOwner, member, hasPrototypePrefix), ...(family !== undefined ? { family } : {}), spelledOwner, readonlyView }
}

/** From a resolved origin (`{ k: "lib", name: "es/NumberConstructor#isInteger" }`);
 * `undefined` for local/package origins or an origin whose name is not an ES id. */
export function builtinRefOfOrigin(origin: Origin): BuiltinRef | undefined {
  if (origin.k !== "lib") return undefined
  return builtinRef(`lib:${origin.name}`)
}

/** The only speller of constructor origin names: `"es/Map#constructor"` (the origin of a `new Map` target). */
export function constructorOriginName(owner: string): string {
  return `es/${owner}#constructor`
}

/** The only speller of constructor model ids: `"lib:es/Map#constructor"`. */
export function constructorModelId(owner: "Map" | "Set"): LibModelId {
  return `lib:${constructorOriginName(owner)}`
}

/** The only speller of canonical ES model ids from a catalogue ref: `"lib:es/Array#prototype.map"`. */
export function canonicalModelId(ref: Pick<BuiltinRef, "owner" | "member" | "placement">): LibModelId {
  return `lib:es/${ref.owner}#${ref.placement === "instance" ? "prototype." : ""}${ref.member}` as LibModelId
}

/** The owner of the global function bindings of the ES library (`parseInt`, `String`, …, ECMA-262 §19.2 and the
 * callable constructors §20–§22): the global object, whose properties a bare call reaches with no qualifier. */
export const GLOBAL_OWNER = "globalThis"

/** The only speller of global-binding origin names: `"es/globalThis#parseInt"` (the origin of a call `parseInt(s)` whose
 * callee is the library's own global, by symbol, never by its spelling). */
export function globalOriginName(name: string): string {
  return `es/${GLOBAL_OWNER}#${name}`
}

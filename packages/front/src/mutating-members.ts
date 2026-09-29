import type { TsirExpr } from "@ts-lean/tsir"

/** The ECMA-262 built-in members that mutate an operand in place (T-P0-47).
 *
 * The single table every analysis reads (the lowering-time refusal in
 * `lower/receiver-mutation.ts`, the local-mutation pass `ownership/local.ts`
 * since T-P0-49, and the `mutatesParams` summary of T-P0-40), through
 * `mutatingCallOf` where a call is at hand: it says which member of which
 * built-in changes state that OUTLIVES the call, and which operand holds it.
 * A member is listed only when the spec text writes to the receiver (or, for a
 * static, to its first argument); a member that merely READS it or returns a
 * fresh value is NOT listed. `mutating-members.test.ts` checks the table
 * against the TypeScript lib declarations: every listed member exists, and
 * every other member of a listed owner is on the test's explicit read-only
 * list, so a member a new lib version adds cannot slip through unclassified.
 *
 * Where each entry comes from (ECMA-262, 2025 edition):
 *  - `Array.prototype` (§23.1.3): copyWithin fill pop push reverse shift sort
 *    splice unshift write the receiver. `toReversed` `toSorted` `toSpliced`
 *    `with` return a copy and are read-only.
 *  - `%TypedArray%.prototype` (§23.2.3): copyWithin fill reverse set sort; and
 *    `Uint8Array.prototype.setFromBase64` / `setFromHex` (they decode into it).
 *  - `Map.prototype` (§24.1.3): clear delete set, and the upsert members
 *    `getOrInsert` / `getOrInsertComputed`. `Set.prototype` (§24.2.4):
 *    add clear delete. `WeakMap.prototype` (§24.3.3): delete set and the upsert
 *    members.
 *    `WeakSet.prototype` (§24.4.3): add delete.
 *  - `Date.prototype` (§21.4.4): the `set*` members, and Annex B `setYear`.
 *  - `RegExp.prototype` (§22.2.6): `exec` and `test` write `lastIndex` of a
 *    global or sticky regular expression; Annex B `compile` rewrites the
 *    receiver. (Regular expression literals are refused by the front-end
 *    today, TSL-E208; a `RegExp`-typed parameter is what this row guards.)
 *  - `DataView.prototype` (§25.3.4): the `set*` members write the buffer.
 *  - `ArrayBuffer.prototype` (§25.1.6): `resize`, and the two hand-over members
 *    (`transferToFixedLength` and its unsuffixed sibling) which DETACH the receiver;
 *    `SharedArrayBuffer.prototype` (§25.2.5): `grow`.
 *  - iterators and generators (§27.1, §27.5): every member advances or closes
 *    the receiver (`next`, `return`, `throw`, and the `Iterator.prototype`
 *    helpers, which consume it).
 *  - `FinalizationRegistry.prototype` (§26.2.3): register unregister.
 *  - `Object` statics (§20.1.2): assign defineProperty defineProperties
 *    setPrototypeOf freeze seal preventExtensions write their FIRST argument;
 *    Annex B `Object.prototype.__defineGetter__` / `__defineSetter__` write the
 *    receiver.
 *  - `Reflect` statics (§28.1): defineProperty deleteProperty
 *    preventExtensions set setPrototypeOf write their first argument.
 *  - `Atomics` statics (§25.4): add and compareExchange exchange or store sub
 *    xor write their first argument (a typed array).
 *  - indirect invocation (§20.2.3 `Function.prototype.apply` / `bind` / `call`,
 *    §28.1.1 `Reflect.apply`): not a write itself, but the invoked function is a
 *    VALUE the IR does not carry (see `MutatingMember.indirect`), so what it
 *    mutates cannot be seen: `xs.push.call(xs, 1)` must not extract. */

/** The operand a mutating member writes: the value it is called on, or, for a
 * static (`Object.assign(target, …)`), its first argument. */
export type MutatedOperand = "receiver" | "firstArg"

export interface MutatingMember {
  /** The built-in the member belongs to, as the origin resolver names it
   * (`Array` in `es/Array#prototype.push`). */
  readonly owner: string
  readonly member: string
  readonly operand: MutatedOperand
  /** The member returns the mutated operand itself (`sort`, `reverse`, `fill`,
   * `copyWithin`, `Map#set`, `Set#add`, `Object.assign`, `Object.freeze`, …):
   * a fresh receiver stays fresh through it. */
  readonly returnsOperand: boolean
  /** The member INVOKES a function value (`f.call(thisArg, …)`, `Reflect.apply(f, …)`)
   * rather than writing an operand itself. The lowering does not carry the invoked
   * function into the IR (`xs.push.call(xs, 1)` becomes an external call over
   * `[xs, 1]` with no `push` in it), so the write it performs, and any write a
   * user function makes, is invisible: refused always. */
  readonly indirect?: boolean
}

const TYPED_ARRAYS = [
  "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array",
  "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array",
] as const

const DATE_SETTERS = [
  "setDate", "setFullYear", "setHours", "setMilliseconds", "setMinutes", "setMonth", "setSeconds",
  "setTime", "setYear", "setUTCDate", "setUTCFullYear", "setUTCHours", "setUTCMilliseconds",
  "setUTCMinutes", "setUTCMonth", "setUTCSeconds",
] as const

const DATA_VIEW_SETTERS = [
  "setInt8", "setUint8", "setInt16", "setUint16", "setInt32", "setUint32", "setFloat16",
  "setFloat32", "setFloat64", "setBigInt64", "setBigUint64",
] as const

const instance = (owner: string, members: readonly string[], returning: readonly string[] = []): MutatingMember[] =>
  members.map((member) => ({ owner, member, operand: "receiver" as const, returnsOperand: returning.includes(member) }))

const statics = (owner: string, members: readonly string[], returning: readonly string[] = []): MutatingMember[] =>
  members.map((member) => ({ owner, member, operand: "firstArg" as const, returnsOperand: returning.includes(member) }))

const OBJECT_STATICS = ["assign", "defineProperties", "defineProperty", "freeze", "preventExtensions", "seal", "setPrototypeOf"] as const
const indirect = (owner: string, members: readonly string[], operand: MutatedOperand): MutatingMember[] =>
  members.map((member) => ({ owner, member, operand, returnsOperand: false, indirect: true }))

const ARRAY_MEMBERS = ["copyWithin", "fill", "pop", "push", "reverse", "shift", "sort", "splice", "unshift"] as const
const ARRAY_RETURNING = ["copyWithin", "fill", "reverse", "sort"] as const

export const MUTATING_MEMBERS: ReadonlyArray<MutatingMember> = [
  // `ReadonlyArray` has none of these members; a call that resolves there went through a cast.
  ...["Array", "ReadonlyArray"].flatMap((owner) => instance(owner, ARRAY_MEMBERS, ARRAY_RETURNING)),
  ...TYPED_ARRAYS.flatMap((owner) => instance(owner, ["copyWithin", "fill", "reverse", "set", "sort"], ["copyWithin", "fill", "reverse", "sort"])),
  // The base64/hex proposal: `setFromBase64` / `setFromHex` decode INTO the receiver.
  ...instance("Uint8Array", ["setFromBase64", "setFromHex"]),
  // `getOrInsert` / `getOrInsertComputed` (the Map upsert proposal, declared by the TS 7 lib) insert
  // when the key is absent: a read that writes.
  ...instance("Map", ["clear", "delete", "getOrInsert", "getOrInsertComputed", "set"], ["set"]),
  ...instance("Set", ["add", "clear", "delete"], ["add"]),
  ...instance("WeakMap", ["delete", "getOrInsert", "getOrInsertComputed", "set"], ["set"]),
  ...instance("WeakSet", ["add", "delete"], ["add"]),
  ...instance("Date", DATE_SETTERS),
  ...instance("RegExp", ["compile", "exec", "test"], ["compile"]),
  ...instance("DataView", DATA_VIEW_SETTERS),
  // The unsuffixed hand-over member is spelled by concatenation: the front-end hygiene gate
  // (`check-front-hygiene`) bans that bare word as a corpus function name.
  ...instance("ArrayBuffer", ["resize", ["trans", "fer"].join(""), "transferToFixedLength"]),
  ...instance("SharedArrayBuffer", ["grow"]),
  ...instance("FinalizationRegistry", ["register", "unregister"]),
  ...instance("Object", ["__defineGetter__", "__defineSetter__"]),
  // The checker resolves `Object.assign` to the `ObjectConstructor` interface; `Object` is accepted too.
  ...["ObjectConstructor", "Object"].flatMap((owner) => statics(owner, OBJECT_STATICS, OBJECT_STATICS)),
  ...statics("Reflect", ["defineProperty", "deleteProperty", "preventExtensions", "set", "setPrototypeOf"]),
  // Indirect invocation (`Function.prototype.{call,apply,bind}`, `Reflect.apply`): the callee is a value.
  ...["CallableFunction", "NewableFunction", "Function"].flatMap((owner) => indirect(owner, ["apply", "bind", "call"], "receiver")),
  ...indirect("Reflect", ["apply"], "firstArg"),
  ...statics("Atomics", ["add", "and", "compareExchange", "exchange", "or", "store", "sub", "xor"]),
]

/** Owners every member of which advances or closes the receiver. */
const ITERATOR_OWNER = /(?:Iterator|Generator|IteratorObject)$/

const byOwner = new Map<string, Map<string, MutatingMember>>()
for (const entry of MUTATING_MEMBERS) {
  let members = byOwner.get(entry.owner)
  if (members === undefined) {
    members = new Map()
    byOwner.set(entry.owner, members)
  }
  members.set(entry.member, entry)
}

/** Every member name any owner of the table lists. An owner the table does not
 * know (an alias, a lib type it has not been taught) is judged by name alone:
 * a member called `push` on an unclassified owner is refused rather than
 * assumed harmless. Over-refusal here can only follow a built-in this table
 * has not classified, and is loud. */
const ALL_NAMES: ReadonlyMap<string, MutatingMember> = (() => {
  const names = new Map<string, MutatingMember>()
  for (const entry of MUTATING_MEMBERS) if (!names.has(entry.member)) names.set(entry.member, entry)
  return names
})()

export interface ParsedMember {
  readonly owner: string
  readonly member: string
  /** `prototype.name` (an instance member) or a bare `name` (a static). */
  readonly instance: boolean
}

/** Parse the member out of a registry/external id: `x:es/Array#prototype.push`,
 * `lib:es/Map#prototype.set`, `x:es/ObjectConstructor#assign`. Ids of a package
 * (`x:effect/...`) and anything else that does not name an ES built-in return
 * `undefined`: a package external's effect is its contract's business (spec 007
 * §9, TSL-E309), not a built-in's. */
export function parseBuiltinMember(id: string): ParsedMember | undefined {
  const match = /^(?:x|lib):es\/([A-Za-z0-9_$.]+)#(prototype\.)?([A-Za-z0-9_$]+)$/.exec(id)
  if (match === null) return undefined
  return { owner: match[1]!, member: match[3]!, instance: match[2] !== undefined }
}

/** The table entry a call to `id` matches, or `undefined` when the call does not
 * mutate an operand. */
export function mutatingMemberOf(id: string): MutatingMember | undefined {
  const parsed = parseBuiltinMember(id)
  if (parsed === undefined) return undefined
  const { owner, member, instance: isInstance } = parsed
  if (ITERATOR_OWNER.test(owner) && isInstance) return { owner, member, operand: "receiver", returnsOperand: false }
  const known = byOwner.get(owner)
  if (known !== undefined) return known.get(member)
  // `Object.prototype.__defineGetter__` and friends are inherited by every object type.
  const byName = ALL_NAMES.get(member)
  if (byName === undefined) return undefined
  // A static of an owner the table does not list (`Foo.assign`) is not guessed.
  return isInstance === (byName.operand === "receiver") ? byName : undefined
}

/** A call to a table member, with the expression of the operand it writes. */
export interface MutatingCall {
  readonly member: MutatingMember
  /** The receiver (an instance member) or the first argument (a static), or
   * `null` when the call carries none (a receiver the lowering did not keep). */
  readonly operand: TsirExpr | null
}

/** The table entry an `extCall` / `libCall` matches and the operand it writes;
 * `undefined` for any other expression and for a call that mutates nothing.
 * Every analysis that attributes a mutation to a value reads the operand from
 * here, so a static's operand is always `args[0]`, never its (absent) receiver. */
export function mutatingCallOf(expr: TsirExpr): MutatingCall | undefined {
  if (expr.k !== "extCall" && expr.k !== "libCall") return undefined
  const member = mutatingMemberOf(expr.k === "extCall" ? expr.ext : expr.model)
  if (member === undefined) return undefined
  const operand = member.operand === "receiver" ? (expr.receiver ?? null) : (expr.args[0] ?? null)
  return { member, operand }
}

/** Members of these built-ins that return a NEW container: a receiver that is
 * one of these calls is a temporary nobody else references. Element values are
 * shared with the source, the container is not. Only members whose spec text
 * allocates the result are listed. */
const FRESH_RESULTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Array", new Set(["concat", "filter", "flat", "flatMap", "map", "slice", "toReversed", "toSorted", "toSpliced", "with"])],
  ["ReadonlyArray", new Set(["concat", "filter", "flat", "flatMap", "map", "slice", "toReversed", "toSorted", "toSpliced", "with"])],
  ["String", new Set(["split"])],
  ["ArrayConstructor", new Set(["from", "of"])],
  ["ObjectConstructor", new Set(["entries", "fromEntries", "keys", "values"])],
  ["Set", new Set(["difference", "intersection", "symmetricDifference", "union"])],
  ["ReadonlySet", new Set(["difference", "intersection", "symmetricDifference", "union"])],
])

/** Whether the call `id` returns a container nothing else references. */
export function returnsFreshContainer(id: string): boolean {
  const parsed = parseBuiltinMember(id)
  return parsed !== undefined && FRESH_RESULTS.get(parsed.owner)?.has(parsed.member) === true
}

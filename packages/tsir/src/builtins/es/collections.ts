import { registerArea } from "../catalogue.ts"
import type { BuiltinFacts, RowSeed } from "../catalogue.ts"
import { classified, GROUP_BY_CALLBACK } from "./members.ts"

/** `getOrInsert(key, value)` stores both arguments (TC39 proposal-upsert). Map's twin is ported in
 * `catalogue.ts`'s `VALUE_ARGS`; WeakMap's was missing (a stored key and value with no flow). */
const GET_OR_INSERT = { valueArgs: [{ arg: 0, rest: false, into: "key" }, { arg: 1, rest: false, into: "value" }] } as const satisfies Partial<BuiltinFacts>
/** `getOrInsertComputed(key, callbackfn)` stores `key`, then `callbackfn(key)`'s result as the value
 * and returns it: the key flows into the callback's only parameter and the callback's result is the
 * call's result. (The "stored as the entry's value" edge has no `FlowTarget` for a callback result;
 * the writer retains its arguments, so the callback is retained conservatively.) */
const GET_OR_INSERT_COMPUTED = {
  valueArgs: [{ arg: 0, rest: false, into: "key" }],
  callbacks: [{ arg: 1, params: ["key"], result: "result" }],
} as const satisfies Partial<BuiltinFacts>

const rows: RowSeed[] = [
  { owner: "Set", member: "has", placement: "instance", facts: {}, forms: ["Set.has"], spec: "ECMA-262 §24.2.3.7" },
  { owner: "ReadonlySet", member: "has", placement: "instance", facts: {}, forms: ["Set.has"], spec: "ECMA-262 §24.2.3.7" },
  // `ReadonlyMap#has` and `ReadonlyMap#get` are these rows too (`builtinRef` reads the read-only view as its owner).
  { owner: "Map", member: "has", placement: "instance", facts: {}, forms: ["Map.has"], spec: "ECMA-262 §24.1.3.7" },
  { owner: "Map", member: "get", placement: "instance", facts: {}, forms: ["Map.get"], spec: "ECMA-262 §24.1.3.6" },
  // The constructors have no entry in the throw table (a non-iterable argument is a TypeError, an iterable one runs its
  // iterator). A `libCall` is judged by its selected FORM (`libCallThrows`),
  // and the modelled forms cannot throw: `new Map()`, `new Map(m)` (a Map of the same key type),
  // `new Map(entries)` (an array of [K, V] tuples), `new Set()`, `new Set(xs)` (an array) and `new Set(s)` (a Set of the
  // same element type). Every other argument (a string, an iterator, a non-array iterable, a mismatched element type) is
  // refused by the forms' `accepts` with the argument's kind (D-03 §4, T-BLT-08).
  { owner: "Map", member: "constructor", placement: "constructor", facts: {}, forms: ["Map.new", "Map.new:copy", "Map.new:entries"], spec: "ECMA-262 §24.1.1.1" },
  { owner: "Set", member: "constructor", placement: "constructor", facts: {}, forms: ["Set.new", "Set.new:array", "Set.new:copy"], spec: "ECMA-262 §24.2.1.1" },
]

// Every other member the pinned lib declares on Map/ReadonlyMap/MapConstructor,
// Set/ReadonlySet/SetConstructor, WeakMap and WeakSet (and their constructors).
// `getOrInsert` / `getOrInsertComputed`: TC39 proposal-upsert.
registerArea(
  classified(rows, [
    { owner: "Map", placement: "instance", spec: "ECMA-262 §24.1.3 Properties of the Map Prototype Object", names: "clear delete entries forEach get has keys set size values" },
    { owner: "Map", placement: "instance", spec: "TC39 proposal-upsert (Map.prototype.getOrInsert)", names: "getOrInsert" },
    { owner: "Map", placement: "instance", spec: "TC39 proposal-upsert (Map.prototype.getOrInsertComputed)", names: "getOrInsertComputed", facts: GET_OR_INSERT_COMPUTED },
    { owner: "Map", placement: "static", spec: "ECMA-262 §24.1.2 Properties of the Map Constructor", names: "groupBy", facts: GROUP_BY_CALLBACK },
    {
      owner: "Set",
      placement: "instance",
      spec: "ECMA-262 §24.2.4 Properties of the Set Prototype Object",
      names: "add clear delete difference entries forEach has intersection isDisjointFrom isSubsetOf isSupersetOf keys size symmetricDifference union values",
    },
    { owner: "WeakMap", placement: "instance", spec: "ECMA-262 §24.3.3 Properties of the WeakMap Prototype Object", names: "delete get has set" },
    { owner: "WeakMap", placement: "instance", spec: "TC39 proposal-upsert (WeakMap.prototype.getOrInsert)", names: "getOrInsert", facts: GET_OR_INSERT },
    { owner: "WeakMap", placement: "instance", spec: "TC39 proposal-upsert (WeakMap.prototype.getOrInsertComputed)", names: "getOrInsertComputed", facts: GET_OR_INSERT_COMPUTED },
    { owner: "WeakMap", placement: "constructor", spec: "ECMA-262 §24.3.1 The WeakMap Constructor", names: "constructor" },
    { owner: "WeakSet", placement: "instance", spec: "ECMA-262 §24.4.3.1 WeakSet.prototype.add", names: "add", facts: { valueArgs: [{ arg: 0, rest: false, into: "element" }] } },
    { owner: "WeakSet", placement: "instance", spec: "ECMA-262 §24.4.3 Properties of the WeakSet Prototype Object", names: "delete has" },
    { owner: "WeakSet", placement: "constructor", spec: "ECMA-262 §24.4.1 The WeakSet Constructor", names: "constructor" },
  ]),
)

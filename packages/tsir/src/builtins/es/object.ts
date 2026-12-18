import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { classified, GROUP_BY_CALLBACK, VALUE_OF_OPERAND } from "./members.ts"

// `Object`, `Reflect`, `JSON`, `Function`: no member of these owners has a
// translator facade row but `JSON.stringify` (T-P5-06, the `JSON.stringify`
// form: one argument whose type `jsonStringifyRejection` admits) and
// `JSON.parse` (T-P5-09, the `JSON.parse` form: one string argument, the
// result `unknown` or a cast target `jsonParseShape` admits). Every
// fact that matters — the mutating `Object`/`Reflect` statics, the reflective
// reads (`Object.keys`/`hasOwn`/…, `Reflect.get`/`has`/…, `JSON.stringify`),
// the realm-refused operations (`Object.defineProperty`, `Reflect.get`, …),
// the indirect `Function`/`CallableFunction`/`NewableFunction` invocations —
// is ported into `catalogue.ts`'s cross-cutting tables (the single source each
// fact belongs to, since several of them name BOTH an `Object` static and a
// `Reflect` function side by side). Each lib member is nevertheless listed
// here, so adding one to the lib fails `builtins-lib.test.ts` until classified.
const rows: RowSeed[] = [
  { owner: "JSON", member: "stringify", placement: "static", facts: {}, forms: ["JSON.stringify"], spec: "ECMA-262 §25.5.2 JSON.stringify" },
  { owner: "JSON", member: "parse", placement: "static", facts: {}, forms: ["JSON.parse"], spec: "ECMA-262 §25.5.1 JSON.parse" },
  // T-P0-45: the own-key reads of an `unknown` value narrowed to an object (the carrier's `obj` payload). Non-throwing reads,
  // as the rest of their group below.
  { owner: "Object", member: "hasOwn", placement: "static", facts: { throws: { k: "never" } }, forms: ["Object.hasOwn:unknown"], spec: "ECMA-262 §20.1.2.13 Object.hasOwn" },
  { owner: "Object", member: "keys", placement: "static", facts: { throws: { k: "never" } }, forms: ["Object.keys:unknown"], spec: "ECMA-262 §20.1.2.18 Object.keys" },
  { owner: "Object", member: "values", placement: "static", facts: { throws: { k: "never" } }, forms: ["Object.values:unknown"], spec: "ECMA-262 §20.1.2.23 Object.values" },
  // T-P6-46: the own-key pairs of a string-keyed plain object (`Record<string, V>`), and the plain object an array of
  // `[string, V]` pairs builds. `entries` keeps its group's facts (a non-throwing read, below); `fromEntries` keeps the
  // conservative facts for the opaque calls (an iterable argument may run user code), and its form throws nothing.
  { owner: "Object", member: "entries", placement: "static", facts: { throws: { k: "never" } }, forms: ["Object.entries:record"], spec: "ECMA-262 §20.1.2.5 Object.entries" },
  { owner: "Object", member: "fromEntries", placement: "static", facts: {}, forms: ["Object.fromEntries:record"], spec: "ECMA-262 §20.1.2.7 Object.fromEntries" },
  // T-P0-77: `k in v` of an `unknown` value narrowed to an object is HasProperty, the operation of `Reflect.has` (the object
  // first, the key second). Only the `in` operator reaches the form: the row stays realm-refused for a source call (TSL-E310).
  // HasProperty of an object never throws under the realm assumptions (no Proxy `has` trap) and keeps neither operand.
  { owner: "Reflect", member: "has", placement: "static", facts: { throws: { k: "never" }, retainsArgs: false }, forms: ["Reflect.has:unknown"], spec: "ECMA-262 §28.1.9 Reflect.has, §13.10.1 the `in` operator" },
]

registerArea(
  classified(rows, [
    { owner: "Object", placement: "instance", spec: "ECMA-262 §20.1.3 Properties of the Object Prototype Object", names: "constructor hasOwnProperty isPrototypeOf propertyIsEnumerable toLocaleString toString" },
    { owner: "Object", placement: "instance", spec: "ECMA-262 §B.2.2.2 Object.prototype.__defineGetter__ and §B.2.2.3 __defineSetter__ (Annex B; the TypeScript lib does not declare them, the module-state scan matches them by name)", names: "__defineGetter__ __defineSetter__" },
    { owner: "Object", placement: "instance", spec: "ECMA-262 §20.1.3.7 Object.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    {
      owner: "Object",
      placement: "static",
      spec: "ECMA-262 §20.1.2 Properties of the Object Constructor",
      names:
        "assign create defineProperties defineProperty freeze getOwnPropertyDescriptor getOwnPropertyDescriptors getOwnPropertySymbols getPrototypeOf is preventExtensions seal setPrototypeOf",
    },
    // The statics that only read their operand (`local.ts#NON_RETAINING_OBJECT_STATICS`) keep nothing, and
    // ToObject (ECMA-262 §7.1.18) can only throw for `null` / `undefined`, which a well-typed object
    // operand is not: the old `externalMayThrow` classifies them as non-throwing reads, as does this row.
    // (`conservativeFacts` carried the non-retaining half only, leaving them `always`.)
    {
      owner: "Object",
      placement: "static",
      spec: "ECMA-262 §20.1.2 Properties of the Object Constructor (getOwnPropertyNames, isExtensible, isFrozen, isSealed)",
      names: "getOwnPropertyNames isExtensible isFrozen isSealed",
      facts: { throws: { k: "never" } },
    },
    { owner: "Object", placement: "static", spec: "ECMA-262 §20.1.2.11 Object.groupBy", names: "groupBy", facts: GROUP_BY_CALLBACK },
    { owner: "Object", placement: "constructor", spec: "ECMA-262 §20.1.1 The Object Constructor", names: "constructor" },
    {
      owner: "Reflect",
      placement: "static",
      spec: "ECMA-262 §28.1 The Reflect Object",
      names: "apply construct defineProperty deleteProperty get getOwnPropertyDescriptor getPrototypeOf isExtensible ownKeys preventExtensions setPrototypeOf",
    },
    { owner: "Reflect", placement: "static", spec: "ECMA-262 §28.1.12 Reflect.set (stores the value, index 2)", names: "set", facts: { valueArgs: [{ arg: 2, rest: false, into: "value" }] } },
    { owner: "Function", placement: "instance", spec: "ECMA-262 §20.2.3 Properties of the Function Prototype Object", names: "apply bind call toString" },
    { owner: "Function", placement: "instance", spec: "ECMA-262 §20.2.4 Properties of Function Instances", names: "length name prototype" },
    { owner: "Function", placement: "instance", spec: "ECMA-262 §10.2.4 AddRestrictedFunctionProperties (Function.prototype.caller / arguments)", names: "arguments caller" },
    { owner: "Function", placement: "constructor", spec: "ECMA-262 §20.2.1 The Function Constructor", names: "constructor" },
  ]),
)

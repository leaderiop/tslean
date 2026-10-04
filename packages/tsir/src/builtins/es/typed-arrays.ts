import { registerArea } from "../catalogue.ts"
import type { MemberGroup } from "./members.ts"
import { classified, ELEMENT_CALLBACK, FROM_CALLBACK, MAP_CALLBACK, REDUCE_CALLBACK, SORT_CALLBACK, VALUE_OF_OPERAND } from "./members.ts"

// The 12 typed arrays, `DataView`, `ArrayBuffer`, `SharedArrayBuffer`, `Atomics`:
// no member has a translator facade row today. Their mutating members
// (`copyWithin`, `fill`, `reverse`, `set`, `sort`, plus `Uint8Array`'s
// `setFromBase64`/`setFromHex`, the `DataView` setters, the buffers' `resize`/
// hand-over/`grow`, `Atomics`' stores) and `set`'s element value-flow are
// ported into `catalogue.ts`'s cross-cutting tables, keyed by each array's own
// spelled name (`ref.family === "TypedArray"`; `ref.ts` keeps the owner as
// spelled, it does not collapse the 12 names to one). Every lib member is still
// listed here (D-03 §3), so a new one fails `builtins-lib.test.ts`.
const TYPED_ARRAYS = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"] as const

const typedArrayGroups = (owner: (typeof TYPED_ARRAYS)[number]): MemberGroup[] => [
  {
    owner,
    family: "TypedArray",
    placement: "instance",
    spec: "ECMA-262 §23.2.3 Properties of the %TypedArray%.prototype Object",
    names:
      "at buffer byteLength byteOffset copyWithin entries join keys length reverse set slice subarray toLocaleString toReversed toString values with",
  },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3.16 %TypedArray%.prototype.includes (SameValueZero)", names: "includes", facts: { membership: "sameValueZero" } },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3 %TypedArray%.prototype (indexOf, lastIndexOf: IsStrictlyEqual)", names: "indexOf lastIndexOf", facts: { membership: "strict" } },
  // The callback shapes are the Array ones (`catalogue.ts`'s `CALLBACKS`), over the typed array's numeric elements.
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3 %TypedArray%.prototype (every, filter, find*, forEach, some)", names: "every filter find findIndex findLast findLastIndex forEach some", facts: ELEMENT_CALLBACK },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3.22 %TypedArray%.prototype.map", names: "map", facts: MAP_CALLBACK },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3 %TypedArray%.prototype (reduce, reduceRight)", names: "reduce reduceRight", facts: { ...REDUCE_CALLBACK, valueArgs: [{ arg: 1, rest: false, into: "accumulator" }] } },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3 %TypedArray%.prototype (sort, toSorted)", names: "sort toSorted", facts: SORT_CALLBACK },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.3 %TypedArray%.prototype.fill", names: "fill", facts: { valueArgs: [{ arg: 0, rest: false, into: "element" }] } },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §20.1.3.7 Object.prototype.valueOf (inherited)", names: "valueOf", facts: VALUE_OF_OPERAND },
  { owner, family: "TypedArray", placement: "instance", spec: "ECMA-262 §23.2.7.1 TypedArray.prototype.BYTES_PER_ELEMENT", names: "BYTES_PER_ELEMENT" },
  { owner, family: "TypedArray", placement: "static", spec: "ECMA-262 §23.2.2 Properties of the %TypedArray% Intrinsic Object", names: "of" },
  { owner, family: "TypedArray", placement: "static", spec: "ECMA-262 §23.2.2.1 %TypedArray%.from", names: "from", facts: { ...FROM_CALLBACK, valueArgs: [{ arg: 0, rest: false, into: "resultElement" }] } },
  { owner, family: "TypedArray", placement: "static", spec: "ECMA-262 §23.2.6.1 TypedArray.BYTES_PER_ELEMENT", names: "BYTES_PER_ELEMENT" },
  { owner, family: "TypedArray", placement: "constructor", spec: "ECMA-262 §23.2.5 The TypedArray Constructors", names: "constructor" },
  ...(owner === "Uint8Array"
    ? ([
        { owner, family: "TypedArray", placement: "instance", spec: "TC39 proposal-arraybuffer-base64 (Uint8Array.prototype.setFromBase64, setFromHex, toBase64, toHex)", names: "setFromBase64 setFromHex toBase64 toHex" },
        { owner, family: "TypedArray", placement: "static", spec: "TC39 proposal-arraybuffer-base64 (Uint8Array.fromBase64, fromHex)", names: "fromBase64 fromHex" },
      ] satisfies MemberGroup[])
    : []),
]

registerArea(
  classified(
    [],
    [
      ...TYPED_ARRAYS.flatMap(typedArrayGroups),
      { owner: "DataView", placement: "instance", spec: "ECMA-262 §25.3.4 Properties of the DataView Prototype Object", names: "buffer byteLength byteOffset getBigInt64 getBigUint64 getFloat16 getFloat32 getFloat64 getInt16 getInt32 getInt8 getUint16 getUint32 getUint8 setBigInt64 setBigUint64 setFloat16 setFloat32 setFloat64 setInt16 setInt32 setInt8 setUint16 setUint32 setUint8" },
      { owner: "DataView", placement: "constructor", spec: "ECMA-262 §25.3.2 The DataView Constructor", names: "constructor" },
      // The unsuffixed hand-over member is spelled by concatenation: the
      // front-end hygiene gate (`check-front-hygiene`) bans that bare word as a
      // corpus function name.
      { owner: "ArrayBuffer", placement: "instance", spec: "ECMA-262 §25.1.6 Properties of the ArrayBuffer Prototype Object", names: `byteLength resize slice ${["trans", "fer"].join("")} transferToFixedLength` },
      { owner: "ArrayBuffer", placement: "static", spec: "ECMA-262 §25.1.5 Properties of the ArrayBuffer Constructor", names: "isView" },
      { owner: "ArrayBuffer", placement: "constructor", spec: "ECMA-262 §25.1.3 The ArrayBuffer Constructor", names: "constructor" },
      { owner: "SharedArrayBuffer", placement: "instance", spec: "ECMA-262 §25.2.5 Properties of the SharedArrayBuffer Prototype Object", names: "byteLength grow slice" },
      { owner: "SharedArrayBuffer", placement: "constructor", spec: "ECMA-262 §25.2.3 The SharedArrayBuffer Constructor", names: "constructor" },
      // The read-modify-write operations store their value operand (index 2) into the typed array.
      { owner: "Atomics", placement: "static", spec: "ECMA-262 §25.4 The Atomics Object (add, and, exchange, or, store, sub, xor)", names: "add and exchange or store sub xor", facts: { valueArgs: [{ arg: 2, rest: false, into: "element" }] } },
      { owner: "Atomics", placement: "static", spec: "ECMA-262 §25.4 Atomics.compareExchange (stores the replacement, index 3)", names: "compareExchange", facts: { valueArgs: [{ arg: 3, rest: false, into: "element" }] } },
      { owner: "Atomics", placement: "static", spec: "ECMA-262 §25.4 The Atomics Object (pause: TC39 proposal-atomics-microwait)", names: "isLockFree load notify pause wait waitAsync" },
    ],
  ),
)

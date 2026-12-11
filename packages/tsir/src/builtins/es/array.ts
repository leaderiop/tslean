import { registerArea } from "../catalogue.ts"
import type { BuiltinFacts, RowSeed } from "../catalogue.ts"
import { classified, FROM_CALLBACK, REDUCE_CALLBACK, THROWS_ALWAYS } from "./members.ts"

const instance = (owner: "Array" | "ReadonlyArray", member: string, forms: readonly string[], spec: string, facts: Partial<BuiltinFacts> = {}): RowSeed => ({
  owner,
  member,
  placement: "instance",
  facts,
  forms,
  spec,
})

const rows: RowSeed[] = []
for (const owner of ["Array", "ReadonlyArray"] as const) {
  rows.push(
    instance(owner, "map", ["Array.map", "Array.map:idx"], "ECMA-262 §23.1.3.21"),
    instance(owner, "filter", ["Array.filter", "Array.filter:idx"], "ECMA-262 §23.1.3.9"),
    instance(owner, "find", ["Array.find", "Array.find:idx"], "ECMA-262 §23.1.3.10"),
    instance(owner, "some", ["Array.some", "Array.some:idx"], "ECMA-262 §23.1.3.31"),
    instance(owner, "every", ["Array.every", "Array.every:idx"], "ECMA-262 §23.1.3.7"),
    // The fold's callback is argument 0 and its seed argument 1. BLT-01's cross-cutting table put the
    // callback at argument 1, the seed's position (builtins-lib.test.ts's "no position is both a
    // callback and a value flow" caught it); this row restates it as `exact.ts#interimLibraryFlowFacts` (T-FLOW-04) reads it.
    instance(owner, "reduce", ["Array.reduce", "Array.reduce:idx"], "ECMA-262 §23.1.3.24", REDUCE_CALLBACK),
    instance(owner, "flat", ["Array.flat"], "ECMA-262 §23.1.3.12"),
    instance(owner, "slice", ["Array.slice"], "ECMA-262 §23.1.3.27"),
    // An element reader: the result relation is the catalogue's own (`ELEMENT_READERS`, an element of the receiver).
    instance(owner, "at", ["Array.at"], "ECMA-262 §23.1.3.1"),
    instance(owner, "concat", ["Array.concat"], "ECMA-262 §23.1.3.2"),
    instance(owner, "includes", ["Array.includes:unknown", "Array.includes:num"], "ECMA-262 §23.1.3.16"),
    instance(owner, "indexOf", ["Array.indexOf:num"], "ECMA-262 §23.1.3.17"),
    // T-P2-53: `toSorted` sorts a copy, so `ReadonlyArray` has it too (`sort` writes its receiver and is `Array`'s only).
    instance(owner, "toSorted", ["Array.toSorted:default", "Array.toSorted:cmp"], "ECMA-262 §23.1.3.34"),
  )
}
rows.push(instance("Array", "sort", ["Array.sort:default", "Array.sort:cmp"], "ECMA-262 §23.1.3.30"))
rows.push({ owner: "Array", member: "isArray", placement: "static", facts: {}, forms: ["Array.isArray"], spec: "ECMA-262 §23.1.2.2" })

// Every other member the pinned lib declares on `Array` / `ReadonlyArray` /
// `ArrayConstructor` (the canonical owner `Array` merges the three spellings;
// `ReadonlyArray` lacks the mutators, as the lib test records per spelling).
// `Array.of` is a pure factory (the non-retaining classification of its
// owner holds); `Array.from` / `fromAsync` / the constructor can throw (a `RangeError` for an array-like of length 2 ** 32, an invalid
// `new Array(n)`), exactly as the old `THROWING_READS` classified `ArrayConstructor`.
registerArea(
  classified(rows, [
    { owner: "Array", placement: "instance", spec: "ECMA-262 §23.1.3.25 Array.prototype.reduceRight", names: "reduceRight", facts: REDUCE_CALLBACK },
    {
      owner: "Array",
      placement: "instance",
      spec: "ECMA-262 §23.1.3 Properties of the Array Prototype Object",
      names:
        "copyWithin entries fill findIndex findLast findLastIndex flatMap forEach join keys lastIndexOf pop push reverse shift splice toLocaleString toReversed toSpliced toString unshift values with",
    },
    { owner: "Array", placement: "instance", spec: "ECMA-262 §23.1.3 Properties of the Array Prototype Object", names: "length" },
    { owner: "Array", placement: "static", spec: "ECMA-262 §23.1.2 Properties of the Array Constructor", names: "of" },
    { owner: "Array", placement: "static", spec: "ECMA-262 §23.1.2.1 Array.from", names: "from", facts: { ...THROWS_ALWAYS, ...FROM_CALLBACK } },
    {
      owner: "Array",
      placement: "static",
      spec: "TC39 proposal-array-from-async (Array.fromAsync, ES2026): the callback runs after the call returns",
      names: "fromAsync",
      facts: { ...THROWS_ALWAYS, ...FROM_CALLBACK, callbacksRunSynchronously: false },
    },
    { owner: "Array", placement: "constructor", spec: "ECMA-262 §23.1.1 The Array Constructor", names: "constructor", facts: THROWS_ALWAYS },
  ]),
)

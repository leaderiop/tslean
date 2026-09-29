import type { LibraryModelEntry } from "./index.ts"

// STATUS CONTRACT (T-P0-30). `modelled` means the translator has a row that
// lowers the entry onto the TsLean facade (`LIB_CALL_TABLE`,
// packages/translate/src/expr.ts): the lowering emits a `libCall`, and only for
// the argument shapes the row models (a call shape it does not model stays an
// opaque external, `unmodelledCallShape`). `opaque` means the facade has no
// faithful row yet: the call lowers to the opaque external (`extCall`), never
// to a `libCall` that would name a facade function that does not exist. A test
// (packages/translate/test/libcall-rows.test.ts) checks both directions over
// the whole registry.
const method = (
  owner: "Array" | "ReadonlyArray" | "Set" | "ReadonlySet" | "String",
  name: string,
  arity: number,
  throws?: "TypeError" | "RangeError",
  status: "modelled" | "opaque" = "modelled",
): LibraryModelEntry => ({
  id: `lib:es/${owner}#prototype.${name}`,
  kind: "method",
  arity,
  status,
  throws,
})

const fn = (owner: "Math" | "Number" | "Object", name: string, arity: number, status: "modelled" | "opaque" = "modelled"): LibraryModelEntry => ({
  id: `lib:es/${owner}#${name}`,
  kind: "fn",
  arity,
  status,
})

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  method("Array", "map", 1),
  method("Array", "filter", 1),
  method("Array", "find", 1),
  method("Array", "some", 1),
  method("Array", "every", 1),
  // `reduce` carries no `throws`: the only libCall form is `reduce(f, init)`, which
  // never throws a TypeError (the empty-array TypeError belongs to the
  // no-initial-value form, and that form is lowered to the opaque external, whose
  // thrown type is the unknown one). Attaching the TypeError to the libCall made
  // every function that folds with an initial value throw (T-P0-30).
  method("Array", "reduce", 2),
  method("Array", "flat", 0),
  // The read-only array type carries the same methods (`ReadonlyArray<T>` is
  // the corpus's usual parameter type): the checker resolves the call through
  // `ReadonlyArray`, so its origin names that owner (T-P0-29).
  method("ReadonlyArray", "flat", 0),
  method("ReadonlyArray", "map", 1),
  method("ReadonlyArray", "filter", 1),
  method("ReadonlyArray", "find", 1),
  method("ReadonlyArray", "some", 1),
  method("ReadonlyArray", "every", 1),
  method("ReadonlyArray", "reduce", 2),
  method("Array", "slice", 0),
  method("Array", "concat", 0),
  method("Array", "includes", 1),
  method("Array", "indexOf", 1),
  method("Array", "join", 0, undefined, "opaque"),
  method("String", "slice", 0, undefined, "opaque"),
  method("String", "indexOf", 1, undefined, "opaque"),
  method("String", "startsWith", 1, undefined, "opaque"),
  method("String", "endsWith", 1, undefined, "opaque"),
  method("String", "includes", 1, undefined, "opaque"),
  // `Set.prototype.has` (ECMA-262 §24.2.3.7): the row is `TsLean.JsSet.has`
  // (`hasM` over numbers), applied to the key the element type names.
  method("Set", "has", 1),
  method("ReadonlySet", "has", 1),
  method("String", "split", 0),
  method("String", "trim", 0, undefined, "opaque"),
  fn("Math", "floor", 1),
  fn("Math", "min", 2),
  fn("Math", "max", 2),
  fn("Math", "abs", 1),
  fn("Number", "isInteger", 1, "opaque"),
  fn("Number", "isFinite", 1, "opaque"),
  fn("Number", "isNaN", 1, "opaque"),
  fn("Object", "keys", 1, "opaque"),
  fn("Object", "entries", 1, "opaque"),
  fn("Object", "hasOwn", 2, "opaque"),
]

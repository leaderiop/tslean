import type { LibraryModelEntry } from "./index.ts"

const method = (owner: "Array" | "ReadonlyArray" | "String", name: string, arity: number, throws?: "TypeError" | "RangeError"): LibraryModelEntry => ({
  id: `lib:es/${owner}#prototype.${name}`,
  kind: "method",
  arity,
  status: "modelled",
  throws,
})

const fn = (owner: "Math" | "Number" | "Object", name: string, arity: number): LibraryModelEntry => ({
  id: `lib:es/${owner}#${name}`,
  kind: "fn",
  arity,
  status: "modelled",
})

export const areaEntries: ReadonlyArray<LibraryModelEntry> = [
  method("Array", "map", 1),
  method("Array", "filter", 1),
  method("Array", "find", 1),
  method("Array", "some", 1),
  method("Array", "every", 1),
  method("Array", "reduce", 2, "TypeError"),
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
  method("Array", "slice", 0),
  method("Array", "concat", 0),
  method("Array", "includes", 1),
  method("Array", "indexOf", 1),
  method("Array", "join", 0),
  method("String", "slice", 0),
  method("String", "indexOf", 1),
  method("String", "startsWith", 1),
  method("String", "endsWith", 1),
  method("String", "includes", 1),
  method("String", "split", 0),
  method("String", "trim", 0),
  fn("Math", "floor", 1),
  fn("Math", "min", 2),
  fn("Math", "max", 2),
  fn("Math", "abs", 1),
  fn("Number", "isInteger", 1),
  fn("Number", "isFinite", 1),
  fn("Number", "isNaN", 1),
  fn("Object", "keys", 1),
  fn("Object", "entries", 1),
  fn("Object", "hasOwn", 2),
]

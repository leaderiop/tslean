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
  // The read-only forms of the same rows (T-P2-30): `ReadonlyArray<T>` declares
  // its own `slice`/`concat`/`includes`/`indexOf`, so a call on a read-only
  // receiver resolves to this owner.
  method("ReadonlyArray", "slice", 0),
  method("ReadonlyArray", "concat", 0),
  method("ReadonlyArray", "includes", 1),
  method("ReadonlyArray", "indexOf", 1),
  method("Array", "join", 0, undefined, "opaque"),
  // `Array.prototype.sort` (ECMA-262 §23.1.3.30, T-P2-29): `sort()` over
  // strings (`sortDefaultStr`, UTF-16 code-unit order) or numbers
  // (`sortDefault`, `String(x)` keys), and `sort(cmp)` (`TsLean.Array.sort`,
  // exact on a consistent comparator, a model failure otherwise). The in-place
  // update is legal only on a fresh receiver (receiver-mutation.ts, TSL-E313),
  // so the functional result is the whole effect. No `throws`: a comparator's
  // exception is a model failure, not a JS throw (EL-COMP-014 §7).
  method("Array", "sort", 0),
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
  // The facade rows of the remaining modelled members (T-P2-20). The rows are the
  // EL-COMP-006 §3.1 tables: ints pass through `ceil`/`trunc`/`round`, NaN and the
  // infinities are fixpoints, a `frac` fails `nonIntegral`; `sign` folds -0 to 0 (§2);
  // `pow` is exact for safe integer bases and non-negative exponents with a safe
  // result and fails `unsupported` for every other shape (NaN ** 0, 1 ** Infinity,
  // negative or fractional exponents), never a wrong value.
  fn("Math", "ceil", 1),
  fn("Math", "trunc", 1),
  fn("Math", "round", 1),
  fn("Math", "sign", 1),
  fn("Math", "pow", 2),
  fn("Number", "isInteger", 1, "opaque"),
  fn("Number", "isFinite", 1, "opaque"),
  fn("Number", "isNaN", 1, "opaque"),
  fn("Object", "keys", 1, "opaque"),
  fn("Object", "entries", 1, "opaque"),
  fn("Object", "hasOwn", 2, "opaque"),
]

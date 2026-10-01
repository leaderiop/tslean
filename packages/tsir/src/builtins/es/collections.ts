import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

const rows: RowSeed[] = [
  { owner: "Set", member: "has", placement: "instance", facts: {}, forms: ["Set.has"], spec: "ECMA-262 §24.2.3.7" },
  { owner: "ReadonlySet", member: "has", placement: "instance", facts: {}, forms: ["Set.has"], spec: "ECMA-262 §24.2.3.7" },
  // Today's constructor behaviour: the no-argument form (`new Map()`); the copy
  // and entries-iterable forms are declared in the `FormId` union (T-BLT-08's
  // scope) but have no `CallForm` yet.
  { owner: "Map", member: "constructor", placement: "constructor", facts: {}, forms: ["Map.new"], spec: "ECMA-262 §24.1.1.1" },
  // `new Set()` (no argument) and `new Set(xs)` (an array argument); the copy
  // form (`new Set(anotherSet)`) is T-BLT-08's scope.
  { owner: "Set", member: "constructor", placement: "constructor", facts: {}, forms: ["Set.new", "Set.new:array"], spec: "ECMA-262 §24.2.1.1" },
]

registerArea(rows)

import { registerConstants } from "../catalogue.ts"
import type { BuiltinConstant } from "../catalogue.ts"

/** The ES library constants: the id, the spellings the front end reads (a global, or the namespace object a qualified name starts with; `libConstOf` checks by the checker's symbol)
 * and the JavaScript value the translator emits (`libconst-rows.test.ts`); every
 * entry but `undefined` has a numeric value (`libconst-rows.test.ts`). */
const CONSTANTS: readonly BuiltinConstant[] = [
  { id: "lib:es/NaN#value", spellings: ["NaN"], value: Number.NaN },
  { id: "lib:es/Infinity#value", spellings: ["Infinity"], value: Number.POSITIVE_INFINITY },
  { id: "lib:es/undefined#value", spellings: ["undefined"], value: "undefined" },
  { id: "lib:es/Number#NaN", spellings: ["Number.NaN"], value: Number.NaN },
  { id: "lib:es/Number#POSITIVE_INFINITY", spellings: ["Number.POSITIVE_INFINITY"], value: Number.POSITIVE_INFINITY },
  { id: "lib:es/Number#NEGATIVE_INFINITY", spellings: ["Number.NEGATIVE_INFINITY"], value: Number.NEGATIVE_INFINITY },
  { id: "lib:es/Number#MAX_SAFE_INTEGER", spellings: ["Number.MAX_SAFE_INTEGER"], value: Number.MAX_SAFE_INTEGER },
  { id: "lib:es/Number#MIN_SAFE_INTEGER", spellings: ["Number.MIN_SAFE_INTEGER"], value: Number.MIN_SAFE_INTEGER },
  { id: "lib:es/Number#EPSILON", spellings: ["Number.EPSILON"], value: Number.EPSILON },
  { id: "lib:es/Math#PI", spellings: ["Math.PI"], value: Math.PI },
  { id: "lib:es/Math#E", spellings: ["Math.E"], value: Math.E },
]

registerConstants(CONSTANTS)

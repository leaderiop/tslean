import { registerConstants } from "../catalogue.ts"
import type { BuiltinConstant } from "../catalogue.ts"

/** The union of `front/src/lower/expr.ts#LIB_CONSTS` (id by spelling) and
 * `translate/src/expr.ts#LIB_CONST_VALUES` (id by JavaScript value); every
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

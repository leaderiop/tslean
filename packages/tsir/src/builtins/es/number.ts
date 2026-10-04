import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { classified, THROWS_ALWAYS, VALUE_OF_OPERAND } from "./members.ts"

// `Number`, `BigInt`, `Boolean`: no member of these owners is modelled by the
// translator facade today (`front/src/registry/es.ts`'s `Number.isInteger` /
// `isFinite` / `isNaN` entries are `status: "opaque"`, and they never match: the
// resolved origin is `es/NumberConstructor#isInteger`, which this catalogue
// already canonicalizes to `Number#isInteger` static — C03.8, the "six dead
// rows" the parity test lists as an allowed difference). Every lib member is
// still listed (D-03 §3: "each owner lists its lib members exhaustively"); the
// facts of a listed member come from the cross-cutting tables of `catalogue.ts`
// (`THROWING_READS`, `NON_RETAINING_OWNERS`, …). The numeric constants
// (`Number.NaN`, `Number.EPSILON`, …) are rows of `constants.ts`.
const rows: RowSeed[] = []

registerArea(
  classified(rows, [
    { owner: "Number", placement: "instance", spec: "ECMA-262 §21.1.3 Properties of the Number Prototype Object", names: "toExponential toFixed toLocaleString toPrecision toString" },
    { owner: "Number", placement: "instance", spec: "ECMA-262 §21.1.3.7 Number.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "Number", placement: "static", spec: "ECMA-262 §21.1.2 Properties of the Number Constructor", names: "MAX_VALUE MIN_VALUE isFinite isInteger isNaN isSafeInteger parseFloat parseInt" },
    // The constructors and `BigInt.asIntN` / `asUintN` (a RangeError for a bad bit count) are not pure
    // reads: the old `THROWING_READS` lists `new` for `NumberConstructor` / `BooleanConstructor` and
    // `asIntN` / `asUintN` for `BigIntConstructor`.
    { owner: "Number", placement: "constructor", spec: "ECMA-262 §21.1.1 The Number Constructor", names: "constructor", facts: THROWS_ALWAYS },
    { owner: "BigInt", placement: "instance", spec: "ECMA-262 §21.2.3 Properties of the BigInt Prototype Object", names: "toLocaleString toString" },
    { owner: "BigInt", placement: "instance", spec: "ECMA-262 §21.2.3.4 BigInt.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "BigInt", placement: "static", spec: "ECMA-262 §21.2.2 Properties of the BigInt Constructor (asIntN, asUintN: RangeError)", names: "asIntN asUintN", facts: THROWS_ALWAYS },
    { owner: "Boolean", placement: "instance", spec: "ECMA-262 §20.3.3 Properties of the Boolean Prototype Object", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "Boolean", placement: "constructor", spec: "ECMA-262 §20.3.1 The Boolean Constructor", names: "constructor", facts: THROWS_ALWAYS },
  ]),
)

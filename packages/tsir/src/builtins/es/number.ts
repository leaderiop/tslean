import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { classified, VALUE_OF_OPERAND } from "./members.ts"

// `Number`, `BigInt`, `Boolean`. The four `Number` predicates `isInteger`, `isSafeInteger`, `isFinite`, `isNaN` have forms
// (T-P2-26, T-P6-328): the translator emits the total `TsLean.JsNum` predicates of `lean/TsLean/Num.lean` (ECMA-262 §21.1.2)
// for a plain number argument (the resolved origin `es/NumberConstructor#isInteger` canonicalizes to the
// `Number#isInteger` static row). `parseInt` and `parseFloat` are the global functions themselves (§21.1.2.13/.12), so they
// take the forms of `globals.ts` (T-P6-328). Every other lib member is still listed (D-03 §3: "each owner lists its lib
// members exhaustively"); the facts of a listed member come from the cross-cutting tables of `catalogue.ts` (`THROWS`,
// `NON_RETAINING_OWNERS`, …). The numeric constants (`Number.NaN`, `Number.EPSILON`, …) are rows of `constants.ts`.
const predicate = (member: string, spec: string): RowSeed => ({ owner: "Number", member, placement: "static", facts: {}, forms: [`Number.${member}`], spec })

const rows: RowSeed[] = [
  predicate("isInteger", "ECMA-262 §21.1.2.10 Number.isInteger"),
  predicate("isSafeInteger", "ECMA-262 §21.1.2.5 Number.isSafeInteger"),
  predicate("isFinite", "ECMA-262 §21.1.2.2 Number.isFinite"),
  predicate("isNaN", "ECMA-262 §21.1.2.4 Number.isNaN"),
  { owner: "Number", member: "parseInt", placement: "static", facts: {}, forms: ["globalThis.parseInt"], spec: "ECMA-262 §21.1.2.13 Number.parseInt" },
  { owner: "Number", member: "parseFloat", placement: "static", facts: {}, forms: ["globalThis.parseFloat"], spec: "ECMA-262 §21.1.2.12 Number.parseFloat" },
]

registerArea(
  classified(rows, [
    { owner: "Number", placement: "instance", spec: "ECMA-262 §21.1.3 Properties of the Number Prototype Object", names: "toExponential toFixed toLocaleString toPrecision toString" },
    { owner: "Number", placement: "instance", spec: "ECMA-262 §21.1.3.7 Number.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "Number", placement: "static", spec: "ECMA-262 §21.1.2 Properties of the Number Constructor", names: "MAX_VALUE MIN_VALUE isSafeInteger parseFloat parseInt" },
    { owner: "Number", placement: "constructor", spec: "ECMA-262 §21.1.1 The Number Constructor", names: "constructor" },
    { owner: "BigInt", placement: "instance", spec: "ECMA-262 §21.2.3 Properties of the BigInt Prototype Object", names: "toLocaleString toString" },
    { owner: "BigInt", placement: "instance", spec: "ECMA-262 §21.2.3.4 BigInt.prototype.valueOf", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "BigInt", placement: "static", spec: "ECMA-262 §21.2.2 Properties of the BigInt Constructor (asIntN, asUintN: RangeError)", names: "asIntN asUintN" },
    { owner: "Boolean", placement: "instance", spec: "ECMA-262 §20.3.3 Properties of the Boolean Prototype Object", names: "valueOf", facts: VALUE_OF_OPERAND },
    { owner: "Boolean", placement: "constructor", spec: "ECMA-262 §20.3.1 The Boolean Constructor", names: "constructor" },
  ]),
)

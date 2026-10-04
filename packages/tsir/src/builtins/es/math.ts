import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"
import { classified } from "./members.ts"

const fn = (member: string, form: string, spec: string): RowSeed => ({ owner: "Math", member, placement: "static", facts: {}, forms: [form], spec })

const rows: RowSeed[] = [
  fn("max", "Math.max", "ECMA-262 §21.3.2.17"),
  fn("min", "Math.min", "ECMA-262 §21.3.2.18"),
  fn("floor", "Math.floor", "ECMA-262 §21.3.2.12"),
  fn("ceil", "Math.ceil", "ECMA-262 §21.3.2.7"),
  fn("trunc", "Math.trunc", "ECMA-262 §21.3.2.28"),
  fn("round", "Math.round", "ECMA-262 §21.3.2.26"),
  fn("abs", "Math.abs", "ECMA-262 §21.3.2.1"),
  fn("sign", "Math.sign", "ECMA-262 §21.3.2.27"),
  fn("pow", "Math.pow", "ECMA-262 §21.3.2.25"),
]

// `Math.PI` / `Math.E` are rows of `constants.ts`; the other value properties
// and every other function property follow.
registerArea(
  classified(rows, [
    { owner: "Math", placement: "static", spec: "ECMA-262 §21.3.1 Value Properties of the Math Object", names: "LN10 LN2 LOG10E LOG2E SQRT1_2 SQRT2" },
    {
      owner: "Math",
      placement: "static",
      spec: "ECMA-262 §21.3.2 Function Properties of the Math Object",
      names: "acos acosh asin asinh atan atan2 atanh cbrt clz32 cos cosh exp expm1 f16round fround hypot imul log log10 log1p log2 random sin sinh sqrt tan tanh",
    },
  ]),
)

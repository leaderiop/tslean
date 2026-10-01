import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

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

registerArea(rows)

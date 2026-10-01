import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

const rows: RowSeed[] = [{ owner: "String", member: "split", placement: "instance", facts: {}, forms: ["String.split"], spec: "ECMA-262 §22.1.3.22" }]

registerArea(rows)

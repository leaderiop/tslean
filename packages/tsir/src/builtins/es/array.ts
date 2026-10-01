import { registerArea } from "../catalogue.ts"
import type { RowSeed } from "../catalogue.ts"

const instance = (owner: "Array" | "ReadonlyArray", member: string, forms: readonly string[], spec: string): RowSeed => ({
  owner,
  member,
  placement: "instance",
  facts: {},
  forms,
  spec,
})

const rows: RowSeed[] = []
for (const owner of ["Array", "ReadonlyArray"] as const) {
  rows.push(
    instance(owner, "map", ["Array.map", "Array.map:idx"], "ECMA-262 §23.1.3.21"),
    instance(owner, "filter", ["Array.filter", "Array.filter:idx"], "ECMA-262 §23.1.3.9"),
    instance(owner, "find", ["Array.find", "Array.find:idx"], "ECMA-262 §23.1.3.10"),
    instance(owner, "some", ["Array.some", "Array.some:idx"], "ECMA-262 §23.1.3.31"),
    instance(owner, "every", ["Array.every", "Array.every:idx"], "ECMA-262 §23.1.3.7"),
    instance(owner, "reduce", ["Array.reduce", "Array.reduce:idx"], "ECMA-262 §23.1.3.24"),
    instance(owner, "flat", ["Array.flat"], "ECMA-262 §23.1.3.12"),
    instance(owner, "slice", ["Array.slice"], "ECMA-262 §23.1.3.27"),
    instance(owner, "concat", ["Array.concat"], "ECMA-262 §23.1.3.2"),
    instance(owner, "includes", ["Array.includes:num"], "ECMA-262 §23.1.3.16"),
    instance(owner, "indexOf", ["Array.indexOf:num"], "ECMA-262 §23.1.3.17"),
  )
}
rows.push(instance("Array", "sort", ["Array.sort:default", "Array.sort:cmp"], "ECMA-262 §23.1.3.30"))
rows.push({ owner: "Array", member: "isArray", placement: "static", facts: {}, forms: ["Array.isArray"], spec: "ECMA-262 §23.1.2.2" })

registerArea(rows)

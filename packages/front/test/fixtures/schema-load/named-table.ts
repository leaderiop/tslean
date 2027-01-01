// T-P6-802
import { Record, Schema } from "effect"
const wire = <Q extends Schema.Top>(status: number, schema: Q, project: (error: string) => string) => ({ status, schema: schema.annotate({ title: "wire" }), project })
export const table = {
  Denied: wire(403, Schema.TaggedStruct("Denied", {}), (error) => error + "!"),
  Missing: wire(404, Schema.TaggedStruct("Missing", { name: Schema.String }), (error) => error),
}
/** The same table, with a type that a key fits. */
const projections: { readonly [K in "Denied" | "Missing"]: { readonly project: (error: string) => string } } = table
export const project = (tag: "Denied" | "Missing", error: string): string => projections[tag].project(error)
export const answer = (error: string): string => (Math.max(table.Denied.status, 400) > 400 ? table.Denied.project(error) : "")
export const schemas = Record.values(table).map((entry) => entry.schema)
export const first = table.Denied.schema
export const x = Schema.Struct({ first })
export const seven = (): number => 7

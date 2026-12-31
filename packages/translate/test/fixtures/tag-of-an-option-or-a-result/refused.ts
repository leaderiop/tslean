/** T-P6-267: a value that has no `_tag` in the model, whatever is claimed of it, and the payload of an `Option` or a `Result`. */
import type { Option, Result } from "effect"

const tagged = (v: string): v is string & { readonly _tag: "A" } => v.length > 0
export function ofText(v: string): boolean { return tagged(v) && v._tag === "A" }
const taggedList = (v: readonly number[]): v is readonly number[] & { readonly _tag: "A" } => v.length > 0
export function ofList(v: readonly number[]): boolean { return taggedList(v) && v._tag === "A" }
export function payload(o: Option.Option<string>): string { return o._tag === "Some" ? o.value : "" }
export function payloadOfResult(r: Result.Result<string, number>): string { return r._tag === "Success" ? r.success : "" }

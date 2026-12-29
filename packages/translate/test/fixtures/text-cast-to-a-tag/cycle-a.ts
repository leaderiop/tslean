/** T-P6-243: a tag that is a constant with a constant of another file as its value. The test makes the two each other's value: the front end
 * refuses the source of that (TSL-E249, T-P6-543), and Node throws a `ReferenceError`. */
import { second } from "./cycle-b.ts"
export const first: "A" = second
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
export function made(v: number): string { const u: U = { _tag: first, v }; return u._tag }

/** As in zod: errors, types and parsing import each other, and each cycle goes through a type. */
import { describe } from "./types.ts"
export type Issue = { readonly code: "type"; readonly at: number } | { readonly code: "union"; readonly errors: readonly Issue[] }
export const count = (i: Issue): number => (i.code === "type" ? describe(i.at) : i.errors.reduce((s, e) => s + count(e), 0))

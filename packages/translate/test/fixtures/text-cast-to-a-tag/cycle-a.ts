/** T-P6-243: a tag that is a constant whose initialiser leads back to it (`cycle-b.ts`): no literal is written anywhere. */
import { second } from "./cycle-b.ts"
export const first: "A" = second
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
export function made(v: number): string { const u: U = { _tag: first, v }; return u._tag }

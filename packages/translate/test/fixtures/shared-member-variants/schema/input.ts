// T-P2-82: a Schema struct's instance type has the checker symbol of the
// library's generic type, the same for every struct, so an inline union of
// Schema structs registers that one symbol for all of them. A struct that is
// no variant of that union (`SK`) is still the variant of the union that has
// its shape (`K`), as before T-P2-82; a narrowed member of the inline union is
// that union's own variant.
import * as Schema from "effect/Schema"

export type K = { readonly _tag: "K"; readonly k: number } | { readonly _tag: "J" }
const SA = Schema.Struct({ _tag: Schema.Literal("A"), data: Schema.Number })
const SB = Schema.Struct({ _tag: Schema.Literal("B"), error: Schema.String })
const SS = Schema.Union([SA, SB])
const SK = Schema.Struct({ _tag: Schema.Literal("K"), k: Schema.Number })
export function ssData(s: typeof SS.Type): number { return s._tag === "A" ? s.data : -1 }
export function kOf(x: typeof SK.Type): number { return x.k }

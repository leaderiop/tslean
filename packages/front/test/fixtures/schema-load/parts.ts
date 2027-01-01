// T-P6-802: lists that another file exports. The first can be written by whoever imports it, and the test of that file does not show who does.
import * as S from "effect/Schema"

export const open: S.Top[] = [S.String, S.optionalKey(S.Number)]
export const closed = [S.String, S.optionalKey(S.Number)] as const
/** What `satisfies` checks stays `as const`. */
export const NAMES = { a: "x", b: "y" } as const satisfies { readonly [key: string]: string }
export const sharedShape = { a: S.String }
export const DAY = 24 * 60 * 60
const marked = (text: string): string => text + "!"
/** Its value is of a call, so a schema that reads it waits for its row. */
export const TITLE = marked("day")
const wireAway = <Q extends S.Top>(s: Q) => { const one = 1; const n = one + 0; return { n, schema: s } }
export const tableAway = { A: wireAway(S.TaggedStruct("A", {})) }
export const far = S.NullOr(tableAway.A.schema)
export const away: S.Top[] = [S.String]
/** Its type says more than it holds. */
export const nothing = { q: null } as unknown as { readonly p: bigint; readonly q: bigint }
/** Another file may write it, but only with values of the same type. */
export const sizes = { big: 1n, start: "a", least: 3 }

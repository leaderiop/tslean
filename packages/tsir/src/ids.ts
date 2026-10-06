/** The id grammar of TSIR (EL-COMP-005 §2, §5.1), and its ONLY parser (D-05,
 * D-10 §2, T-NAME-01).
 *
 *  - `v:<module>#<name>` is a declaration id and `t:<module>#<Name>` a type id:
 *    exactly one `#`, between the repository-relative module path and the
 *    declared name;
 *  - `l:<name>` is the first binding of `<name>` in a declaration and
 *    `l:<name>#<k>` (`k ≥ 2`) a later one.
 *
 * A consumer reads the module and the source name of an id here and nowhere
 * else (no regular expression, `slice` or `indexOf("#")` of an id elsewhere). */

/** The module path an id names: `v:src/a.ts#k` → `src/a.ts`, `t:m.ts#R` →
 * `m.ts`. `undefined` for a local id (`l:x`), for any other kind of id
 * (`x:…`, a library model id), and for a malformed one (no `#`, or more than
 * one). */
export function idModule(id: string): string | undefined {
  if (!(id.startsWith("v:") || id.startsWith("t:"))) return undefined
  const hash = id.indexOf("#")
  if (hash < 0 || id.indexOf("#", hash + 1) >= 0) return undefined
  return id.slice(2, hash)
}

/** The SOURCE name an id spells: `v:src/a.ts#k` → `k`, `t:m.ts#R` → `R`,
 * `l:x` and `l:x#2` → `x`. It is not the emitted Lean name of a local: that
 * keeps the unique id of a shadowing binding (`l:x#2`, emitted `«x#2»`;
 * `scoped-names.ts`). A malformed id yields the text after its last `#` or
 * `/`. */
export function idName(id: string): string {
  if (id.startsWith("l:")) return id.slice(2).replace(/#\d+$/, "")
  if (idModule(id) !== undefined) return id.slice(id.indexOf("#") + 1)
  return id.replace(/^.*[/#]/, "")
}

/** The reserved spec binding of a function's result (EL-COMP-005 §2, T-RUN-05): the local id `ensures` expressions
 * read the result by. Its source name is `idName(RESULT_LOCAL)` (`__result`; a parameter of that name is TSL-E263).
 * It is spelled here and nowhere else: the front end binds it, the SMT encoder and replay read it by this id. */
export const RESULT_LOCAL = "l:__result" as const

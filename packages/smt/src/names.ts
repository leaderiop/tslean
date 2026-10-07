/** SMT-LIB symbols for names that come from the program (T-PS-16).
 *
 * The encoder declares two families of symbols:
 *
 * - **Internal** symbols it chooses itself: the prelude (`JsNum`, `fint`,
 *   `fpart`, `wf`, `ordLt`, `numAdd`, …), `result`, `bound-exceeded`,
 *   `model-fail`, `model-escape`, the havoc functions (`hv_add`, `hv_fdiv`,
 *   …) and its own fresh constants (`g_<n>`, `iter_<n>`, `hv_div0_<n>`).
 *   Every one is a *simple* symbol over `[A-Za-z0-9_-]`; the fresh ones
 *   carry the encoder's unique counter, so they are distinct among
 *   themselves.
 * - **Program** symbols spelled from a TSIR id or a record field name: a
 *   parameter or local (`v`), the numbered copies of a local the encoder
 *   defines (`v` with a counter), a record's sort (`rec`), constructor
 *   (`mk`) and field selectors (`sel`). Each is a *quoted* symbol
 *   `|<kind>:<escaped>[/<part>]|`.
 *
 * The program family is injective by construction: `escapeName` keeps
 * `[A-Za-z0-9_$#:.@-]` and writes every other UTF-16 code unit as `%XXXX`
 * (four upper-case hex digits), so an escaped text never contains `%`
 * unescaped, `/`, `|`, `\`, whitespace, parentheses or a non-ASCII
 * character, and `unescapeName` inverts it. The kind ends at the first `:`
 * (no kind contains one) and the parts are separated by `/`, which no
 * escaped text contains: `decodeSymbol` recovers the kind and every part,
 * so two distinct program names never spell one symbol. The families are
 * disjoint: every program symbol contains `:` and no internal symbol does
 * (`|s|` and `s` are the same SMT-LIB symbol, so this is the separation
 * that matters, not the bars).
 *
 * A program symbol is never a TSIR id, and no TSIR id is read as one
 * (T-OUT-10). `:` and `#` are not SMT-LIB simple-symbol characters, so every
 * program symbol is a *quoted* symbol in any script or model (`parseModel`
 * returns Z3's own spelling) and `decodeSymbol` accepts only that quoted form.
 * The bare text of a TSIR id (`v:app#f`, a declaration id) is therefore not a
 * symbol of anything; before the fix `decodeSymbol("v:app#f")` decoded to the
 * local named `app#f` (every `v:` id whose module path has no `/`). A
 * bar-quoted id is still a symbol, of the text after its kind: `|v:app#f|`
 * spells the name `app#f`, and the symbol of the id `v:app#f` itself is
 * `|v:v:app#f|`.
 * `decodeSymbol` parses this encoding only and never a TSIR id (D-10 §2;
 * `packages/tsir/src/ids.ts` is the only parser of ids).
 *
 * Before T-PS-16, `smtName` mapped `:` and `#` to `_` and fresh copies
 * appended `_<n>`: a parameter `x_2_3` and the third copy of the numbered
 * local `l:x#2` both spelled `l_x_2_3` (Z3 rejects the second declaration,
 * so the function was `unknown`), and reify looked a parameter up under its
 * bare source name when its symbol was missing, so a parameter named
 * `result` or `g_4` read the value of the encoder's `result` or guard
 * constant (a real bug replayed as an "encoder bug").
 *
 * The spec evaluation environment follows the same rule: a spec reads TSIR
 * ids only, parameters and the reserved result (`bindings.ts` owns which). */

export type SymbolKind = "v" | "rec" | "mk" | "sel"

const KEPT = /^[A-Za-z0-9_$#:.@-]$/

/** Escape a program name: allow-listed characters are kept, every other
 * UTF-16 code unit (lone surrogates included) becomes `%XXXX`. */
export function escapeName(text: string): string {
  let out = ""
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    out += KEPT.test(ch) ? ch : `%${text.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")}`
  }
  return out
}

/** The inverse of `escapeName`; undefined when `text` is not an escaped
 * name (a bad escape, or a character `escapeName` never keeps). */
export function unescapeName(text: string): string | undefined {
  let out = ""
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (ch === "%") {
      const hex = text.slice(i + 1, i + 5)
      if (!/^[0-9A-F]{4}$/.test(hex)) return undefined
      const unit = Number.parseInt(hex, 16)
      // escapeName never escapes a kept character: such a spelling is not
      // one of its outputs (keeps the decoding a bijection).
      if (KEPT.test(String.fromCharCode(unit))) return undefined
      out += String.fromCharCode(unit)
      i += 4
    } else if (KEPT.test(ch)) {
      out += ch
    } else {
      return undefined
    }
  }
  return out
}

function programSymbol(kind: SymbolKind, parts: readonly string[]): string {
  return `|${kind}:${parts.join("/")}|`
}

/** The symbol of a parameter or local with TSIR id `id`. */
export function localSymbol(id: string): string {
  return programSymbol("v", [escapeName(id)])
}

/** The symbol of the encoder's `n`-th fresh constant defined for the local
 * `id` (an assignment, a merge, a loop binding). `n` is the encoder's
 * unique counter. */
export function localCopySymbol(id: string, n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`localCopySymbol: counter ${n} is not a natural number`)
  return programSymbol("v", [escapeName(id), String(n)])
}

/** The datatype sort of the record declaration `recordId`. Keyed by the
 * declaration id, not its name: two records of one name are two sorts. */
export function recordSortSymbol(recordId: string): string {
  return programSymbol("rec", [escapeName(recordId)])
}

/** The constructor of the record declaration `recordId`. */
export function recordCtorSymbol(recordId: string): string {
  return programSymbol("mk", [escapeName(recordId)])
}

/** The selector of field `field` of the record declaration `recordId`. */
export function selectorSymbol(recordId: string, field: string): string {
  return programSymbol("sel", [escapeName(recordId), escapeName(field)])
}

function isQuoted(symbol: string): boolean {
  return symbol.length >= 2 && symbol.startsWith("|") && symbol.endsWith("|")
}

/** A symbol as SMT-LIB compares it: `|s|` and `s` are the same symbol. */
export function canonicalSymbol(symbol: string): string {
  return isQuoted(symbol) ? symbol.slice(1, -1) : symbol
}

/** Whether two symbol spellings denote the same SMT-LIB symbol. */
export function sameSymbol(a: string, b: string): boolean {
  return canonicalSymbol(a) === canonicalSymbol(b)
}

export type DecodedSymbol =
  | { readonly kind: "v"; readonly id: string; readonly copy?: number }
  | { readonly kind: "rec" | "mk"; readonly record: string }
  | { readonly kind: "sel"; readonly record: string; readonly field: string }

/** The program name a symbol spells (the reverse map of the functions
 * above), or undefined for an internal symbol or any other spelling. Only the
 * quoted form `|<kind>:…|` is a program symbol: the same text without bars
 * (`v:app#f`, a TSIR declaration id) is not (T-OUT-10). */
export function decodeSymbol(symbol: string): DecodedSymbol | undefined {
  if (!isQuoted(symbol)) return undefined
  const text = symbol.slice(1, -1)
  const colon = text.indexOf(":")
  if (colon < 0) return undefined
  const kind = text.slice(0, colon)
  const parts = text.slice(colon + 1).split("/")
  const names = parts.map(unescapeName)
  switch (kind) {
    case "v": {
      if (parts.length === 1 && names[0] !== undefined) return { kind, id: names[0] }
      if (parts.length === 2 && names[0] !== undefined && /^(0|[1-9][0-9]*)$/.test(parts[1]!)) {
        const copy = Number(parts[1])
        if (Number.isSafeInteger(copy)) return { kind, id: names[0], copy }
      }
      return undefined
    }
    case "rec":
    case "mk":
      return parts.length === 1 && names[0] !== undefined ? { kind, record: names[0] } : undefined
    case "sel":
      return parts.length === 2 && names[0] !== undefined && names[1] !== undefined ? { kind, record: names[0], field: names[1] } : undefined
    default:
      return undefined
  }
}

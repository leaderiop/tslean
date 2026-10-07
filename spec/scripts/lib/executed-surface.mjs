// The two readings of a source file that the DoD-table meta-gate (spec/scripts/check-dod-table.mjs, T-TRK-31) needs: its
// code without comments, and the relative module specifiers it imports. Both come from `lexBoth` of
// scripts/check-builtin-ids.mjs, a real lexer (string, template and regular-expression literals are kept, a `//` inside
// one hides nothing), never a regex. They live here, not in the gate, so that the gate's own text does not name a script
// (the gate scans `spec/scripts/*.{mjs,ts}` whole, and an import of a script written in it would satisfy that script's row).

import { lexBoth } from "../../../scripts/check-builtin-ids.mjs"

/** Source files whose imports the closure follows (any other resolved file only contributes its path). */
export const CODE_FILE = /\.(?:mjs|js|ts|cjs|mts|cts)$/

/** The token lists of every reading of `text`: the primary one and one per slash the lexer cannot classify. */
function readings(text) {
  const { tokens, alts } = lexBoth(text)
  return [tokens, ...alts]
}

/**
 * The code of `text` with its comments removed: the token texts of every reading, joined by spaces.
 * Total: a lexer failure yields the empty text, which can only turn a row red.
 */
export function stripComments(text) {
  try {
    return readings(text).map((list) => list.map((token) => token.text).join(" ")).join("\n")
  } catch {
    return ""
  }
}

/**
 * The relative specifiers (starting with `.`) a file imports, re-exports (`export ... from`) or `import()`s with a
 * literal specifier; bare, `node:` and computed specifiers are not returned. Total, like `stripComments`.
 */
export function relativeSpecifiers(text) {
  let lists
  try {
    lists = readings(text)
  } catch {
    return []
  }
  const found = new Set()
  for (const tokens of lists) {
    tokens.forEach((token, i) => {
      const next = tokens[i + 1]
      if (token.type !== "id") return
      let specifier
      if ((token.text === "from" || token.text === "import") && next?.type === "str") specifier = next
      else if (token.text === "import" && next?.text === "(" && tokens[i + 2]?.type === "str" && tokens[i - 1]?.text !== ".") specifier = tokens[i + 2]
      if (specifier === undefined) return
      const value = specifier.text.slice(1, -1)
      if (value.startsWith(".")) found.add(value)
    })
  }
  return [...found]
}

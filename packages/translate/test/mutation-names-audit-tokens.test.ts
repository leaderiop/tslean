import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { isPlainLeanIdent, mangleIdent, needsEscaping } from "../src/names.ts"

/** In-process coverage of the toolchain-token rule of `src/names.ts` (T-P2-46) for the names mutation area (T-P2-114,
 * D-15 audit Phase B). The model is the pinned Lean toolchain's own token table, not `src/lean-tokens.ts`: a test that
 * iterates the imported `LEAN_IDENT_TOKENS` iterates a mutated set under Stryker, so a mutant that empties one entry
 * (all 224 of the file's mutants are only-static) survives it (T-P2-99: 215 of 224 survived the whole suite).
 *
 * The rule (names.ts, `isPlainLeanIdent`): a name is a plain Lean identifier only if it is not a token of the pinned
 * toolchain, with the corpus header (`import TsLean`, `TsLean.Value`, `TsLeanCorpus.External`, `TsLeanCorpus.Shapes`,
 * `open TsLean`): a token at least as long as the identifier wins in Lean's tokenizer. So no spelling in that token
 * table may be emitted bare.
 *
 * `fixtures/mutation-names-audit/lean-token-table.json` is the whole table (`Lean.Parser.getTokenTable`, `findPrefix ""`,
 * 504 tokens, sorted by UTF-16 code units), dumped from lean 4.34.0 in exactly the environment of
 * `scripts/gen-lean-tokens.mjs`'s `dump()`. When the toolchain or the corpus header changes, re-dump it the same way
 * (that script's `--check` then also fails until `lean-tokens.ts` is regenerated). */

const TABLE: readonly string[] = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures/mutation-names-audit/lean-token-table.json"), "utf8"))

describe("no token of the pinned toolchain's table is a plain Lean identifier", () => {
  it("the dumped table is the whole one: sorted, unique, and it holds keywords and symbols alike", () => {
    expect(TABLE.length).toBe(504)
    expect(new Set(TABLE).size).toBe(TABLE.length)
    expect([...TABLE].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))).toEqual(TABLE)
    for (const token of ["def", "fun", "match", "Type", "Prop", "_", ":=", "→", "where", "then"]) expect(TABLE, token).toContain(token)
  })

  it("every token of the table needs escaping and is spelled quoted", () => {
    const bare = TABLE.filter((token) => isPlainLeanIdent(token))
    expect(bare, "tokens Lean would read as a token, not as the name").toEqual([])
    for (const token of TABLE) {
      expect(needsEscaping(token), token).toBe(true)
      expect(mangleIdent(token), token).not.toBe(token)
      expect(mangleIdent(token).startsWith("«") && mangleIdent(token).endsWith("»"), token).toBe(true)
    }
  })

  it("a token spelled only with Lean identifier characters is quoted as itself (no escaped unit)", () => {
    // Lean's identifier alphabet (names.ts header) without the letter-like and subscript ranges, which no token uses.
    const identSpelled = TABLE.filter((token) => /^[A-Za-z_][A-Za-z0-9_'!?]*$/.test(token))
    expect(identSpelled.length).toBeGreaterThan(200)
    for (const token of identSpelled) expect(mangleIdent(token), token).toBe(`«${token}»`)
  })

  it("a name one character away from a token is not a token: the rule is exact membership", () => {
    for (const name of ["defs", "fun'", "matcher", "Types", "Prop?", "where_", "thenx"]) expect(isPlainLeanIdent(name), name).toBe(true)
  })
})

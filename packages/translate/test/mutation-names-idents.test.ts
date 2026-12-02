import { describe, expect, it } from "vitest"
import { checkCollision, isPlainLeanIdent, ManglingCollision, mangleIdent, needsEscaping, typeNs, valueNs } from "../src/names.ts"
import { LEAN_IDENT_TOKENS } from "../src/lean-tokens.ts"

/** In-process coverage of the Lean spelling of a source name (`src/names.ts`, T-P2-46) for the Stryker run (T-P2-75).
 * The model is Lean 4's own tokenizer (Init/Meta: `isIdFirst`, `isIdRest`, `isLetterLike`, `isSubScriptAlnum`):
 * - a plain identifier starts with an ASCII letter, `_` or a letter-like character, and goes on with those, digits,
 *   `'`, `!`, `?` and the subscripts; it is not `_` and not a token of the pinned toolchain;
 * - the letter-like ranges are Greek without λ Π Σ (0x3B1–0x3C9, 0x391–0x3A9), Coptic (0x3CA–0x3FB), Greek
 *   extended (0x1F00–0x1FFE), letterlike symbols (0x2100–0x214F) and mathematical alphanumerics (0x1D49C–0x1D59F);
 * - the subscripts are 0x2080–0x2089, 0x2090–0x209C and 0x1D62–0x1D6A;
 * - any other name is quoted `«…»`, with the units a quoted name cannot carry spelled `⟪XXXX⟫` (uppercase hex, four
 *   digits): a lone surrogate, C0 controls, DEL, `«`, `»` and `⟪`. Each range is checked at both ends and one past. */

const ch = (u: number): string => String.fromCodePoint(u)

describe("isPlainLeanIdent: the letter-like ranges, at both ends and one past", () => {
  const ranges: readonly (readonly [number, number])[] = [
    [0x3b1, 0x3c9],
    [0x391, 0x3a9],
    [0x3ca, 0x3fb],
    [0x1f00, 0x1ffe],
    [0x2100, 0x214f],
    [0x1d49c, 0x1d59f],
  ]
  for (const [lo, hi] of ranges) {
    it(`0x${lo.toString(16)}–0x${hi.toString(16)} starts and continues a name`, () => {
      for (const u of [lo, lo + 1, hi - 1, hi]) {
        expect(isPlainLeanIdent(ch(u)), `first 0x${u.toString(16)}`).toBe(true)
        expect(isPlainLeanIdent(`a${ch(u)}`), `rest 0x${u.toString(16)}`).toBe(true)
      }
    })
  }

  it("the code points next to the ranges are not letter-like", () => {
    // 0x3B0 (before α), 0x390 (before Α), 0x3AA (after Ω, before α), 0x3FC (after Coptic), 0x1EFF, 0x1FFF, 0x20FF,
    // 0x2150, 0x1D49B, 0x1D5A0.
    for (const u of [0x3b0, 0x390, 0x3aa, 0x3fc, 0x1eff, 0x1fff, 0x20ff, 0x2150, 0x1d49b, 0x1d5a0]) {
      expect(isPlainLeanIdent(ch(u)), `first 0x${u.toString(16)}`).toBe(false)
      expect(isPlainLeanIdent(`a${ch(u)}`), `rest 0x${u.toString(16)}`).toBe(false)
    }
  })

  it("λ (0x3BB), Π (0x3A0) and Σ (0x3A3) are excluded, their neighbours are not", () => {
    for (const u of [0x3bb, 0x3a0, 0x3a3]) {
      expect(isPlainLeanIdent(ch(u)), `0x${u.toString(16)}`).toBe(false)
      expect(isPlainLeanIdent(`a${ch(u)}`), `0x${u.toString(16)}`).toBe(false)
    }
    for (const u of [0x3ba, 0x3bc, 0x39f, 0x3a1, 0x3a2, 0x3a4]) expect(isPlainLeanIdent(ch(u)), `0x${u.toString(16)}`).toBe(true)
  })
})

describe("isPlainLeanIdent: ASCII, digits, marks and subscripts", () => {
  it("ASCII letters at both ends of each case, and `_`, start a name; the characters around them do not", () => {
    for (const c of ["A", "B", "Y", "Z", "a", "b", "y", "z", "_x"]) expect(isPlainLeanIdent(c), c).toBe(true)
    for (const c of ["@", "[", "`", "{", "0", "9", "'", "!", "?", "$", "-", " "]) expect(isPlainLeanIdent(`${c}a`), c).toBe(false)
  })

  it("digits, `'`, `!` and `?` continue a name; `/`, `:`, `&`, `>`, `@` do not", () => {
    for (const c of ["0", "1", "8", "9", "'", "!", "?", "_", "A", "Z", "a", "z"]) expect(isPlainLeanIdent(`x${c}`), c).toBe(true)
    for (const c of ["/", ":", "&", ">", "@", "[", "`", "{", " ", "\"", "(", ")", "-", "."]) expect(isPlainLeanIdent(`x${c}`), c).toBe(false)
  })

  it("the subscripts continue a name but do not start one, at both ends of each range and one past", () => {
    for (const [lo, hi] of [[0x2080, 0x2089], [0x2090, 0x209c], [0x1d62, 0x1d6a]] as const) {
      for (const u of [lo, lo + 1, hi - 1, hi]) {
        expect(isPlainLeanIdent(`x${ch(u)}`), `rest 0x${u.toString(16)}`).toBe(true)
        expect(isPlainLeanIdent(ch(u)), `first 0x${u.toString(16)}`).toBe(false)
      }
    }
    for (const u of [0x207f, 0x208a, 0x208f, 0x209d, 0x1d61, 0x1d6b]) expect(isPlainLeanIdent(`x${ch(u)}`), `0x${u.toString(16)}`).toBe(false)
  })

  it("every character is checked, the last one included", () => {
    expect(isPlainLeanIdent("ab-")).toBe(false)
    expect(isPlainLeanIdent("a-b")).toBe(false)
    expect(isPlainLeanIdent("abc")).toBe(true)
  })

  it("the empty name, the hole `_`, and every token are not plain; a name that only starts like a token is", () => {
    expect(isPlainLeanIdent("")).toBe(false)
    expect(isPlainLeanIdent("_")).toBe(false)
    expect(isPlainLeanIdent("__")).toBe(true)
    for (const token of LEAN_IDENT_TOKENS) expect(isPlainLeanIdent(token), token).toBe(false)
    expect(isPlainLeanIdent("bye")).toBe(true)
    expect(isPlainLeanIdent("fun_")).toBe(true)
  })

  it("an astral letter-like character counts as one code point; a lone surrogate is not in the alphabet", () => {
    expect(isPlainLeanIdent("\u{1d49c}x")).toBe(true)
    expect(isPlainLeanIdent("\ud835")).toBe(false)
    expect(isPlainLeanIdent("a\udc9c")).toBe(false)
  })
})

describe("mangleIdent and needsEscaping", () => {
  it("a plain identifier is itself; anything else is quoted", () => {
    expect(mangleIdent("abc")).toBe("abc")
    expect(needsEscaping("abc")).toBe(false)
    expect(mangleIdent("a b")).toBe("«a b»")
    expect(needsEscaping("a b")).toBe(true)
    expect(mangleIdent("")).toBe("«»")
    expect(needsEscaping("")).toBe(true)
    expect(mangleIdent("_")).toBe("«_»")
    expect(mangleIdent("fun")).toBe("«fun»")
  })

  it("spells the units a quoted name cannot carry as ⟪XXXX⟫: C0 controls, DEL, «, », ⟪", () => {
    expect(mangleIdent("a\u0000b")).toBe("«a⟪0000⟫b»")
    expect(mangleIdent("a\nb")).toBe("«a⟪000A⟫b»")
    expect(mangleIdent("a\u001fb")).toBe("«a⟪001F⟫b»")
    expect(mangleIdent("a\u007fb")).toBe("«a⟪007F⟫b»")
    expect(mangleIdent("a«b")).toBe("«a⟪00AB⟫b»")
    expect(mangleIdent("a»b")).toBe("«a⟪00BB⟫b»")
    expect(mangleIdent("a⟪b")).toBe("«a⟪27EA⟫b»")
  })

  it("keeps the units around those as themselves: space, `~`, U+0080, ª, ¬, º, ¼, ⟩, ⟫", () => {
    for (const c of [" ", "~", "\u0080", "ª", "¬", "º", "¼", "⟩", "⟫", "-"]) {
      expect(mangleIdent(`a${c}b`), `0x${c.charCodeAt(0).toString(16)}`).toBe(`«a${c}b»`)
    }
  })

  it("keeps a surrogate pair; spells a lone high or low surrogate, wherever it is", () => {
    expect(mangleIdent("a😀b")).toBe("«a😀b»")
    expect(mangleIdent("-😀")).toBe("«-😀»")
    expect(mangleIdent("a\ud83d")).toBe("«a⟪D83D⟫»")
    expect(mangleIdent("a\ud83db")).toBe("«a⟪D83D⟫b»")
    expect(mangleIdent("a\ude00b")).toBe("«a⟪DE00⟫b»")
    expect(mangleIdent("\ude00\ud83d")).toBe("«⟪DE00⟫⟪D83D⟫»")
    expect(mangleIdent("a􏿿b")).toBe("«a􏿿b»")
    expect(mangleIdent("a𐀀b")).toBe("«a𐀀b»")
    // A high surrogate followed by another high one: both lone.
    expect(mangleIdent("\ud83d\ud83d")).toBe("«⟪D83D⟫⟪D83D⟫»")
    // The units just outside the surrogate block are ordinary characters.
    expect(mangleIdent("a퟿b")).toBe("«a퟿b»")
    expect(mangleIdent("ab")).toBe("«ab»")
    // A high surrogate followed by a unit just outside the low range: lone.
    expect(mangleIdent("\ud83d\udbff")).toBe("«⟪D83D⟫⟪DBFF⟫»")
    expect(mangleIdent("\ud83d")).toBe("«⟪D83D⟫»")
  })

  it("the spelling is injective on names that differ only in an escaped unit", () => {
    const names = ["a\ud800", "a\ud801", "a�", "a⟪D800⟫", "a\u0001", "a\u0010", "a«", "a»"]
    expect(new Set(names.map(mangleIdent)).size).toBe(names.length)
  })
})

describe("namespaces and collisions", () => {
  it("a type keeps its spelling; a value is `<spelling>.value`", () => {
    expect(typeNs("Foo")).toBe("Foo")
    expect(typeNs("a b")).toBe("«a b»")
    expect(valueNs("Foo")).toBe("Foo.value")
    expect(valueNs("a b")).toBe("«a b».value")
  })

  it("checkCollision throws only for two distinct names that spell alike; the error names both and the spelling", () => {
    expect(() => checkCollision("a", "a", "a")).not.toThrow()
    expect(() => checkCollision("a", "b", "a")).not.toThrow()
    const error = new ManglingCollision("x", "y", "z")
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('name collision: "x" and "y" both mangle to "z"')
    expect(error.name).toBe("ManglingCollision")
    expect([error.name1, error.name2, error.mangled]).toEqual(["x", "y", "z"])
  })
})

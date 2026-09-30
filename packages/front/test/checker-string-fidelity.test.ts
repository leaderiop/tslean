import { describe, expect, it } from "vitest"
import type { TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { cookQuotedLiteral } from "../src/lower/literal-text.ts"
import { checkerImage, checkerTextIsExact } from "../src/types.ts"

/** T-P2-48: every string the front-end takes from the checker API — a literal
 * type's value, a property symbol's name, a discriminant tag — is the exact
 * UTF-16 code-unit sequence of the source, or the declaration is refused with
 * a located code. The API reports a lone surrogate as three U+FFFD; the
 * checker keeps the literal types apart, so the source literals of a type
 * (by type id) and the declarations of a property recover the exact units.
 * The Schema initializer TEXT (T-P1-15/17) is cooked, not read raw. The
 * translation of the same fixture is compared with Node in real Lean in
 * packages/translate/test/checker-string-fidelity.test.ts. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/checker-string-fidelity"

async function extracted(): Promise<{
  readonly types: (file: string) => readonly TsirTypeDecl[]
  readonly refused: readonly (readonly [string, readonly string[]])[]
  readonly diagnostics: readonly (readonly [string, string, number])[]
}> {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    types: (file) => program.modules.find((m) => m.path === `${DIR}/${file}`)?.types ?? [],
    refused: outcomes.filter((o) => o.status === "refused").map((o) => [o.decl, o.codes] as const).sort(),
    diagnostics: program.diagnostics.map((d) => [d.code, d.span.file, d.span.line] as const).sort(),
  }
}

const named = <K extends TsirTypeDecl["k"]>(types: readonly TsirTypeDecl[], k: K, name: string): Extract<TsirTypeDecl, { k: K }> => {
  const decl = types.find((t) => t.k === k && t.name === name)
  if (decl === undefined) throw new Error(`no ${k} ${JSON.stringify(name)}`)
  return decl as Extract<TsirTypeDecl, { k: K }>
}

describe("checker strings keep their exact UTF-16 code units (T-P2-48)", () => {
  it("the checker's image of a string: a lone surrogate is three U+FFFD, the rest unchanged", () => {
    expect(checkerImage("\uD800")).toBe("\uFFFD\uFFFD\uFFFD")
    expect(checkerImage("a\uDC00b")).toBe("a\uFFFD\uFFFD\uFFFDb")
    expect(checkerImage("😀\uFEFF\uFFFD")).toBe("😀\uFEFF\uFFFD")
    expect(checkerImage("\uDE00\uD83D")).toBe("\uFFFD".repeat(6))
    expect(checkerTextIsExact(checkerImage("\uFEFFa"))).toBe(true)
    expect(checkerTextIsExact(checkerImage("\uFFFD"))).toBe(false)
  })

  it("a quoted literal read as source text is cooked, and only one whole literal is accepted", () => {
    expect(cookQuotedLiteral(String.raw`"\uD800"`)).toBe("\uD800")
    expect(cookQuotedLiteral(String.raw`"a\"b,c"`)).toBe("a\"b,c")
    expect(cookQuotedLiteral(String.raw`'\uFEFFx'`)).toBe("\uFEFFx")
    expect(cookQuotedLiteral(String.raw`"key"`)).toBe("key")
    expect(cookQuotedLiteral(String.raw`"\x41\u{1F600}\0"`)).toBe("A\u{1F600}\0")
    for (const bad of [`"a"b"`, `"a`, `'a"`, `"\\"`, `"\\01"`, `a`, `""x`]) expect(cookQuotedLiteral(bad), bad).toBeUndefined()
  })

  it("literal-union members, tags and property names are the source's units", async () => {
    const { types } = await extracted()
    const input = types("input.ts")
    // The literal union: seven distinct members, three of which the API reports
    // as the same three U+FFFD.
    const marks = input.filter((t) => t.k === "enum").map((t) => (t as Extract<TsirTypeDecl, { k: "enum" }>).members)
    expect(marks).toContainEqual(["a", "\uD800", "􏿿", "\uDC00", "\uFEFFa", "\uFFFD", "\uFFFD\uFFFD\uFFFD"])
    expect(named(input, "union", "Shape").variants.map((v) => v.tag)).toEqual(["\uD801", "\uDC01", "\uFFFD", "\uFEFFk"])
    expect(named(input, "union", "Tagged").variants.map((v) => v.tag)).toEqual(["\uDC02", "plain"])
    expect(named(input, "record", "Keys").fields.map((f) => f.name)).toEqual(["\uD800", "\uDC00", "\uFFFD", "\uFFFD\uFFFD\uFFFD", "\uDBFF", "z"])
    // A quoted name typed by its property's literal (same checker image) does
    // not stand for that literal: the field is "\uDC04", its type "\uD804".
    expect(named(input, "record", "Crossed").fields).toEqual([
      { name: "\uDC04", type: { k: "lit", value: "\uD804" }, optional: false },
      { name: "n", type: { k: "num" }, optional: false },
    ])
    const inline = input.find((t) => t.k === "record" && t.fields.some((f) => f.name === "y"))
    expect(inline?.k === "record" ? inline.fields.map((f) => f.name) : []).toEqual(["\uDFFF", "\uD83D", "y"])
    // The Schema text path: `Schema.Literal("\uD800")` is one unit, `"a\"b,c"`
    // five, a single-quoted `'\uFEFFx'` two; a quoted key `"key"` is `key`.
    const pick = types("schema.ts")
    expect(named(pick, "union", "Pick").variants.map((v) => v.tag)).toEqual(["\uD800", "a\"b,c", "\uFEFFx"])
    expect(named(pick, "record", "Pick\uFEFFx").fields.map((f) => f.name)).toEqual(["key"])
  })

  it("what no literal or declaration of the source spells is refused, located (TSL-E100)", async () => {
    const { refused, diagnostics } = await extracted()
    const input = `${DIR}/input.ts`
    expect(refused).toEqual([
      [`t:${input}#Mapped`, ["TSL-E100"]],
      [`t:${input}#Spliced`, ["TSL-E100"]],
      [`v:${input}#mappedOk`, ["TSL-E100"]],
      [`v:${input}#splicedLen`, ["TSL-E100"]],
    ])
    // A template literal type's value (`a${"\uD800"}`) at its alias and its
    // use; a mapped type's property (no declaration) at its alias and its use.
    expect(diagnostics).toEqual([["TSL-E100", input, 82], ["TSL-E100", input, 83], ["TSL-E100", input, 84], ["TSL-E100", input, 85]])
  })
})

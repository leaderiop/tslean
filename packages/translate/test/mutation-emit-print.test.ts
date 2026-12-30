import { describe, expect, it } from "vitest"
import { decided } from "../src/leandoc.ts"
import type { LeanDoc } from "../src/leandoc.ts"
import { docCommentText, isWellFormedUtf16, jsStringTerm, leanNumLiteral, leanStringLiteral, lineCommentText, print } from "../src/print.ts"

/** In-process coverage of the LeanDoc printer and the literal writers (`src/print.ts`) for the Stryker run of the `emit`
 * area (T-P2-76). Each case states a printer rule:
 * - an identifier is escaped per dotted segment (`mangleIdent`), a segment already quoted stays as is;
 * - an application parenthesises a compound argument (`app`, `do`, `match`, a raw text that is not delimited), and
 *   never an atom; `binop`, `lambda`, `let`, `if` print their own parentheses; a `paren` adds none around them;
 * - `do` and `match` indent their lines by two spaces per level;
 * - a string literal escapes `\`, `"`, `\n`, `\t`, `\r`, other C0 controls and DEL as `\xNN`; a lone surrogate is an
 *   internal error in a Lean `String` literal and spelled out by its code units in a `JsString` term;
 * - a number literal is exact for an integer, the value of its double otherwise, and the model's constants for NaN and the infinities;
 * - comment text: a lone surrogate is `\u{XXXX}`, a pair is kept, `/-` and `-/` are split in a doc comment, a line
 *   break is `\n` / `\r` in a line comment. */

const id = (...parts: string[]): LeanDoc => ({ k: "ident", parts })
const lit = (value: string | number | boolean): LeanDoc => ({ k: "lit", value })
const raw = (text: string): LeanDoc => ({ k: "raw", text })
const app = (head: LeanDoc, ...args: LeanDoc[]): LeanDoc => ({ k: "app", head, args })
const binop = (op: string, left: LeanDoc, right: LeanDoc): LeanDoc => ({ k: "binop", op, left, right })
const paren = (inner: LeanDoc): LeanDoc => ({ k: "paren", inner })
const proj = (expr: LeanDoc, field: string): LeanDoc => ({ k: "proj", expr, field })
const doBlock = (...body: LeanDoc[]): LeanDoc => ({ k: "do", body })
const match = (subject: LeanDoc, ...arms: [string, LeanDoc][]): LeanDoc => ({ k: "match", subject, arms: arms.map(([pattern, body]) => ({ pattern, body })) })
const lambda = (params: string[], body: LeanDoc): LeanDoc => ({ k: "lambda", params, body })
const letIn = (name: string, value: LeanDoc, body: LeanDoc): LeanDoc => ({ k: "let", name, value, body })
const ifThen = (cond: LeanDoc, thenExpr: LeanDoc, elseExpr: LeanDoc): LeanDoc => ({ k: "if", cond: decided(cond), thenExpr, elseExpr })

describe("identifiers", () => {
  it("joins parts with dots, splitting a dotted part into its segments", () => {
    expect(print(id("TsLean.JsNum", "add"))).toBe("TsLean.JsNum.add")
    expect(print(id("a"))).toBe("a")
  })
  it("escapes each segment, never the whole qualified name", () => {
    expect(print(id("Foo", "my var"))).toBe("Foo.«my var»")
    expect(print(id("def.x"))).toBe("«def».x")
  })
  it("keeps a segment already quoted by mangleIdent", () => {
    expect(print(id("«a b»"))).toBe("«a b»")
    expect(print(id("N", "«x y»"))).toBe("N.«x y»")
  })
  it("quotes a segment with a guillemet that is not a whole quoted segment", () => {
    expect(print(id("«a»b"))).not.toBe("«a»b")
    expect(print(id("x«a»"))).not.toBe("x«a»")
  })
  it("escapes a projected field like a segment", () => {
    expect(print(proj(id("o"), "my field"))).toBe("o.«my field»")
    expect(print(proj(id("o"), "n"))).toBe("o.n")
  })
})

describe("literals", () => {
  it("prints booleans and numbers", () => {
    expect(print(lit(true))).toBe("true")
    expect(print(lit(false))).toBe("false")
    expect(print(lit(42))).toBe("42")
    expect(print(lit(-1.5))).toBe("-1.5")
  })
  it("escapes a string literal per Lean rules", () => {
    expect(print(lit('a"b\\c'))).toBe('"a\\"b\\\\c"')
    expect(print(lit("l1\nl2\tt\rr"))).toBe('"l1\\nl2\\tt\\rr"')
    expect(print(lit("\u0000\u0001\u001f\u007f"))).toBe('"\\x00\\x01\\x1f\\x7f"')
    expect(print(lit(" ~é"))).toBe('" ~é"')
    expect(print(lit(""))).toBe('""')
  })
  it("escapes the backslash before the quote (no double escaping)", () => {
    expect(print(lit('\\"'))).toBe('"\\\\\\""')
  })
  it("a string literal with a lone surrogate is an internal error", () => {
    expect(() => print(lit("a\uD800"))).toThrow('ts-lean internal error: a Lean String literal cannot hold the lone surrogate in "a\\ud800"')
    expect(() => leanStringLiteral("\uDC00")).toThrow(/lone surrogate/)
    expect(leanStringLiteral("\uD83D\uDE00")).toBe('"\uD83D\uDE00"')
  })
})

describe("well-formed UTF-16", () => {
  it.each([
    ["", true],
    ["abc", true],
    ["\uD83D\uDE00", true],
    ["x\uD83D\uDE00y", true],
    ["\uD7FF\uE000", true],
    ["\uD800", false],
    ["\uDBFF", false],
    ["\uDC00", false],
    ["\uDFFF", false],
    ["\uD800a", false],
    ["\uD800\uD800\uDC00", false],
    ["\uDC00\uD800", false],
    ["a\uD800\uDC00\uDC00", false],
    ["\uDBFF\uDFFF", true],
    ["\uD800\uE000", false],
    ["\uD800\uDBFF", false],
  ])("%j → %s", (s, ok) => {
    expect(isWellFormedUtf16(s)).toBe(ok)
  })
})

describe("JavaScript string terms", () => {
  it("a well-formed string is decoded from a Lean literal", () => {
    expect(jsStringTerm("hi\n")).toBe('(TsLean.JsString.ofUtf16 "hi\\n")')
    expect(jsStringTerm("")).toBe('(TsLean.JsString.ofUtf16 "")')
  })
  it("a string with a lone surrogate spells its code units in decimal", () => {
    expect(jsStringTerm("a\uD800b")).toBe("(TsLean.JsString.ofUnits #[97, 55296, 98])")
    expect(jsStringTerm("\uDFFF")).toBe("(TsLean.JsString.ofUnits #[57343])")
  })
})

describe("number literals", () => {
  it.each([
    [0, "(TsLean.JsNum.int 0)"],
    [7, "(TsLean.JsNum.int 7)"],
    [-3, "(TsLean.JsNum.int (-3))"],
    [-0, "TsLean.JsNum.negZero"],
    [2 ** 60, "(TsLean.JsNum.int 1152921504606846976)"],
    [1e21, "(TsLean.JsNum.int 1000000000000000000000)"],
    [0.5, "(TsLean.JsNum.frac ⟨false, 0, 0⟩)"],
    [-0.5, "(TsLean.JsNum.frac ⟨true, 0, 0⟩)"],
    [NaN, "TsLean.JsNum.nan"],
    [Infinity, "TsLean.JsNum.posInf"],
    [-Infinity, "TsLean.JsNum.negInf"],
  ])("%s → %s", (n, text) => {
    expect(leanNumLiteral(n)).toBe(text)
  })
})

describe("doc comment text", () => {
  it("keeps ordinary text and a surrogate pair", () => {
    expect(docCommentText("plain")).toBe("plain")
    expect(docCommentText("a\uD83D\uDE00b")).toBe("a\uD83D\uDE00b")
  })
  it("writes a line break as \\n or \\r: the comment stays on its line (T-P6-359)", () => {
    expect(docCommentText("a\nb\rc\r\nd")).toBe("a\\nb\\rc\\r\\nd")
  })
  it("writes a lone surrogate as \\u{XXXX} in upper case", () => {
    expect(docCommentText("a\uD800b")).toBe("a\\u{D800}b")
    expect(docCommentText("\udfff")).toBe("\\u{DFFF}")
    expect(docCommentText("\uDBFF")).toBe("\\u{DBFF}")
    expect(docCommentText("\uDC00\uD800")).toBe("\\u{DC00}\\u{D800}")
    expect(docCommentText("\uD800\uE000")).toBe("\\u{D800}\uE000")
    expect(docCommentText("\uD800\uDBFF")).toBe("\\u{D800}\\u{DBFF}")
  })
  it("splits the comment delimiters /- and -/", () => {
    expect(docCommentText("a /- b -/ c")).toBe("a / - b - / c")
    expect(docCommentText("x-/")).toBe("x- /")
  })
})

describe("line comment text", () => {
  it("keeps ordinary text and a surrogate pair", () => {
    expect(lineCommentText("a /- b")).toBe("a /- b")
    expect(lineCommentText("\uD83D\uDE00")).toBe("\uD83D\uDE00")
  })
  it("writes line breaks as escapes", () => {
    expect(lineCommentText("a\nb\rc")).toBe("a\\nb\\rc")
  })
  it("writes a lone surrogate as \\u{XXXX} in upper case", () => {
    expect(lineCommentText("\uDABC")).toBe("\\u{DABC}")
    expect(lineCommentText("\uDC00x")).toBe("\\u{DC00}x")
    expect(lineCommentText("\uD800\uE000")).toBe("\\u{D800}\uE000")
    expect(lineCommentText("\uDBFF\uDFFF")).toBe("\uDBFF\uDFFF")
    expect(lineCommentText("x\uD800")).toBe("x\\u{D800}")
  })
})

describe("applications and parenthesisation", () => {
  it("an application of atoms is unparenthesised", () => {
    expect(print(app(id("f"), id("x"), lit(1), lit("s")))).toBe('f x 1 "s"')
  })
  it("an application with no argument is its head", () => {
    expect(print(app(id("f")))).toBe("f")
  })
  it("a nested application, do or match argument is parenthesised", () => {
    expect(print(app(id("f"), app(id("g"), id("x")), id("y")))).toBe("f (g x) y")
    expect(print(app(app(id("f"), id("x")), id("y")))).toBe("(f x) y")
    expect(print(app(id("f"), doBlock(id("x"))))).toBe("f (do\n  x)")
    expect(print(app(id("f"), match(id("x"), ["_", id("y")])))).toBe("f (match x with\n  | _ => y)")
  })
  it("a self-delimited argument is not parenthesised again", () => {
    expect(print(app(id("f"), binop("+", id("a"), id("b"))))).toBe("f (a + b)")
    expect(print(app(id("f"), lambda(["x"], id("x"))))).toBe("f (fun x => x)")
    expect(print(app(id("f"), letIn("x", lit(1), id("x"))))).toBe("f (let x := 1; x)")
    expect(print(app(id("f"), ifThen(id("c"), id("a"), id("b"))))).toBe("f (if c then a else b)")
    expect(print(app(id("f"), proj(id("o"), "a")))).toBe("f o.a")
  })
  it("a projection of a compound base parenthesises the base", () => {
    expect(print(proj(app(id("f"), id("x")), "a"))).toBe("(f x).a")
    expect(print(proj(proj(id("o"), "a"), "b"))).toBe("o.a.b")
  })
  it("a raw argument is parenthesised unless it is delimited or one token", () => {
    expect(print(app(id("f"), raw("g x")))).toBe("f (g x)")
    expect(print(app(id("f"), raw("(g x)")))).toBe("f (g x)")
    expect(print(app(id("f"), raw("x.y'")))).toBe("f x.y'")
    expect(print(app(id("f"), raw("«ab».c")))).toBe("f «ab».c")
    expect(print(app(id("f"), raw("«a b».c")))).toBe("f («a b».c)")
    expect(print(app(id("f"), raw("42")))).toBe("f 42")
    expect(print(app(id("f"), raw("(a) (b)")))).toBe("f ((a) (b))")
    expect(print(app(id("f"), raw("(a")))).toBe("f ((a)")
    expect(print(app(id("f"), raw("-1")))).toBe("f (-1)")
  })
  it("parentheses inside a string literal of a raw text do not count", () => {
    expect(print(app(id("f"), raw('(g ")")')))).toBe('f (g ")")')
    expect(print(app(id("f"), raw('(g "\\")(")')))).toBe('f (g "\\")(")')
    expect(print(app(id("f"), raw('(g "(") (h)')))).toBe('f ((g "(") (h))')
    expect(print(app(id("f"), raw('(a)"x"')))).toBe('f ((a)"x")')
  })
  it("a raw text spanning lines is delimited by its outer parentheses", () => {
    expect(print(app(id("f"), raw("(a\nb)")))).toBe("f (a\nb)")
  })
})

describe("paren", () => {
  it("adds parentheses around an undelimited document only", () => {
    expect(print(paren(app(id("f"), id("x"))))).toBe("(f x)")
    expect(print(paren(id("x")))).toBe("x")
    expect(print(paren(lit(1)))).toBe("1")
    expect(print(paren(binop("+", id("a"), id("b"))))).toBe("(a + b)")
    expect(print(paren(lambda([], id("x"))))).toBe("(fun () => x)")
    expect(print(paren(letIn("v", id("a"), id("v"))))).toBe("(let v := a; v)")
    expect(print(paren(ifThen(id("c"), id("a"), id("b"))))).toBe("(if c then a else b)")
    expect(print(paren(paren(app(id("f"), id("x")))))).toBe("(f x)")
    expect(print(paren(proj(id("o"), "a")))).toBe("o.a")
    expect(print(paren(proj(app(id("f"), id("x")), "a")))).toBe("((f x).a)")
    expect(print(paren(raw("(x y)")))).toBe("(x y)")
    expect(print(paren(raw("x.y")))).toBe("x.y")
    expect(print(paren(raw("x y")))).toBe("(x y)")
    expect(print(paren(raw("(x) (y)")))).toBe("((x) (y))")
    expect(print(paren(doBlock(id("x"))))).toBe("(do\n  x)")
    expect(print(paren(match(id("x"), ["_", id("y")])))).toBe("(match x with\n  | _ => y)")
  })
  it("a raw identifier may start with a letter, an underscore or a guillemet only", () => {
    expect(print(paren(raw("_x")))).toBe("_x")
    expect(print(paren(raw("«ab»")))).toBe("«ab»")
    expect(print(paren(raw("«a b»")))).toBe("(«a b»)")
    expect(print(paren(raw("1x")))).toBe("(1x)")
    expect(print(paren(raw("x+y")))).toBe("(x+y)")
    expect(print(paren(raw("")))).toBe("()")
  })
})

describe("compound forms", () => {
  it("binop, lambda, let, if print their own parentheses", () => {
    expect(print(binop("&&", id("a"), binop("||", id("b"), id("c"))))).toBe("(a && (b || c))")
    expect(print(lambda(["x", "y"], id("x")))).toBe("(fun x y => x)")
    expect(print(lambda([], id("x")))).toBe("(fun () => x)")
    expect(print(letIn("x", lit(1), app(id("f"), id("x"))))).toBe("(let x := 1; f x)")
    expect(print(ifThen(id("c"), lit(1), lit(2)))).toBe("(if c then 1 else 2)")
  })
  it("raw text is printed verbatim", () => {
    expect(print(raw("anything (goes"))).toBe("anything (goes")
  })
  it("a do block indents each statement by two, nested blocks by two more", () => {
    expect(print(doBlock(id("a"), id("b")))).toBe("do\n  a\n  b")
    expect(print(doBlock(id("a"), doBlock(id("b"), id("c"))))).toBe("do\n  a\n  do\n    b\n    c")
    expect(print(doBlock())).toBe("do\n")
  })
  it("a match indents its arms by two and their nested blocks further", () => {
    expect(print(match(id("x"), ["0", lit(1)], ["_", lit(2)]))).toBe("match x with\n  | 0 => 1\n  | _ => 2")
    expect(print(match(id("x"), [".a v", doBlock(id("v"))]))).toBe("match x with\n  | .a v => do\n      v")
    expect(print(doBlock(match(id("x"), ["_", doBlock(id("y"))])))).toBe("do\n  match x with\n    | _ => do\n        y")
  })
  it("compound forms pass the indentation to their children", () => {
    expect(print(doBlock(binop("+", doBlock(id("a")), id("b"))))).toBe("do\n  (do\n    a + b)")
    expect(print(doBlock(lambda(["x"], doBlock(id("a")))))).toBe("do\n  (fun x => do\n    a)")
    expect(print(doBlock(letIn("v", doBlock(id("a")), doBlock(id("b")))))).toBe("do\n  (let v := do\n    a; do\n    b)")
    expect(print(doBlock(ifThen(doBlock(id("c")), doBlock(id("a")), doBlock(id("b")))))).toBe("do\n  (if do\n    c then do\n    a else do\n    b)")
    expect(print(doBlock(app(id("f"), doBlock(id("a")))))).toBe("do\n  f (do\n    a)")
    expect(print(doBlock(app(doBlock(id("f")), id("a"))))).toBe("do\n  (do\n    f) a")
    expect(print(doBlock(proj(doBlock(id("a")), "f")))).toBe("do\n  (do\n    a).f")
    expect(print(doBlock(paren(doBlock(id("a")))))).toBe("do\n  (do\n    a)")
    expect(print(doBlock(paren(binop("+", doBlock(id("a")), id("b")))))).toBe("do\n  (do\n    a + b)")
    expect(print(doBlock(match(doBlock(id("s")), ["_", id("y")])))).toBe("do\n  match do\n    s with\n    | _ => y")
  })
})

describe("surrogates at every position", () => {
  it("a low surrogate after any other unit is lone", () => {
    expect(isWellFormedUtf16("𐀀")).toBe(true)
    expect(isWellFormedUtf16("􏰀")).toBe(true)
    expect(docCommentText("a\uDC00")).toBe("a\\u{DC00}")
    expect(docCommentText("\uDC00\uDC00")).toBe("\\u{DC00}\\u{DC00}")
    expect(lineCommentText("a\uDC00")).toBe("a\\u{DC00}")
    expect(lineCommentText("\uDC00\uDC00")).toBe("\\u{DC00}\\u{DC00}")
  })
  it("a pair is kept whole wherever it sits, at the range bounds too", () => {
    for (const pair of ["𐀀", "𐏿", "􏰀", "😀"]) {
      for (const s of [pair, `a${pair}`, `${pair}b`, `a${pair}b`, `${pair}${pair}`]) {
        expect(docCommentText(s)).toBe(s)
        expect(lineCommentText(s)).toBe(s)
      }
    }
  })
})

describe("raw text delimited by its outer parentheses", () => {
  it("the outer parenthesis must open the text and close it", () => {
    expect(print(paren(raw("x(y)")))).toBe("(x(y))")
    expect(print(paren(raw("((a))")))).toBe("((a))")
    expect(print(paren(raw("(a)(b)")))).toBe("((a)(b))")
    expect(print(app(id("f"), raw("((a)")))).toBe("f (((a))")
    expect(print(app(id("f"), raw("((a))")))).toBe("f ((a))")
  })
})

describe("line comments: a high surrogate pairs only with a low one", () => {
  it("a high surrogate before an ordinary unit, and a lone U+DFFF, are escaped", () => {
    expect(lineCommentText("\uD800a")).toBe("\\u{D800}a")
    expect(lineCommentText("\uDFFF")).toBe("\\u{DFFF}")
    expect(docCommentText("\uD800a")).toBe("\\u{D800}a")
  })
})

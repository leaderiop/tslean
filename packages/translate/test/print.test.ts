import { describe, expect, it } from "vitest"

import type { LeanDoc } from "../src/leandoc.ts"
import { app, binop, decided, ident, leanDo, leanIf, leanLet, leanMatch, lambda, lit, paren, proj, raw } from "../src/leandoc.ts"
import { print } from "../src/print.ts"

describe("print: identifiers and literals", () => {
  it("prints simple identifiers", () => {
    expect(print(ident("foo"))).toBe("foo")
    expect(print(ident("Nat", "zero"))).toBe("Nat.zero")
  })

  it("escapes identifiers with special characters", () => {
    expect(print(ident("my-var"))).toBe("«my-var»")
    expect(print(ident("match"))).toBe("«match»")
  })

  it("prints string literals with escaping", () => {
    expect(print(lit("hello"))).toBe('"hello"')
    expect(print(lit('say "hi"'))).toBe('"say \\"hi\\""')
    expect(print(lit("line1\nline2"))).toBe('"line1\\nline2"')
    expect(print(lit("tab\there"))).toBe('"tab\\there"')
    expect(print(lit("back\\slash"))).toBe('"back\\\\slash"')
  })

  it("prints numeric and boolean literals", () => {
    expect(print(lit(42))).toBe("42")
    expect(print(lit(true))).toBe("true")
    expect(print(lit(false))).toBe("false")
  })
})

describe("print: applications and precedence", () => {
  it("prints simple applications without extra parens", () => {
    expect(print(app(ident("f"), ident("a"), ident("b")))).toBe("f a b")
  })

  it("parenthesizes function-typed arguments in applications", () => {
    const fn = lambda([ident("x").parts[0]!], ident("x"))
    expect(print(app(ident("f"), fn))).toBe("f (fun x => x)")
  })

  it("prints binops with explicit parens (a + b * c is two nested binops)", () => {
    const a = ident("a")
    const b = ident("b")
    const c = ident("c")
    // a + (b * c)
    const expr = binop("+", a, binop("*", b, c))
    expect(print(expr)).toBe("(a + (b * c))")
  })

  it("keeps explicit parens for grouped expressions", () => {
    const a = ident("a")
    const b = ident("b")
    const c = ident("c")
    // (a + b) * c
    const expr = binop("*", paren(binop("+", a, b)), c)
    expect(print(expr)).toBe("((a + b) * c)")
  })
})

describe("print: lambdas, let, projections", () => {
  it("prints single and multi-parameter lambdas", () => {
    expect(print(lambda(["x"], ident("x")))).toBe("(fun x => x)")
    expect(print(lambda(["a", "b", "c"], ident("r")))).toBe("(fun a b c => r)")
  })

  it("prints let bindings", () => {
    const doc = leanLet("x", lit(42), ident("x"))
    expect(print(doc)).toBe("(let x := 42; x)")
  })

  it("prints field projections", () => {
    expect(print(proj(ident("s"), "field"))).toBe("s.field")
  })
})

describe("print: do blocks and layout", () => {
  it("prints a flat do block", () => {
    const doc = leanDo([
      leanLet("x", lit(1), ident("x")),
      ident("pure"),
      app(ident("f"), ident("a")),
    ])
    const result = print(doc)
    expect(result).toContain("do\n")
    expect(result).toContain("let x := 1")
    expect(result).toContain("f a")
  })

  it("prints nested do with if inside do (layout-sensitive)", () => {
    const inner = leanIf(decided(ident("cond")), lit(1), lit(2))
    const doc = leanDo([
      ident("entry"),
      inner,
    ])
    const result = print(doc)
    expect(result).toContain("do\n")
    expect(result).toContain("(if cond then 1 else 2)")
  })

  it("indents nested match arms inside do", () => {
    const innerMatch = leanMatch(ident("x"), [
      { pattern: '"a"', body: lit(1) },
      { pattern: '"b"', body: lit(2) },
    ])
    const doc = leanDo([
      ident("start"),
      innerMatch,
    ])
    const result = print(doc)
    expect(result).toContain("match x with")
    expect(result).toContain("| \"a\" => 1")
    expect(result).toContain("| \"b\" => 2")
  })
})

describe("print: match", () => {
  it("prints multi-arm match with indentation", () => {
    const doc = leanMatch(ident("x"), [
      { pattern: "none", body: lit(0) },
      { pattern: "some v", body: ident("v") },
    ])
    const result = print(doc)
    expect(result).toContain("match x with")
    expect(result).toContain("| none => 0")
    expect(result).toContain("| some v => v")
  })
})

describe("print: determinism", () => {
  it("produces byte-identical output for the same AST", () => {
    const doc: LeanDoc = leanDo([
      leanLet("x", binop("+", lit(1), lit(2)), ident("x")),
      app(ident("log"), lit("done")),
    ])
    const a = print(doc)
    const b = print(doc)
    expect(a).toBe(b)
    expect(a.length).toBeGreaterThan(0)
  })
})

describe("print: raw escape hatch", () => {
  it("passes raw text through unchanged", () => {
    expect(print(raw("-- comment"))).toBe("-- comment")
    expect(print(raw("inductive Foo where\n  | mk : Foo"))).toContain("inductive")
  })
})

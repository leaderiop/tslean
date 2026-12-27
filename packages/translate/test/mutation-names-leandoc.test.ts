import { describe, expect, it } from "vitest"
import { app, binop, decided, ident, lambda, leanDo, leanIf, leanLet, leanMatch, lit, paren, proj, raw } from "../src/leandoc.ts"

/** In-process coverage of the LeanDoc constructors (`src/leandoc.ts`) for the Stryker run (T-P2-75): each builds the
 * node its interface describes, with its kind tag and its fields as given (the printer, `print.ts`, reads exactly
 * these). */

describe("LeanDoc constructors", () => {
  const x = ident("x")
  const one = lit(1)

  it("identifiers keep every part, literals their value", () => {
    expect(ident("Foo", "bar")).toEqual({ k: "ident", parts: ["Foo", "bar"] })
    expect(ident()).toEqual({ k: "ident", parts: [] })
    expect([lit("s"), lit(2), lit(true), lit(false)]).toEqual([
      { k: "lit", value: "s" },
      { k: "lit", value: 2 },
      { k: "lit", value: true },
      { k: "lit", value: false },
    ])
  })

  it("application, infix operator, lambda, let, do", () => {
    expect(app(x, one, x)).toEqual({ k: "app", head: x, args: [one, x] })
    expect(app(x)).toEqual({ k: "app", head: x, args: [] })
    expect(binop("+", x, one)).toEqual({ k: "binop", op: "+", left: x, right: one })
    expect(lambda(["a", "b"], x)).toEqual({ k: "lambda", params: ["a", "b"], body: x })
    expect(leanLet("y", one, x)).toEqual({ k: "let", name: "y", value: one, body: x })
    expect(leanDo([x, one])).toEqual({ k: "do", body: [x, one] })
  })

  it("match, if, projection, parentheses, raw text", () => {
    const arms = [{ pattern: "none", body: one }, { pattern: "some v", body: x }]
    expect(leanMatch(x, arms)).toEqual({ k: "match", subject: x, arms })
    expect(leanIf(decided(x), one, x)).toEqual({ k: "if", cond: x, thenExpr: one, elseExpr: x })
    expect(proj(x, "f")).toEqual({ k: "proj", expr: x, field: "f" })
    expect(paren(one)).toEqual({ k: "paren", inner: one })
    expect(raw("sorry")).toEqual({ k: "raw", text: "sorry" })
  })
})

import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emitExpr, emitExprDo } from "../src/expr.ts"
import { emitFunction, emitFunctions, mutualGroups, throwingFunctions } from "../src/funs.ts"
import { emitTypeDecls, moduleDependencies } from "../src/emit.ts"
import { app, ident, lit, paren } from "../src/leandoc.ts"
import { print } from "../src/print.ts"
import { collectShapes, renderShapesFile } from "../src/shapes.ts"

/** Well-formedness of the emitted Lean (T-P2-09-F3): the shapes that broke
 * `lake build TsLeanCorpus` — comma binder lists, `«»`-quoted qualified
 * names, `↔`/`|` as if-then-else, unspaced constructor application. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const ACCOUNT: TsirType = { k: "ref", decl: "t:input.ts#Account" }

function e(k: Record<string, unknown>, type: TsirType = NUM): TsirExpr {
  return { type, span: SPAN, ...k } as unknown as TsirExpr
}

function ctx(decls?: Map<string, TsirTypeDecl>) {
  let counter = 0
  return { fresh: (base: string) => `${base}_${++counter}`, ...(decls === undefined ? {} : { decls }) }
}

const account: TsirTypeDecl = {
  k: "record",
  id: "t:input.ts#Account",
  name: "Account",
  fields: [
    { name: "account", type: STR, optional: false },
    { name: "balance", type: NUM, optional: false },
    { name: "note", type: STR, optional: true },
  ],
  exact: true,
} as TsirTypeDecl
const DECLS = new Map<string, TsirTypeDecl>([[account.id, account]])

function fn(name: string, body: readonly unknown[], opts: { params?: [string, TsirType][]; throws?: unknown; result?: TsirType } = {}) {
  return {
    id: `v:input.ts#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: (opts.params ?? [["x", NUM]]).map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result: opts.result ?? NUM,
    throws: opts.throws ?? null,
    effects: { throws: opts.throws !== undefined, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body,
    span: SPAN,
    specs: null,
  } as unknown as TsirModule["functions"][number]
}

function mod(functions: TsirModule["functions"], extra: Record<string, unknown> = {}): TsirModule {
  return { path: "input.ts", types: [], functions, constants: [], externals: [], assumptions: [], diagnostics: [], ...extra } as unknown as TsirModule
}

describe("binders and names", () => {
  it("emits space-separated binders, never a comma list", () => {
    const m = mod([fn("f", [{ k: "return", value: e({ k: "lit", value: 1 }) }], { params: [["a", NUM], ["b", STR]] })])
    const text = emitFunction(m.functions[0]!, m, false, ctx()).lines.join("\n")
    expect(text).toContain("def f {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsString) : TsLean.JsResult ε TsLean.JsNum :=")
    expect(text).not.toMatch(/\(a : [^)]*,/)
  })

  it("prints dotted identifiers as qualified names, not «quoted» ones", () => {
    expect(print(ident("TsLean.JsNum.add"))).toBe("TsLean.JsNum.add")
    expect(print(app(ident("TsLean.JsNum.add"), ident("a"), ident("b")))).toBe("TsLean.JsNum.add a b")
  })

  it("parenthesizes a compound argument and leaves atoms bare", () => {
    expect(print(app(ident("f"), paren(app(ident("g"), ident("a"))), ident("b")))).toBe("f (g a) b")
    expect(print(app(ident("f"), lit("s")))).toBe('f "s"')
  })

  it("never emits «»-quoted qualified facade names", () => {
    const m = mod(
      [
        fn("f", [
          {
            k: "return",
            value: e({ k: "logic", op: "and", l: e({ k: "num", op: "ge", args: [e({ k: "var", ref: "l:x" }), e({ k: "lit", value: 2 })] }, BOOL), r: e({ k: "lit", value: true }, BOOL) }, BOOL),
          },
        ]),
      ],
    )
    const text = emitFunctions(m, ctx()).join("\n")
    expect(text).not.toContain("«")
    expect(text).toContain("TsLean.JsNum.ge x (TsLean.JsNum.int 2)")
  })
})

describe("terms", () => {
  it("emits string literals as an applied, parenthesized ofUtf16", () => {
    const { doc } = emitExpr(e({ k: "lit", value: "Equal" }, STR), ctx())
    expect(print(doc)).toBe('(TsLean.JsString.ofUtf16 "Equal")')
  })

  it("emits a record literal as a typed structure instance with spaced fields", () => {
    const value = e(
      { k: "object", decl: "t:input.ts#Account", fields: [{ name: "account", value: e({ k: "var", ref: "l:a" }, STR) }, { name: "balance", value: e({ k: "lit", value: 1 }) }] },
      ACCOUNT,
    )
    const { doc } = emitExpr(value, ctx(DECLS))
    // The optional `note` field, absent from the literal, is `none`.
    expect(print(doc)).toBe("({ account := a, balance := (TsLean.JsNum.int 1), note := none } : TsLeanCorpus.Input.Record_Account)")
  })

  it("wraps a value written into an optional field in `some`", () => {
    const value = e({ k: "spreadUpdate", base: e({ k: "var", ref: "l:acc" }, ACCOUNT), fields: [{ name: "note", value: e({ k: "lit", value: "n" }, STR) }] }, ACCOUNT)
    const { doc } = emitExpr(value, ctx(DECLS))
    expect(print(doc)).toBe('({ acc with note := (some (TsLean.JsString.ofUtf16 "n")) } : TsLeanCorpus.Input.Record_Account)')
  })

  it("unwraps an optional field read at its narrowed value type, and keeps it as an option otherwise (T-P0-25)", () => {
    const narrowed = emitExpr(e({ k: "field", obj: e({ k: "var", ref: "l:acc" }, ACCOUNT), name: "note", optionalChain: false }, STR), ctx(DECLS))
    expect(narrowed.bindings).toEqual(["let note_some_1 ← acc.note.getDM (TsLean.failModel TsLean.ModelError.unsupported)"])
    expect(print(narrowed.doc)).toBe("note_some_1")
    const kept = emitExpr(e({ k: "field", obj: e({ k: "var", ref: "l:acc" }, ACCOUNT), name: "note", optionalChain: false }, { k: "option", some: STR, none: "undef" }), ctx(DECLS))
    expect(kept.bindings).toEqual([])
    expect(print(kept.doc)).toBe("acc.note")
  })

  it("emits ?: with a fallible branch as a bound conditional (only the taken branch runs)", () => {
    const value = e({
      k: "cond",
      test: e({ k: "var", ref: "l:c" }, BOOL),
      then: e({ k: "call", callee: "v:input.ts#f", args: [] }),
      else: e({ k: "lit", value: 0 }),
    })
    const text = emitExprDo(value, ctx())
    expect(text).toBe(["let cond_2 ← if c then do", "    let f_1 ← TsLeanCorpus.Input.f", "    pure f_1", "  else do", "    pure (TsLean.JsNum.int 0)", "cond_2"].join("\n"))
  })

  it("lowers `x === undefined` on an option to isNone", () => {
    const value = e(
      { k: "eq", strict: true, negate: false, l: e({ k: "var", ref: "l:o" }, { k: "option", some: NUM, none: "undef" }), r: e({ k: "libConst", model: "lib:es/undefined#value" }, { k: "undef" }) },
      BOOL,
    )
    expect(print(emitExpr(value, ctx()).doc)).toBe("(o).isNone")
  })

  it("spreads in an array literal become list concatenation", () => {
    const value = e({
      k: "array",
      items: [
        { k: "spread", value: e({ k: "var", ref: "l:xs" }) },
        { k: "item", value: e({ k: "lit", value: 1 }) },
      ],
    })
    expect(print(emitExpr(value, ctx()).doc)).toBe("(xs ++ (TsLean.List.ofArray [(TsLean.JsNum.int 1)]))")
  })

  it("emits a statement-bodied lambda as a column-aligned do block", () => {
    const value = e({
      k: "lambda",
      params: [{ id: "l:a", name: "a", type: NUM }],
      captures: [],
      body: [
        { k: "if", cond: e({ k: "var", ref: "l:a" }, BOOL), then: [{ k: "return", value: e({ k: "lit", value: true }, BOOL) }], else: [] },
        { k: "return", value: e({ k: "lit", value: false }, BOOL) },
      ],
    })
    expect(print(emitExpr(value, ctx()).doc)).toBe(
      ["(fun (a : TsLean.JsNum) => do", "    if a then", "      return true", "    return false)"].join("\n"),
    )
  })
})

describe("declarations and ordering", () => {
  it("emits records as canonical-shape abbrevs (the shape derives when possible) and enums as JsString abbreviations", () => {
    const m = mod([], {
      types: [
        account,
        { k: "enum", id: "t:input.ts#Kind", name: "Kind", members: ["A", "B"] },
      ],
    })
    const lines = emitTypeDecls(m, new Map(m.types.map((d) => [d.id as string, d]))).join("\n")
    // T-P2-09-F4: a record is an abbrev of its canonical shape (fields sorted by name).
    expect(lines).toContain("abbrev Record_Account := TsLeanCorpus.Shapes.Shape_account_balance_note_7cb07334")
    expect(renderShapesFile(collectShapes([m]))).toContain("structure Shape_account_balance_note_7cb07334 where\n  account : TsLean.JsString\n  balance : TsLean.JsNum\n  note : (Option TsLean.JsString)\n  deriving Repr, BEq")
    expect(lines).toContain("abbrev Enum_Kind := TsLean.JsString")
  })

  it("orders definitions callee-first", () => {
    const m = mod([
      fn("caller", [{ k: "return", value: e({ k: "call", callee: "v:input.ts#callee", args: [] }) }]),
      fn("callee", [{ k: "return", value: e({ k: "lit", value: 1 }) }]),
    ])
    expect(mutualGroups(m)).toEqual([["callee"], ["caller"]])
  })

  it("closes the throw effect over the call graph so error types unify", () => {
    const m = mod([
      fn("outer", [{ k: "return", value: e({ k: "call", callee: "v:input.ts#inner", args: [] }) }]),
      fn("inner", [{ k: "return", value: e({ k: "lit", value: 1 }) }], { throws: { k: "opaque", origin: { k: "lib", name: "es/Error" } } }),
    ])
    expect([...throwingFunctions(m)].sort()).toEqual(["inner", "outer"])
    const text = emitFunctions(m, { ...ctx(), throwers: throwingFunctions(m) }).join("\n")
    expect(text).toContain("def outer (x : TsLean.JsNum)")
    expect(text).toContain("TsLean.JsResult TsLean.TslValue TsLean.JsNum")
  })

  it("qualifies cross-module callees and reports the module dependency", () => {
    const m = mod([fn("f", [{ k: "return", value: e({ k: "call", callee: "v:apps/other-mod.ts#g", args: [] }) }])])
    const text = emitExprDo(e({ k: "call", callee: "v:apps/other-mod.ts#g", args: [] }), { ...ctx(), modulePath: "input.ts" })
    expect(text).toContain("let g_1 ← TsLeanCorpus.Apps.OtherMod.g")
    expect(moduleDependencies(m)).toEqual(["apps/other-mod.ts"])
  })

  it("coerces a plain value returned at an option type to some, and undefined to none", () => {
    const opt: TsirType = { k: "option", some: NUM, none: "undef" }
    const m = mod([
      fn("f", [
        { k: "if", cond: e({ k: "lit", value: true }, BOOL), then: [{ k: "return", value: e({ k: "libConst", model: "lib:es/undefined#value" }, { k: "undef" }) }], else: [] },
        { k: "return", value: e({ k: "lit", value: 1 }) },
      ], { result: opt }),
    ])
    const text = emitFunction(m.functions[0]!, m, false, ctx()).lines.join("\n")
    expect(text).toContain("return none")
    expect(text).toContain("return (some (TsLean.JsNum.int 1))")
  })
})

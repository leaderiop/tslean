import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { app, ident, lit, paren } from "../src/leandoc.ts"
import { print } from "../src/print.ts"
import { translate } from "../src/translation.ts"
import { translateOne } from "./support/translate-one.ts"
import type { OneOptions } from "./support/translate-one.ts"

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

/** The body of the function an expression is wrapped in: its bindings, then `return <term>`. */
function body(value: TsirExpr, options: OneOptions = {}): string {
  return translateOne({ expr: value }, options).bodyLines.join("\n")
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
    const text = translateOne({ module: m }).declarationText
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
        ], { result: BOOL }),
      ],
    )
    const text = translateOne({ module: m }).declarationText
    expect(text).not.toContain("«")
    expect(text).toContain("TsLean.JsNum.ge x (TsLean.JsNum.int 2)")
  })
})

describe("terms", () => {
  it("emits string literals as an applied, parenthesized ofUtf16", () => {
    expect(body(e({ k: "lit", value: "Equal" }, STR))).toBe('return (TsLean.JsString.ofUtf16 "Equal")')
  })

  it("emits a record literal as a typed structure instance with spaced fields", () => {
    const value = e(
      { k: "object", decl: "t:input.ts#Account", fields: [{ name: "account", value: e({ k: "var", ref: "l:a" }, STR) }, { name: "balance", value: e({ k: "lit", value: 1 }) }] },
      ACCOUNT,
    )
    // The optional `note` field, absent from the literal, is `none`.
    expect(body(value, { types: [account], params: { a: STR } })).toBe("return ({ account := a, balance := (TsLean.JsNum.int 1), note := none } : TsLeanCorpus.Input.Record_Account)")
  })

  it("wraps a value written into an optional field in `some`", () => {
    const value = e({ k: "spreadUpdate", base: e({ k: "var", ref: "l:acc" }, ACCOUNT), fields: [{ name: "note", value: e({ k: "lit", value: "n" }, STR) }] }, ACCOUNT)
    expect(body(value, { types: [account], params: { acc: ACCOUNT } })).toBe('return ({ acc with note := (some (TsLean.JsString.ofUtf16 "n")) } : TsLeanCorpus.Input.Record_Account)')
  })

  it("unwraps an optional field read at its narrowed value type, and keeps it as an option otherwise (T-P0-25)", () => {
    const narrowed = body(e({ k: "field", obj: e({ k: "var", ref: "l:acc" }, ACCOUNT), name: "note", optionalChain: false }, STR), { types: [account], params: { acc: ACCOUNT } })
    expect(narrowed.split("\n").slice(0, -1)).toEqual(["let note_some_1 ← acc.note.getDM (TsLean.failModel TsLean.ModelError.unsupported)"])
    expect(narrowed.split("\n").at(-1)).toBe("return note_some_1")
    const kept = body(e({ k: "field", obj: e({ k: "var", ref: "l:acc" }, ACCOUNT), name: "note", optionalChain: false }, { k: "option", some: STR, none: "undef" }), { types: [account], params: { acc: ACCOUNT } })
    expect(kept.split("\n").slice(0, -1)).toEqual([])
    expect(kept.split("\n").at(-1)).toBe("return acc.note")
  })

  it("emits ?: with a fallible branch as a bound conditional (only the taken branch runs)", () => {
    const value = e({
      k: "cond",
      test: e({ k: "var", ref: "l:c" }, BOOL),
      then: e({ k: "call", callee: "v:input.ts#f", args: [] }),
      else: e({ k: "lit", value: 0 }),
    })
    const text = body(value, { params: { c: BOOL }, functions: [fn("f", [{ k: "return", value: e({ k: "lit", value: 1 }) }], { params: [] })] })
    expect(text).toBe(["let cond_2 ← if c then do", "    let f_1 ← TsLeanCorpus.Input.f", "    pure f_1", "  else do", "    pure (TsLean.JsNum.int 0)", "return cond_2"].join("\n"))
  })

  it("lowers `x === undefined` on an option to isNone", () => {
    const value = e(
      { k: "eq", strict: true, negate: false, l: e({ k: "var", ref: "l:o" }, { k: "option", some: NUM, none: "undef" }), r: e({ k: "libConst", model: "lib:es/undefined#value" }, { k: "undef" }) },
      BOOL,
    )
    expect(body(value, { params: { o: { k: "option", some: NUM, none: "undef" } } })).toBe("return (o).isNone")
  })

  it("spreads in an array literal become list concatenation", () => {
    const value = e({
      k: "array",
      items: [
        { k: "spread", value: e({ k: "var", ref: "l:xs" }, { k: "array", elem: NUM, readonly: false }) },
        { k: "item", value: e({ k: "lit", value: 1 }) },
      ],
    }, { k: "array", elem: NUM, readonly: false })
    expect(body(value, { params: { xs: { k: "array", elem: NUM, readonly: false } } })).toBe("return (xs ++ (TsLean.List.ofArray [(TsLean.JsNum.int 1)]))")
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
    }, { k: "fn", params: [NUM], result: BOOL, throws: null })
    expect(body(value)).toBe(
      ["return (fun (a : TsLean.JsNum) => do", "    if a then", "      return true", "    return false)"].join("\n"),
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
    const translation = translate([m])
    const lines = translation.files[translation.modules.get("input.ts")!.file]!
    // T-P2-09-F4: a record is an abbrev of its canonical shape (fields sorted by name).
    expect(lines).toContain("abbrev Record_Account := TsLeanCorpus.Shapes.Shape_account_balance_note_7cb07334")
    expect(translation.files["TsLeanCorpus/Shapes.lean"]).toContain("structure Shape_account_balance_note_7cb07334 where\n  account : TsLean.JsString\n  balance : TsLean.JsNum\n  note : (Option TsLean.JsString)\n  deriving Repr, BEq")
    expect(lines).toContain("abbrev Enum_Kind := TsLean.JsString")
  })

  it("closes the throw effect over the call graph so error types unify", () => {
    const m = mod([
      // `inner` takes `x: number`: the call passes it (a call that omits a non-optional parameter is refused, T-FLOW-27).
      fn("outer", [{ k: "return", value: e({ k: "call", callee: "v:input.ts#inner", args: [e({ k: "var", ref: "l:x" })] }) }]),
      fn("inner", [{ k: "return", value: e({ k: "lit", value: 1 }) }], { throws: { k: "opaque", origin: { k: "lib", name: "es/Error" } } }),
    ])
    const text = translateOne({ module: m }).text
    expect(text).toContain("def outer (x : TsLean.JsNum)")
    expect(text).toContain("TsLean.JsResult TsLean.TslValue TsLean.JsNum")
  })

  it("qualifies cross-module callees", () => {
    const other = mod([fn("g", [{ k: "return", value: e({ k: "lit", value: 1 }) }], { params: [] })], {})
    const text = body(e({ k: "call", callee: "v:apps/other-mod.ts#g", args: [] }), { modules: [{ ...other, path: "apps/other-mod.ts", functions: [{ ...other.functions[0]!, id: "v:apps/other-mod.ts#g" }] } as TsirModule] })
    expect(text).toContain("let g_1 ← TsLeanCorpus.Apps.OtherMod.g")
  })

  it("coerces a plain value returned at an option type to some, and undefined to none", () => {
    const opt: TsirType = { k: "option", some: NUM, none: "undef" }
    const m = mod([
      fn("f", [
        { k: "if", cond: e({ k: "lit", value: true }, BOOL), then: [{ k: "return", value: e({ k: "libConst", model: "lib:es/undefined#value" }, { k: "undef" }) }], else: [] },
        { k: "return", value: e({ k: "lit", value: 1 }) },
      ], { result: opt }),
    ])
    const text = translateOne({ module: m }).declarationText
    expect(text).toContain("return none")
    expect(text).toContain("return (some (TsLean.JsNum.int 1))")
  })

  it("converts a thrown value to the function's declared thrown type: a record of another declaration is rebuilt (T-FLOW-07 reviewer: the `thrown` rule is pinned)", () => {
    const rec = (name: string, withNote: boolean): TsirTypeDecl =>
      ({ k: "record", id: `t:input.ts#${name}`, name, fields: [{ name: "a", type: NUM, optional: false }, ...(withNote ? [{ name: "note", type: STR, optional: true }] : [])], exact: false }) as TsirTypeDecl
    const src: TsirType = { k: "ref", decl: "t:input.ts#Src" }
    const dst: TsirType = { k: "ref", decl: "t:input.ts#Dst" }
    const m = mod(
      [fn("f", [{ k: "throw", value: e({ k: "var", ref: "l:s" }, src) }], { params: [["s", src]], throws: dst })],
      { types: [rec("Src", false), rec("Dst", true)] },
    )
    const text = translateOne({ module: m }).declarationText
    expect(text).toContain("note := none")
  })

  it("converts an array item to the element type: a record of another declaration is rebuilt (T-FLOW-07 reviewer: the `element` rule is pinned)", () => {
    const rec = (name: string, withNote: boolean): TsirTypeDecl =>
      ({ k: "record", id: `t:input.ts#${name}`, name, fields: [{ name: "a", type: NUM, optional: false }, ...(withNote ? [{ name: "note", type: STR, optional: true }] : [])], exact: false }) as TsirTypeDecl
    const src: TsirType = { k: "ref", decl: "t:input.ts#Src" }
    const dst: TsirType = { k: "ref", decl: "t:input.ts#Dst" }
    const dsts: TsirType = { k: "array", elem: dst, readonly: true }
    const items = [{ k: "item", value: e({ k: "var", ref: "l:s" }, src) }]
    const m = mod(
      [fn("f", [{ k: "return", value: e({ k: "array", items }, dsts) }], { params: [["s", src]], result: dsts })],
      { types: [rec("Src", false), rec("Dst", true)] },
    )
    expect(translateOne({ module: m }).declarationText).toContain("note := none")
  })
})

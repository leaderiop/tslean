import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isPureBody } from "../src/funs.ts"
import { translate } from "../src/index.ts"
import { declarationLines, translateOne } from "./support/translate-one.ts"

const NUM: TsirType = { k: "num" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const meta = { type: NUM, span: SPAN }

function expr(e: Record<string, unknown>): unknown {
  return { ...meta, ...e }
}

const X = expr({ k: "var", ref: "l:x" })
const lit = (value: number): unknown => expr({ k: "lit", value })
const numOp = (op: string, ...args: readonly unknown[]): unknown => expr({ k: "num", op, args })
const call = (name: string, ...args: readonly unknown[]): unknown => expr({ k: "call", callee: `v:input.ts#${name}`, args })

function fn(name: string, body: readonly unknown[], opts: { throws?: unknown; params?: string[] } = {}): TsirModule["functions"][number] {
  return {
    id: `v:input.ts#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: (opts.params ?? ["x"]).map((p) => ({ id: `l:${name}_${p}`, name: p, type: NUM })),
    result: NUM,
    throws: opts.throws ?? null,
    effects: { throws: opts.throws !== undefined, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body: body as TsirModule["functions"][number]["body"],
    span: SPAN,
    specs: null,
  } as TsirModule["functions"][number]
}

function fnDouble(): TsirModule["functions"][number] {
  return fn("double", [{ k: "return", value: numOp("add", X, X) }])
}

function module(functions: TsirModule["functions"]): TsirModule {
  return {
    path: "input.ts",
    types: [],
    functions,
    constants: [],
    externals: [],
    assumptions: [],
    diagnostics: [],
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    contentHash: "test",
  } as unknown as TsirModule
}

/** The Lean text of the declaration `name` of `m`, as `translate()` placed it in the module's file. */
function declText(m: TsirModule, name: string): string {
  const t = translateOne({ module: m })
  return declarationLines(t.translation, t.translation.declarations.get(`v:input.ts#${name}`)!, t.text).join("\n")
}

const outcomeOf = (m: TsirModule, name: string) => translate([m]).declarations.get(`v:input.ts#${name}`)!
/** The record type `AuthError` of `input.ts`, which a declared thrown type refers to. */
const AUTH_ERROR = { k: "record", id: "t:input.ts#AuthError", name: "AuthError", exact: true, fields: [{ name: "code", type: NUM, optional: false }] }
const withAuth = (m: TsirModule): TsirModule => ({ ...m, types: [AUTH_ERROR] }) as unknown as TsirModule

describe("error type names", () => {
  it("is generic (null) for never-throwing functions", () => {
    const m = module([fn("pure", [{ k: "return", value: lit(1) }])])
    expect(outcomeOf(m, "pure")).toMatchObject({ status: "emitted", errorType: "generic" })
    expect(declText(m, "pure")).toContain("{ε : Type}")
  })

  it("uses the thrown union decl when the thrown value is one type", () => {
    const m = withAuth(module([fn("fallible", [{ k: "return", value: lit(1) }], { throws: { k: "ref", decl: "t:input.ts#AuthError" } })]))
    expect(outcomeOf(m, "fallible")).toMatchObject({ status: "emitted", errorType: { declared: { k: "ref", decl: "t:input.ts#AuthError" } } })
    expect(declText(m, "fallible")).toContain("TsLean.JsResult TsLeanCorpus.Input.Record_AuthError")
  })

  it("uses TslValue for opaque thrown values (one error type composes across calls)", () => {
    const m = module([fn("fallible", [{ k: "return", value: lit(1) }], { throws: { k: "opaque", origin: { k: "lib", name: "es/Error" } } })])
    expect(outcomeOf(m, "fallible")).toMatchObject({ status: "emitted", errorType: "opaque" })
    const text = declText(m, "fallible")
    expect(text).not.toContain("inductive")
    expect(text).toContain("TsLean.JsResult TsLean.TslValue")
  })
})

describe("pure-vs-monadic discipline", () => {
  it("never-throwing functions are generic in the error type", () => {
    const m = module([fn("pure", [{ k: "return", value: numOp("add", X, lit(1)) }])])
    const pure = m.functions[0]!
    expect(isPureBody(pure)).toBe(true)
    const text = declText(m, "pure")
    // A function spelled like the emitter's `pure` is named `pure'` (T-P2-40:
    // a `def pure` would capture every `pure v` of its module's namespace).
    expect(text).toContain("def pure' {ε : Type} (pure_x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=")
    expect(text).not.toContain("termination_by")
    expect(text).not.toContain("decreasing_by")
  })

  it("throwing functions carry the union error type", () => {
    const m = withAuth(module([
      fn("fallible", [{ k: "return", value: lit(1) }], { throws: { k: "ref", decl: "t:input.ts#AuthError" } }),
    ]))
    expect(declText(m, "fallible")).toContain("TsLean.JsResult TsLeanCorpus.Input.Record_AuthError")
  })
})

describe("recursion", () => {
  it("marks self-recursion with partial_fixpoint and no termination synthesis", () => {
    const m = module([
      fn("count", [
        {
          k: "if",
          cond: numOp("gt", X, lit(0)),
          then: [{ k: "return", value: call("count", numOp("sub", X, lit(1))) }],
          else: [{ k: "return", value: lit(0) }],
        },
      ]),
    ])
    const lines = declText(m, "count")
    expect(outcomeOf(m, "count")).toMatchObject({ recursive: true })
    // `partial_fixpoint` is a clause AFTER the body, not a modifier before `def`.
    expect(lines).toMatch(/def count [^\n]*:=\n[\s\S]*\npartial_fixpoint$/)
    expect(lines).not.toContain("partial_fixpoint def")
    expect(lines).not.toContain("termination_by")
    // Its first statement, before the copy of a parameter too: the compiler cannot tell its outcome (T-P6-354).
    expect(lines).toMatch(/:=\n {2}do\n {4}TsLean\.mayNotEnd\n/)
    expect(declText(module([fn("count", [{ k: "return", value: X }])]), "count")).not.toContain("mayNotEnd")
  })

  it("groups a mutually recursive pair into a mutual block", () => {
    const m = module([
      fn("even", [{ k: "return", value: call("odd", numOp("sub", X, lit(1))) }]),
      fn("odd", [{ k: "return", value: call("even", numOp("sub", X, lit(1))) }]),
    ])
    const lines = translateOne({ module: m }).text
    expect(lines).toContain("mutual")
    expect(lines).toContain("end")
    expect(outcomeOf(m, "even")).toMatchObject({ recursive: true })
    expect(outcomeOf(m, "odd")).toMatchObject({ recursive: true })
  })

  it("pins a function-level mutual block byte for byte: `mutual`, members indented two spaces, `end`", () => {
    const m = module([
      fn("even", [{ k: "return", value: call("odd", numOp("sub", X, lit(1))) }]),
      fn("odd", [{ k: "return", value: call("even", numOp("sub", X, lit(1))) }]),
    ])
    const { text, translation } = translateOne({ module: m })
    expect(text.slice(text.indexOf("mutual\n"), text.indexOf("end TsLeanCorpus.Input\n\nnamespace TsLeanCorpus.Input\n-- extern"))).toBe(
      [
        "mutual",
        "  def even {ε : Type} (even_x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=",
        "    do",
        "      TsLean.mayNotEnd",
        "      let sub_1 ← TsLean.JsNum.sub x (TsLean.JsNum.int 1)",
        "      let odd_2 ← TsLeanCorpus.Input.odd sub_1",
        "      return odd_2",
        "  partial_fixpoint",
        "  def odd {ε : Type} (odd_x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=",
        "    do",
        "      TsLean.mayNotEnd",
        "      let sub_3 ← TsLean.JsNum.sub x (TsLean.JsNum.int 1)",
        "      let even_4 ← TsLeanCorpus.Input.even sub_3",
        "      return even_4",
        "  partial_fixpoint",
        "end",
        "",
      ].join("\n"),
    )
    // The members' lines are the indented `def`s inside the block.
    const lines = text.split("\n")
    expect(lines[translation.declarations.get("v:input.ts#even")!.leanLine - 1]).toMatch(/^ {2}def even /)
    expect(lines[translation.declarations.get("v:input.ts#odd")!.leanLine - 1]).toMatch(/^ {2}def odd /)
    expect(lines[translation.declarations.get("v:input.ts#even")!.leanLine - 2]).toBe("mutual")
  })

  it("keeps non-recursive functions out of mutual blocks", () => {
    const m = module([fn("a", [{ k: "return", value: lit(1) }]), fn("b", [{ k: "return", value: call("a", lit(0)) }])])
    expect(translateOne({ module: m }).text).not.toContain("mutual")
    expect(outcomeOf(m, "b")).toMatchObject({ recursive: false })
  })
})

describe("the module file", () => {
  it("assembles the types, functions and extern blocks of a module in namespaces", () => {
    const t = translate([module([fnDouble()])])
    expect(Object.keys(t.files)).toContain("TsLeanCorpus/Input.lean")
    const text = t.files["TsLeanCorpus/Input.lean"]!
    expect(text.match(/^namespace TsLeanCorpus\.Input$/gm)).toHaveLength(3)
    expect(text).toContain("end TsLeanCorpus.Input")
    expect(text).toContain("def double")
  })
})

describe("the acceptance grep", () => {
  it("no termination synthesis markers exist in the translator source", async () => {
    const { readdirSync, readFileSync } = await import("node:fs")
    const srcDir = join(import.meta.dirname, "../src")
    const banned = ["termination_by", "decreasing_by"]
    // `lean-tokens.ts` is the generated table of the toolchain's tokens, which
    // lists `termination_by` and `decreasing_by` precisely so a source name so
    // spelled is quoted (T-P2-46). It is exempt only while it stays pure data:
    // one `export const` of a set of string literals and nothing else (and
    // `gen-lean-tokens.mjs --check`, lean-reserved-names.test.ts, pins its
    // bytes to the toolchain's table).
    // A line counts as a comment only when ALL of it is comment: a `//` line,
    // or a line of a `/** … */` block (opened by a line starting `/**`,
    // continued by lines starting ` *`) holding no `*/` before its end — so
    // `/** x */ export const …` is code, and code cannot hide on a doc line.
    const tokens = readFileSync(join(srcDir, "lean-tokens.ts"), "utf8")
    const code: string[] = []
    let inDoc = false
    for (const l of tokens.split("\n")) {
      if (inDoc || l.startsWith("/**")) {
        if (inDoc) expect(l, "lean-tokens.ts: a doc-comment line starts with ` *`").toMatch(/^ \*/)
        const close = l.indexOf("*/", inDoc ? 0 : 2)
        expect(close === -1 || close === l.length - 2, `lean-tokens.ts: nothing follows */ in ${JSON.stringify(l)}`).toBe(true)
        inDoc = close === -1
        continue
      }
      if (l === "" || l.startsWith("//")) continue
      code.push(l)
    }
    expect(inDoc, "lean-tokens.ts: every doc comment is closed").toBe(false)
    expect(code[0]).toBe("export const LEAN_IDENT_TOKENS: ReadonlySet<string> = new Set([")
    expect(code.at(-1)).toBe("])")
    for (const line of code.slice(1, -1)) expect(line, "lean-tokens.ts holds only string entries").toMatch(/^  "[^"\\]*",$/)
    // The directories of the source as well.
    const under = (dir: string): readonly string[] => readdirSync(join(srcDir, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(join(dir, e.name)) : [join(dir, e.name)]))
    for (const file of under("").filter((f) => f.endsWith(".ts") && f !== "lean-tokens.ts")) {
      const text = readFileSync(join(srcDir, file), "utf8")
      for (const marker of banned) {
        expect(text.includes(marker), `${file} contains ${marker}`).toBe(false)
      }
    }
  })
})

/** T-P3-08: the translator consumes the effect/ownership facts. A function
 * whose summary says it writes a parameter has an update the
 * forward `def` cannot return: JavaScript's caller sees it, a Lean caller would
 * not. The front-end refuses every such function today (TSL-E313/E314 at
 * lowering, TSL-E300/E301/E307 in extraction), so this is the consumer's own
 * refusal for any other producer: never a silent forward emission. */
describe("a parameter-mutating function is refused, not emitted forward (T-P3-08)", () => {
  const writes = (name: string, effects: Partial<TsirModule["functions"][number]["effects"]>): TsirModule["functions"][number] => {
    const base = fn(name, [{ k: "return", value: X }])
    return { ...base, effects: { ...base.effects, ...effects } } as TsirModule["functions"][number]
  }

  it("mutatesParams: the registered TSL-E501 refusal line and no def; its users are TSL-E507", () => {
    const touched = writes("touch", { mutatesParams: ["l:touch_x" as never] })
    expect(outcomeOf(module([touched]), "touch")).toMatchObject({ status: "refused", code: "TSL-E501" })
    const user = fn("user", [{ k: "return", value: call("touch", X) }])
    const text = translateOne({ module: module([touched, user]) }).text
    expect(text.split("\n").some((l) => l.startsWith("def "))).toBe(false)
    expect(text).toMatch(/^-- TSL-E501: function touch: writes its parameter `x`, which is not proven uniquely owned/m)
    expect(text).toMatch(/^-- TSL-E507: function user: uses touch, which the translator refused \(TSL-E501\)$/m)
    const both = translate([module([touched, user])]).declarations
    expect(both.get("v:input.ts#touch")).toMatchObject({ status: "refused", code: "TSL-E501" })
    expect(both.get("v:input.ts#user")).toMatchObject({ status: "refused", code: "TSL-E507" })
  })

  it("a reassigned parameter is a mutable copy (a Lean parameter is immutable)", () => {
    const halve = fn("halve", [
      { k: "assign", target: { k: "local", local: "l:halve_x" }, value: numOp("sub", expr({ k: "var", ref: "l:halve_x" }), lit(1)) },
      { k: "return", value: expr({ k: "var", ref: "l:halve_x" }) },
    ])
    const lines = declText(module([halve]), "halve").split("\n")
    expect(lines[2]).toBe("    let mut halve_x := halve_x")
    // A parameter that is only read is not copied.
    expect(declText(module([fnDouble()]), "double")).not.toContain("let mut")
  })

  it("mutatesCaptures alone is not a refusal (the front-end sets it for any local reassignment)", () => {
    const counted = writes("counts", { mutatesCaptures: true })
    expect(declText(module([counted]), "counts")).toMatch(/^def counts/)
  })

  it("control: a function with no write is emitted", () => {
    const plain = fnDouble()
    expect(declText(module([plain]), "double")).toMatch(/^def double/)
  })
})

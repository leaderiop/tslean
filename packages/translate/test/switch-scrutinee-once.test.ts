import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { functionOf, translateOne } from "./support/translate-one.ts"

const REPO = resolve(import.meta.dirname, "../../..")
/** The emitted Lean of one module (no Lean process: `support/lean-probe.ts` would make this a spawning test). */
const moduleText = (m: TsirModule): string[] => {
  const translation = translate([m])
  return translation.files[translation.modules.get(m.path)!.file]!.split("\n")
}

/** T-CHK-31 (C09.31): a `switch` with case arms evaluates its scrutinee ONCE, like JavaScript, and every arm test compares
 * the bound value. `emitSwitch` bound the scrutinee up front (`subject`) but built each arm test over the scrutinee
 * EXPRESSION, so a call in it was emitted once more per arm (N arms: N+1 calls, the first result unused).
 *
 * The text of the emitted block, no process: (1) the reproduction from source; (2) hand-built TSIR for zero, one and many
 * arms and the scrutinee types a number, a string, a boolean and an optional number; (3) an atomic scrutinee (a local, a
 * literal) is not rebound. The Node-vs-Lean rows are in `switch-default-only.test.ts`. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const OPT_NUM: TsirType = { k: "option", some: NUM, none: "undef" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const expr = (e: Record<string, unknown>): TsirExpr => ({ type: NUM, span: SPAN, ...e }) as unknown as TsirExpr
const stmt = (s: Record<string, unknown>): TsirStmt => s as unknown as TsirStmt
const ret = (value: TsirExpr): TsirStmt => stmt({ k: "return", value })
const lit = (value: number | string | boolean, type: TsirType = NUM): TsirExpr => expr({ k: "lit", value, type })
const X = expr({ k: "var", ref: "l:x" })
const arm = (value: number | string | boolean | readonly (number | string | boolean)[], result: number): unknown => ({
  match: { k: "literal", values: Array.isArray(value) ? value : [value] },
  body: [ret(lit(result))],
  fallsThrough: false,
})
const sw = (scrutinee: TsirExpr, cases: readonly unknown[], dflt: readonly TsirStmt[] | null = [ret(lit(0))]): TsirStmt => stmt({ k: "switch", scrutinee, cases, default: dflt })

/** One callee per scrutinee type: `f(x)`, which the scrutinee calls. */
const CALLEES = {
  num: { callee: "f", result: NUM, params: { x: NUM } as Record<string, TsirType> },
  str: { callee: "g", result: STR, params: { x: NUM } as Record<string, TsirType> },
  bool: { callee: "h", result: BOOL, params: { x: NUM } as Record<string, TsirType> },
  opt: { callee: "k", result: OPT_NUM, params: { x: NUM } as Record<string, TsirType> },
}
const functions = Object.values(CALLEES).map((c) => functionOf("input.ts", c.callee, { params: c.params, result: c.result, body: [ret(c.result.k === "str" ? lit("v", STR) : c.result.k === "bool" ? lit(true, BOOL) : X)] }))
const callOf = (c: (typeof CALLEES)[keyof typeof CALLEES]): TsirExpr => expr({ k: "call", callee: `v:input.ts#${c.callee}`, args: [X], type: c.result })
const body = (stmts: readonly TsirStmt[]): readonly string[] => {
  const { outcome, bodyLines } = translateOne({ stmts }, { params: { x: NUM }, result: NUM, functions })
  expect(outcome.status).toBe("emitted")
  return bodyLines
}

/** The names `let <name> ← …Input.<callee> x` binds, in order. */
const boundBy = (lines: readonly string[], callee: string): string[] => lines.flatMap((l) => (l.match(new RegExp(`^\\s*let (\\w+) ← .*Input\\.${callee} x$`)) ?? []).slice(1))
const calls = (lines: readonly string[], callee: string): number => lines.filter((l) => new RegExp(`Input\\.${callee} x\\b`).test(l)).length

const LABELS: Record<keyof typeof CALLEES, (n: number) => number | string | boolean> = {
  num: (n) => n + 1,
  str: (n) => `s${n}`,
  bool: (n) => n % 2 === 0,
  opt: (n) => n + 1,
}

describe("a case-ful switch binds its scrutinee once (hand-built TSIR)", () => {
  for (const [kind, c] of Object.entries(CALLEES) as [keyof typeof CALLEES, (typeof CALLEES)[keyof typeof CALLEES]][]) {
    for (const arms of [1, 2, 3, 5]) {
      // a boolean has two distinct labels at most
      if (kind === "bool" && arms > 2) continue
      it(`${kind} scrutinee, ${arms} arm${arms === 1 ? "" : "s"} and a default: the call is emitted once, first, and every arm test reads the bound name`, () => {
        const cases = Array.from({ length: arms }, (_, i) => arm(LABELS[kind](i), i + 1))
        const lines = body([sw(callOf(c), cases)])
        expect(calls(lines, c.callee)).toBe(1)
        const [bound] = boundBy(lines, c.callee)
        expect(bound).toBeDefined()
        // the call is the first line, and the tests come after it
        expect(lines[0]).toMatch(new RegExp(`^let ${bound} ← `))
        const tests = lines.slice(1).filter((l) => /\bif\b/.test(l) || /\bmatch\b/.test(l))
        expect(tests.length).toBeGreaterThanOrEqual(arms)
        // every arm's test mentions the bound name (an optional number compares through a `match` that binds `eq_n`)
        const readers = lines.slice(1).filter((l) => new RegExp(`\\b${bound}\\b`).test(l))
        expect(readers.length).toBeGreaterThanOrEqual(arms)
        // and nothing but the bound name is compared: the callee and `x` appear in no test
        expect(lines.slice(1).filter((l) => /\bx\b/.test(l))).toEqual([])
      })
    }

    it(`${kind} scrutinee, cases and NO default: the call is still emitted once`, () => {
      const lines = body([sw(callOf(c), [arm(LABELS[kind](0), 1), arm(LABELS[kind](1), 2)], null), ret(lit(9))])
      expect(calls(lines, c.callee)).toBe(1)
      expect(lines[0]).toMatch(/^let \w+ ← /)
    })
  }

  it("a grouped arm (`case 1: case 2:`) compares the bound name once per label, the call once", () => {
    const lines = body([sw(callOf(CALLEES.num), [arm([1, 2, 3], 1), arm(4, 2)])])
    expect(calls(lines, "f")).toBe(1)
    const [bound] = boundBy(lines, "f")
    const first = lines.find((l) => l.startsWith("if "))!
    expect(first.match(new RegExp(`\\b${bound}\\b`, "g"))).toHaveLength(3)
    expect(first).not.toMatch(/Input\.f/)
  })

  it("zero arms: the default-only path of T-CHK-22 is unchanged (the call is bound once, nothing else is bound for the tests)", () => {
    const withDefault = body([sw(callOf(CALLEES.num), [], [ret(lit(7))])])
    expect(calls(withDefault, "f")).toBe(1)
    expect(withDefault.filter((l) => l.includes("switch_") || /\bif\b/.test(l))).toEqual([])
    const bare = body([sw(callOf(CALLEES.num), [], null), ret(lit(1))])
    expect(calls(bare, "f")).toBe(1)
    expect(bare.some((l) => l.includes("switch_"))).toBe(false)
  })

  it("zero arms with a scrutinee that is no identifier: nothing is bound for the tests", () => {
    const concat = expr({ k: "strConcat", parts: [expr({ k: "var", ref: "l:s", type: STR }), lit("!", STR)], type: STR })
    const { bodyLines } = translateOne({ stmts: [sw(concat, [], [ret(lit(7))])] }, { params: { s: STR }, result: NUM })
    expect(bodyLines.some((l) => l.includes("switch_"))).toBe(false)
  })

  it("a local read at a narrowed type (declared optional, used as a number) is unwrapped once, not once per arm", () => {
    const narrowed = expr({ k: "var", ref: "l:o", type: NUM })
    const { outcome, bodyLines } = translateOne({ stmts: [sw(narrowed, [arm(1, 1), arm(2, 2), arm(3, 3)])] }, { params: { o: OPT_NUM }, result: NUM })
    expect(outcome.status).toBe("emitted")
    expect(bodyLines.filter((l) => l.includes(".getDM"))).toHaveLength(1)
    expect(bodyLines.filter((l) => /\b(if|else if) /.test(l) && l.includes("o_some"))).toHaveLength(3)
  })

  it("a constant whose Lean term is an identifier but no name of ours (`none`) is bound by a fresh `let`, never read as a local named `none`", () => {
    const none = expr({ k: "libConst", model: "lib:es/undefined#value", type: OPT_NUM })
    const { bodyLines } = translateOne({ stmts: [sw(none, [arm(1, 1), arm(2, 2)])] }, { result: NUM })
    const text = bodyLines.join("\n")
    expect(text).toMatch(/let switch_\d+ := none/)
    expect(text).not.toContain("«none»")
  })

  it("a scrutinee that is no identifier (a string concatenation) is bound once with `let switch_n := …` and the tests read that name", () => {
    const concat = expr({ k: "strConcat", parts: [expr({ k: "var", ref: "l:s", type: STR }), lit("!", STR)], type: STR })
    const { outcome, bodyLines } = translateOne({ stmts: [sw(concat, [arm("a!", 1), arm("b!", 2), arm("c!", 3)])] }, { params: { s: STR }, result: NUM })
    expect(outcome.status).toBe("emitted")
    const binds = bodyLines.filter((l) => /^\s*let switch_\d+ := /.test(l))
    expect(binds).toHaveLength(1)
    const name = binds[0]!.match(/let (switch_\d+) :=/)![1]!
    expect(bodyLines.join("\n").match(/JsString\.append/g)).toHaveLength(1)
    expect(bodyLines.filter((l) => /\b(if|else if) /.test(l) && l.includes(name))).toHaveLength(3)
    expect(bodyLines.filter((l) => /\b(if|else if) /.test(l) && /\bs\b/.test(l))).toEqual([])
  })

  it("a scrutinee that reads a call's result is bound AFTER that call (the `let switch_n` is not hoisted above the binding it uses)", () => {
    const derived = expr({ k: "strConcat", parts: [callOf(CALLEES.str), lit("!", STR)], type: STR })
    const lines = body([sw(derived, [arm("a!", 1), arm("b!", 2)])])
    const call = lines.findIndex((l) => /^\s*let (\w+) ← .*Input\.g x$/.test(l))
    const [, callName] = lines[call]!.match(/^\s*let (\w+) ←/)!
    const bind = lines.findIndex((l) => /^\s*let switch_\d+ := /.test(l))
    expect(call).toBeGreaterThanOrEqual(0)
    expect(bind).toBeGreaterThan(call)
    expect(lines[bind]).toContain(callName!)
    expect(calls(lines, "g")).toBe(1)
  })

  it("control: an atomic scrutinee (a local, a literal) is not rebound and the tests read it as before", () => {
    const local = body([sw(X, [arm(1, 1), arm(2, 2)])])
    expect(local.some((l) => l.includes("switch_"))).toBe(false)
    expect(local.filter((l) => /^\s*(else )?if /.test(l)).length).toBe(2)
    expect(local.join("\n")).toMatch(/if \(x == \(TsLean\.JsNum\.int 1\)\) then/)
    const constant = body([sw(lit(5), [arm(1, 1), arm(5, 2)])])
    expect(constant.some((l) => l.includes("switch_") || l.startsWith("let "))).toBe(false)
  })

  it("a number scrutinee compares with `==`, an optional number through `JsNum.strictEq` on the bound name", () => {
    const num = body([sw(callOf(CALLEES.num), [arm(1, 1), arm(2, 2)])])
    const [n] = boundBy(num, "f")
    expect(num.join("\n")).toContain(`if (${n} == (TsLean.JsNum.int 1)) then`)
    const opt = body([sw(callOf(CALLEES.opt), [arm(1, 1), arm(2, 2)])])
    const [o] = boundBy(opt, "k")
    expect(opt.join("\n")).toMatch(new RegExp(`match ${o}, \\(some \\(TsLean\\.JsNum\\.int 1\\)\\) with`))
    expect(opt.join("\n")).toMatch(new RegExp(`match ${o}, \\(some \\(TsLean\\.JsNum\\.int 2\\)\\) with`))
    expect(opt.join("\n")).toContain("TsLean.JsNum.strictEq")
  })
})

describe("the reproduction, from source (the call is bound once, whatever the arms)", () => {
  it("`switch (check(x)) { case 1: …; case 2: …; default: … }` emits one `check x`, before the chain", async () => {
    const { program, outcomes } = await extractTypeValid("packages/translate/test/fixtures/switch-default-only/tsconfig.json", { repoRoot: REPO })
    const path = "packages/translate/test/fixtures/switch-default-only/input.ts"
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${path}#`) && o.status !== "extracted")).toEqual([])
    const text = moduleText(program.modules.find((m) => m.path === path)!).join("\n")
    for (const [fn, arms] of [["swRepro", 2], ["swThrowing", 3]] as const) {
      const from = text.indexOf(`def ${fn} `)
      const fnText = text.slice(from, text.indexOf("\ndef ", from + 1) === -1 ? undefined : text.indexOf("\ndef ", from + 1))
      expect(fnText.match(/Input\.check x/g), fn).toHaveLength(1)
      const [, bound] = fnText.match(/let (\w+) ← \S*Input\.check x/)!
      expect(fnText.match(new RegExp(`\\b${bound}\\b`, "g")), fn).toHaveLength(1 + arms)
      // the call comes before the first `if`
      expect(fnText.indexOf("Input.check x"), fn).toBeLessThan(fnText.indexOf("if "))
    }
  })
})

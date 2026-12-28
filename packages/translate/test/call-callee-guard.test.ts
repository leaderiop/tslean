import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { readTsirGoldens } from "./support/golden-source.ts"
import { functionOf, moduleOf, translateOne } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { defectMet } from "./support/no-defects.ts"

const recorded = recordings(import.meta.url)

/** T-FLOW-17 (C01.13, D-02): the translator can never emit an application whose head has an `Option` type.
 * A callee of an `Option` type is bound through the narrowing unwrap (`getDM (failModel unsupported)`) in the one
 * `case "call"` path, and `assertCalleeApplicable` is the invariant behind it: whatever head is still an option when the
 * application is built (the unwrap was not applied, or the callee is an option of an option) is a
 * `ts-lean internal error:` at translate time, not `Function expected` in `lake env lean`. The guard is exercised
 * three ways, none of which runs Lean: hand-built TSIR (the violated invariant throws, the satisfied one emits),
 * a source scan (one site), and the translation of every program the repository holds. */

/** The repository root (not `support/lean-probe.ts`: this file spawns nothing, so it stays in the unit project). */
const REPO = resolve(import.meta.dirname, "../../..")
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const fnOf = (params: TsirType[] = [NUM], result: TsirType = NUM): TsirType => ({ k: "fn", params, result, throws: null })
const optionOf = (some: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some, none })
const e = (fields: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...fields }) as unknown as TsirExpr
const num = (n: number): TsirExpr => e({ k: "lit", value: n })
const callOf = (callee: string, ...args: TsirExpr[]): TsirExpr => e({ k: "call", callee, args })
/** The source without its comments (a prose mention of a helper is not a use). */
const withoutComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
const GET_DM = ".getDM (TsLean.failModel TsLean.ModelError.unsupported)"

describe("the call of an Option-typed callee is unwrapped before it is applied (T-FLOW-17)", () => {
  it("a parameter `g: (n) => number | undefined`: one `getDM` binding, then the application of the unwrapped name", () => {
    const { outcome, bodyLines } = translateOne({ expr: callOf("l:g", num(3)) }, { params: { g: optionOf(fnOf()) } })
    expect(outcome.status).toBe("emitted")
    expect(bodyLines).toEqual([
      `let g_some_1 ← g${GET_DM}`,
      "let g_2 ← g_some_1 (TsLean.JsNum.int 3)",
      "return g_2",
    ])
  })

  it("the unwrap follows the argument bindings (JavaScript evaluates the arguments before it finds the callee is not callable)", () => {
    const arg = e({ k: "num", op: "add", args: [num(1), num(2)] })
    const { bodyLines } = translateOne({ expr: callOf("l:g", arg) }, { params: { g: optionOf(fnOf()) } })
    expect(bodyLines.findIndex((l) => l.includes("JsNum.add"))).toBeLessThan(bodyLines.findIndex((l) => l.includes("getDM")))
    expect(bodyLines.findIndex((l) => l.includes("getDM"))).toBeLessThan(bodyLines.findIndex((l) => l.includes("g_some_")  && !l.includes("getDM")))
  })

  it("the unwrap is keyed by the declared type, through aliases of any depth and for `| null` too", () => {
    const alias = (n: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: `t:input.ts#${n}`, name: n, target }) as TsirTypeDecl
    const types = [alias("Maybe", optionOf(fnOf())), alias("Again", { k: "ref", decl: "t:input.ts#Maybe" } as TsirType)]
    for (const type of [{ k: "ref", decl: "t:input.ts#Maybe" } as TsirType, { k: "ref", decl: "t:input.ts#Again" } as TsirType, optionOf(fnOf(), "null")]) {
      const { outcome, bodyLines } = translateOne({ expr: callOf("l:g", num(1)) }, { params: { g: type }, types })
      expect({ type, status: outcome.status }).toEqual({ type, status: "emitted" })
      expect(bodyLines[0]).toBe(`let g_some_1 ← g${GET_DM}`)
    }
  })

  it("a callee that is not an option is applied as it was (a function parameter, a lambda-typed local): no unwrap, no `getDM`", () => {
    const { bodyLines } = translateOne({ expr: callOf("l:g", num(3)) }, { params: { g: fnOf() } })
    expect(bodyLines).toEqual(["let g_1 ← g (TsLean.JsNum.int 3)", "return g_1"])
  })

  it("a module constant of an `Option` of a function type is unwrapped too, with its declared type (its `ε` is an auto-bound implicit)", () => {
    const constant = { id: "v:input.ts#G", name: "G", exported: false, type: optionOf(fnOf()), value: e({ k: "lit", value: null }, optionOf(fnOf())), span: SPAN }
    const { outcome, bodyLines } = translateOne({ expr: callOf("v:input.ts#G", num(3)) }, { constants: [constant as never] })
    expect(outcome.status).toBe("emitted")
    expect(bodyLines[0]).toMatch(/^let G_some_1 ← \([\w.]*G : \(Option \(TsLean\.JsNum → TsLean\.JsResult ε TsLean\.JsNum\)\)\)\.getDM /)
    expect(bodyLines[1]).toMatch(/^let G_2 ← G_some_1 \(TsLean\.JsNum\.int 3\)$/)
  })

  it("a zero-argument call of an optional callee applies the unwrapped value to `()`", () => {
    const { bodyLines } = translateOne({ expr: callOf("l:g") }, { params: { g: optionOf(fnOf([])) } })
    expect(bodyLines).toEqual([`let g_some_1 ← g${GET_DM}`, "let g_2 ← g_some_1 ()", "return g_2"])
  })

  it("the invariant: a callee that is still an option after the unwrap (an option of an option) is an internal error, not `Function expected`", () => {
    const nested = optionOf(optionOf(fnOf()))
    expect(defectMet(() => translateOne({ expr: callOf("l:g", num(1)) }, { params: { g: nested } }))).toMatch(/ts-lean internal error: the call of l:g applies a value of an Option type \(an option of an option\)/)
  })

  it("an option of an alias of an option is the same internal error (the guard resolves aliases)", () => {
    const types = [{ k: "alias", id: "t:input.ts#M", name: "M", target: optionOf(fnOf()) } as TsirTypeDecl]
    const nested = optionOf({ k: "ref", decl: "t:input.ts#M" } as TsirType)
    expect(defectMet(() => translateOne({ expr: callOf("l:g", num(1)) }, { params: { g: nested }, types }))).toMatch(/ts-lean internal error: the call of l:g applies a value of an Option type/)
  })

  it("a local bound in the body (a `let` of an option of a function) is unwrapped like a parameter", () => {
    const g = e({ k: "var", ref: "l:h" }, optionOf(fnOf()))
    const stmts = [
      { k: "let", id: "l:h", name: "h", type: optionOf(fnOf()), mutable: false, init: g, span: SPAN },
      { k: "return", value: callOf("l:h", num(2)), span: SPAN },
    ]
    const { outcome, text } = translateOne({ fn: functionOf("input.ts", "probe", { params: { g: optionOf(fnOf()) }, result: NUM, body: stmts as never }) })
    expect(outcome.status).toBe("emitted")
    expect(text).toMatch(/let h_some_\d+ ← h\.getDM/)
    expect(text).toMatch(/← h_some_\d+ \(TsLean\.JsNum\.int 2\)/)
  })
})

describe("no program the repository holds applies an Option-typed head (T-FLOW-17)", () => {
  /** Count the unwrapped callees of an emitted module: a `getDM` binding whose bound name is the head of the next application. */
  const unwrappedCallees = (text: string): number => [...text.matchAll(/let (\w+)_some_(\d+) ← [^\n]*\.getDM [^\n]*\n\s+let \w+ ← \1_some_\2 /g)].length

  it("the golden TSIR corpus translates with the invariant active (a violation is an internal error)", () => {
    const { modules } = readTsirGoldens(join(REPO, "fixtures/golden/tsir"))
    expect(modules.length).toBeGreaterThan(40)
    const translation = translate(modules)
    expect(translation.projectRefusals).toEqual([])
    expect([...translation.declarations.values()].filter((d) => d.status === "emitted").length).toBeGreaterThan(100)
  })

  it("the T-FLOW-15 sweep fixture (seven forms of an optional callee) translates, every function emitted, each form unwrapped", async () => {
    const dir = "packages/front/test/fixtures/internal-error-sweep"
    const { program } = await recorded(`${dir}/tsconfig.json`)
    const modules = program.modules.filter((m) => m.path.startsWith(dir))
    const translation = translate(modules)
    expect(translation.projectRefusals).toEqual([])
    const statuses = [...translation.declarations].filter(([key]) => key.startsWith("v:")).map(([key, d]) => ({ name: key.split("#")[1], status: d.status }))
    expect(statuses.filter((s) => s.status !== "emitted")).toEqual([])
    const text = modules.map((m) => translation.files[translation.modules.get(m.path)!.file]).join("\n")
    // viaIndexNumber, viaIndexRecord, viaParameter, viaNullable, viaPropertyLocal, viaMapGet, viaForOf, viaAlias, viaModuleConstant.
    expect(unwrappedCallees(text)).toBeGreaterThanOrEqual(9)
  })

  it("this task's fixture (the forms, the optional calls, the closures, the loops, the try) translates with every callee unwrapped", async () => {
    const dir = "packages/translate/test/fixtures/callee-option-unwrap"
    let text = ""
    // `viaIndex` has a program of its own (T-P6-498).
    for (const config of ["tsconfig.json", "tsconfig.any-code.json"]) {
      const { program } = await recorded(`${dir}/${config}`)
      const modules = program.modules.filter((m) => m.path.startsWith(dir))
      const translation = translate(modules)
      expect(translation.projectRefusals).toEqual([])
      text += modules.map((m) => `${translation.files[translation.modules.get(m.path)!.file]}\n`).join("")
    }
    // Exactly the call sites whose callee is declared optional (the plain calls of `apply`, `dbl`, `recN` … are not counted);
    // 43 since T-P6-56 extracts `viaBoth` (a callee declared `Fn | null | undefined`, unwrapped through `val?`);
    // 45 since T-P6-334 accepts `g && g(n)`: `andCall` (`Fn | undefined`) and `andNullCall` (`Fn | null`).
    expect(unwrappedCallees(text)).toBe(45)
  })
})

describe("the unwrap has one home (T-FLOW-17)", () => {
  const SRC = join(REPO, "packages/translate/src")
  const under = (dir: string): readonly string[] =>
    readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? under(join(dir, f.name)) : f.name.endsWith(".ts") ? [join(dir, f.name)] : []))
  const sources = new Map(under("").map((f) => [f, withoutComments(readFileSync(join(SRC, f), "utf8"))]))
  const count = (needle: string): number => [...sources.values()].reduce((n, source) => n + source.split(needle).length - 1, 0)

  // `case "call"` of the dispatch is `expr/call.ts#emitCall`. `stryker.config.skip.json` names this test by its title.
  it("`optionCallee(` and `assertCalleeApplicable(` are each defined once and called once, both inside `case \"call\"`", () => {
    for (const name of ["optionCallee", "assertCalleeApplicable"]) {
      expect(count(`function ${name}(`), `${name} definitions`).toBe(1)
      expect(count(`${name}(`), `${name} uses`).toBe(2)
    }
    const call = sources.get("expr/call.ts")!
    const from = call.indexOf("export function emitCall(")
    expect(from).toBeGreaterThan(-1)
    const caseCall = call.slice(from, call.indexOf("\n}\n", from))
    expect(caseCall).toContain("optionCallee(callee, ctx)")
    expect(caseCall).toContain("assertCalleeApplicable(callee, unwrapped !== undefined, ctx)")
  })

  it("no application is built from a callee reference anywhere else in the translator", () => {
    const applications = [...sources].flatMap(([f, source]) => [...source.matchAll(/ctx\.lean\.ref\(callee\)|ctx\.lean\.ref\(String\(expr\.callee\)\)/g)].map(() => f))
    expect(sources.size).toBeGreaterThan(60)
    expect(applications).toEqual(["expr/call.ts"])
  })
})

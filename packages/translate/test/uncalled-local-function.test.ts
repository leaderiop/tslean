import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { externalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { COUNTER, FN, NUM, REL as BACKWARD_REL, STR, TYPES, assign, at, call, e, field, fn, lambda, let_, lit, local, num, ret, sub, thr } from "./support/backward-module.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P6-169: a local function that nothing calls, or that only throws and whose calls do not name its result type, is
 * emitted at its declared type; one whose type a use fixes keeps its text. Every row runs the fixture function in Node and
 * becomes a `#guard` on the emitted Lean (the value, or that it throws), through the real compiler. */

const DIR = "packages/translate/test/fixtures/uncalled-local-function"
const REL = `${DIR}/input.ts`

/** The arguments of each function's rows; every other exported function of the fixture takes one number ({@link NUMBERS}). */
const ROWS: Readonly<Record<string, readonly (readonly unknown[])[]>> = {
  uncalledInLoop: [[[]], [[2, 3]]],
  throwsMapped: [[[]], [[2, 3]]],
  fixedCallback: [[[]], [[2, 3]]],
  fixedParameter: [[(n: number) => n, 7]],
  fixedConditionalParameter: [[(n: number) => n, 1], [(n: number) => n, 7]],
}
const NUMBERS = [[0], [1], [2], [7]]

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    // The only function a row passes is the identity.
    case "fn":
      return "(fun n => pure n)"
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

type Observed = { readonly value: unknown } | { readonly thrown: true }

/** What the function does in Node; a function it returns is called with 5. */
function observe(fn: (...args: readonly unknown[]) => unknown, args: readonly unknown[]): Observed {
  try {
    const value = fn(...args)
    return { value: typeof value === "function" ? (value as (n: number) => unknown)(5) : value }
  } catch {
    return { thrown: true }
  }
}

function guardFor(name: string, args: readonly unknown[], node: Observed, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const applied = [name, ...fn.params.map((p, i) => term(args[i], p.type, mod))].join(" ")
  const call = fn.result.k === "fn" ? `(${applied}) >>= fun g => g (TsLean.JsNum.int 5)` : applied
  const type = fn.result.k === "fn" ? fn.result.result : fn.result
  // A record result is only ever thrown past: its row never compares a value.
  const arm = "thrown" in node ? "| some (.error _) => true" : `| some (.ok v) => v == ${term(node.value, type, mod)}`
  return `#guard (match ((${call} : TsLean.JsResult TsLean.TslValue _)).run with ${arm} | _ => false)`
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly text: string; readonly names: readonly string[]; readonly js: Record<string, (...args: readonly unknown[]) => unknown> }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
  return { mod, text: moduleText(mod).join("\n"), names: Object.keys(js), js }
}

const probe = (mod: TsirModule, text: string, guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The types the local functions of `fn` named `local` carry, in source order; `undefined`: no ascription. */
function ascribed(text: string, fn: string, local = "f"): readonly (string | undefined)[] {
  const body = new RegExp(`^def ${fn} [\\s\\S]*?(?=^(?:def|end|theorem) |(?![\\s\\S]))`, "m").exec(text)![0]
  return [...body.matchAll(new RegExp(`^ *let (?:mut )?${local}(?: : (.*?))? := `, "gm"))].map((m) => m[1])
}

describe("a local function no use of which fixes its type (T-P6-169)", () => {
  it("every row agrees with Node in the real Lean compiler, for every function of the fixture", { timeout: 900000 }, async () => {
    const { mod, text, names, js } = await fixture()
    expect(names.length).toBeGreaterThan(70)
    const observed = names.flatMap((name) => (ROWS[name] ?? NUMBERS).map((args) => ({ name, args, node: observe(js[name]!, args) })))
    // Both outcomes occur, so neither arm of the guard is idle.
    expect(new Set(observed.map((o) => "thrown" in o.node))).toEqual(new Set([true, false]))
    const outcome = await lean(probe(mod, text, observed.map((o) => guardFor(o.name, o.args, o.node, mod))), { name: "UncalledLocalFunctionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong outcome are rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod, text } = await fixture()
    const wrong = [guardFor("uncalled", [7], { value: 8 }, mod), guardFor("throwsMember", [1], { value: 1 }, mod), guardFor("throwsVoid", [1], { thrown: true }, mod)]
    const outcome = await lean(probe(mod, text, wrong), { name: "UncalledLocalFunctionControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("the function carries its declared type, and one whose type a use fixes keeps its text", async () => {
    const { text, names } = await fixture()
    // `uncalledSibling`: the second of its two functions is fixed by a use, which says nothing of the first.
    // T-P6-358: a local that holds a function the caller gave, and that nothing reads, is not in the text.
    const takenOut = ["fixedParameter", "fixedConditionalParameter"]
    const expected = (name: string): readonly boolean[] => (takenOut.includes(name) ? [] : name === "uncalledSibling" ? [true, false] : [!name.startsWith("fixed")])
    expect(Object.fromEntries(names.map((name) => [name, ascribed(text, name).map((t) => t !== undefined)]))).toEqual(Object.fromEntries(names.map((name) => [name, expected(name)])))
    expect(["uncalled", "uncalledOption", "uncalledVoid", "throwsMember", "throwsInTry"].map((name) => ascribed(text, name)[0])).toEqual([
      "(TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum)",
      "(Option (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))",
      "(Unit → TsLean.JsResult ε Unit)",
      "(TsLean.JsNum → TsLean.JsResult TsLean.TslValue (List TsLean.JsNum))",
      "(Unit → TsLean.JsResult TsLean.TslValue TsLean.JsNum)",
    ])
    // A copy has the type of the function it copies.
    expect([...ascribed(text, "uncalledCopied", "g"), ...ascribed(text, "uncalledCopied", "h")]).toEqual([undefined, undefined])
  })

  // No TypeScript here reaches an external that takes a function, so this is written in TSIR.
  it("a function handed to an external keeps its text", { timeout: 900000 }, async () => {
    const mod = moduleOf(BACKWARD_REL, { functions: [fn("handedOn", [], NUM, [let_("f", FN, lambda([], [ret(lit(1))], [])), ret(e("extCall", NUM, { ext: "x:es/ArrayConstructor#of", args: [local("f", FN)] }))])] })
    const text = moduleText(mod).join("\n")
    expect(ascribed(text, "handedOn")).toEqual([undefined])
    const external = ["namespace TsLeanCorpus.External", externalSignature("x:es/ArrayConstructor#of", [FN], NUM).decl, "end TsLeanCorpus.External"]
    const outcome = await lean([HEADER([mod]), ...external, text].join("\n"), { name: "UncalledLocalFunctionExternal" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  // The front-end refuses a function that writes its parameter, so these are written in TSIR.
  it("in a backward function the declared type carries the post-state in its error type", { timeout: 900000 }, async () => {
    const unary = (result: TsirType): TsirType => ({ k: "fn", params: [NUM], result, throws: null }) as TsirType
    const identity = e("lambda", unary(NUM), { params: [{ id: "l:b", name: "b", type: NUM }], body: local("b", NUM), captures: [] })
    const make = e("lambda", unary(unary(NUM)), { params: [{ id: "l:a", name: "a", type: NUM }], body: identity, captures: [] })
    const bump = assign(sub(at("c"), "n"), num("add", field(local("c", COUNTER), "n", NUM), lit(1)))
    const mod = moduleOf(BACKWARD_REL, {
      types: TYPES,
      functions: [
        fn("uncalled", [["c", COUNTER]], NUM, [bump, let_("f", FN, lambda([], [ret(lit(1))], [])), ret(lit(1))], { mutates: ["c"] }),
        fn("onlyThrows", [["c", COUNTER]], NUM, [bump, let_("f", FN, lambda([], [thr(lit("z"))], [])), ret(lit(1))], { mutates: ["c"], throws: STR }),
        fn("returned", [["c", COUNTER]], NUM, [bump, let_("make", unary(unary(NUM)), make), let_("f", unary(NUM), call("make", [lit(1)], unary(NUM), "l:")), ret(lit(1))], { mutates: ["c"] }),
      ],
    })
    const text = moduleText(mod).join("\n")
    for (const name of ["uncalled", "onlyThrows", "returned"]) expect(ascribed(text, name)[0], name).toMatch(/JsResult \((?:ε|TsLean\.TslValue) × .*Record_Counter\) TsLean\.JsNum\)$/)
    const outcome = await lean([HEADER([mod]), text].join("\n"), { name: "UncalledLocalFunctionBackward" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})

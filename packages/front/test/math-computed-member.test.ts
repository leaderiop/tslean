import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-58: `Math[k](a…)`, where `Math` is the library's own global by symbol and `k`'s checker type is a union of string
 * literals each naming a `Math` function whose catalogue row has a form admitting the call, lowers to a match on `k`
 * (`k === m₁ ? Math.m₁(a…) : … : (undefined as T)`): one guarded arm per member in code-unit order, each the row's
 * `libCall` by model id, and a fallback that is `undefined` unwrapped under a recorded TSL-S4 `cast` assumption (a model
 * failure, never another arm's call). A `string` key, a member without a modelled row, a form that does not admit the call,
 * an optional chain, a constant key and a key expression that is not a plain read stay `TSL-E213`, now
 * located and named. Node agreement of the lowered match: `packages/translate/test/math-computed-member.test.ts`, whose
 * fixture directory holds both sides. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/translate/test/fixtures/math-computed-member"

async function extracted(dir: string) {
  const result = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const rel = `${dir}/input.ts`
  const mod = result.program.modules.find((m) => m.path === rel) as TsirModule
  const status = (name: string): readonly [string, readonly string[]] => {
    const outcome = result.outcomes.find((o) => o.decl === `v:${rel}#${name}`)!
    return [outcome.status, outcome.codes]
  }
  const diagnostics = (result.program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  const source = readFileSync(join(repositoryRoot(), rel), "utf8").split("\n")
  const at = (name: string): string[] => {
    const first = source.findIndex((line) => new RegExp(`^(export )?function ${name}\\(`).test(line)) + 1
    const last = first + source.slice(first).findIndex((line) => line === "}") + 1
    if (first === 0) throw new Error(`no function ${name} in ${rel}`)
    return diagnostics.filter((d) => d.span.file === rel && d.span.line >= first && d.span.line <= last).map((d) => `${d.code} ${d.message}`)
  }
  return { mod, status, at }
}

/** The returned expression of a function whose last statement returns a value. */
function returned(mod: TsirModule, name: string): TsirExpr {
  const body = mod.functions.find((f) => f.name === name)!.body
  const last = body[body.length - 1]!
  if (last.k !== "return" || last.value === null) throw new Error(`${name}: no returned value`)
  return last.value
}

/** The match's arms as `[tested key, model, form, argument kinds]`; the fallback after the last guarded arm must be the
 * failing assumption (`undefined` as the call's type), never a call. */
function arms(expr: TsirExpr): (readonly [string, string, string | null, readonly string[]])[] {
  const out: (readonly [string, string, string | null, readonly string[]])[] = []
  let at = expr
  while (at.k === "cond") {
    const test = at.test
    if (test.k !== "eq" || !test.strict || test.negate || test.r.k !== "lit" || at.then.k !== "libCall") throw new Error(`not a match arm: ${JSON.stringify(at.test)}`)
    expect(at.then.receiver).toBeNull()
    expect(at.then.type).toEqual(expr.type)
    out.push([test.r.value as string, at.then.model, at.then.form ?? null, at.then.args.map((a) => a.k)])
    at = at.else
  }
  if (at.k !== "assumeCast") throw new Error(`the fallback is not the failing assumption: ${at.k}`)
  expect(at.arg).toMatchObject({ k: "libConst", type: { k: "option", some: expr.type, none: "undef" } })
  expect(at.to).toEqual(expr.type)
  expect(String(at.assumption)).toMatch(/^a:cast\.\d+$/)
  return out
}

const ROUNDING = (args: readonly string[]) => [
  ["ceil", "lib:es/Math#ceil", "Math.ceil", args],
  ["floor", "lib:es/Math#floor", "Math.floor", args],
  ["round", "lib:es/Math#round", "Math.round", args],
  ["trunc", "lib:es/Math#trunc", "Math.trunc", args],
]

describe("a computed `Math` member call over a literal-union key lowers to a match on the key (T-P6-58)", () => {
  it("every accepted declaration extracts", async () => {
    const { status } = await extracted(DIR)
    for (const name of ["diffRound", "rounded", "extreme", "signOrAbs", "viaPredicate"]) expect(status(name), name).toEqual(["extracted", []])
  })

  it("the call is a match: one strict `eq` test per member in code-unit order, each arm the row's call by model id", async () => {
    const { mod } = await extracted(DIR)
    const rounded = returned(mod, "rounded") as Extract<TsirExpr, { k: "cond" }>
    expect(arms(rounded)).toEqual(ROUNDING(["var"]))
    expect(rounded.type).toEqual({ k: "num" })
    expect(rounded.test).toMatchObject({ k: "eq", l: { k: "var", ref: "l:method" }, r: { k: "lit", value: "ceil", type: { k: "lit", value: "ceil" } } })
    // the argument is the parameter read in every arm, evaluated in the arm that runs
    expect((rounded.then as Extract<TsirExpr, { k: "libCall" }>).args).toMatchObject([{ k: "var", ref: "l:value" }])
    // a two-argument row: `Math.max` / `Math.min` take the list of their arguments
    expect(arms(returned(mod, "extreme"))).toEqual([
      ["max", "lib:es/Math#max", "Math.max", ["var", "var"]],
      ["min", "lib:es/Math#min", "Math.min", ["var", "var"]],
    ])
    // spelled `"sign" | "abs"`: the arms follow the members' code-unit order, never the union's
    expect(arms(returned(mod, "signOrAbs")).map(([member]) => member)).toEqual(["abs", "sign"])
  })

  it("tempo's `diffRound` (spelled `===`): the match initialises `r`", async () => {
    const { mod } = await extracted(DIR)
    const body = mod.functions.find((f) => f.name === "diffRound")!.body
    const init = body.find((s) => s.k === "let" && s.name === "r")
    if (init === undefined || init.k !== "let" || init.init === null) throw new Error("diffRound: no `const r = <match>`")
    expect(arms(init.init)).toEqual(ROUNDING(["var"]))
  })

  it("a key a lying type predicate narrows reaches the failing fallback, recorded as a TSL-S4 assumption at the call", async () => {
    const { mod } = await extracted(DIR)
    const picked = returned(mod, "viaPredicate")
    if (picked.k !== "cond") throw new Error("viaPredicate: not the predicate's conditional")
    expect(arms(picked.then)).toEqual(ROUNDING(["var"]))
    const notes = mod.assumptions.filter((a) => a.k === "cast" && /a computed `Math` member call: the key is assumed one of its literal-union members/.test(a.note))
    // one per computed `Math` call of the fixture, each at its call
    expect(notes.length).toBe(5)
    expect(notes.every((a) => a.span.file === mod.path)).toBe(true)
  })
})

describe("a computed `Math` member call that is not admitted stays TSL-E213, located and named (T-P6-58)", () => {
  const REFUSED = `${DIR}/refused`

  it("a `string` key is refused, naming the member that is not a literal", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("byString")).toEqual(["refused", ["TSL-E213"]])
    expect(at("byString").join("\n")).toMatch(/a computed `Math` member call: its key type is not a union of string literals naming modelled `Math` functions: a member `string` that is not a string or number literal/)
  })

  it("a member without a modelled row and a form that does not admit the call are refused, naming the member", async () => {
    const { status, at } = await extracted(REFUSED)
    for (const name of ["withRandom", "withSqrt", "noArgument"]) expect(status(name), name).toEqual(["refused", ["TSL-E213"]])
    expect(at("withRandom").join("\n")).toMatch(/its key type admits "random", and no modelled row admits the call `Math.random`: no facade row models this call/)
    expect(at("withSqrt").join("\n")).toMatch(/its key type admits "sqrt", and no modelled row admits the call `Math.sqrt`: no facade row models this call/)
    expect(at("noArgument").join("\n")).toMatch(/its key type admits "floor", and no modelled row admits the call `Math.floor`: Math.floor expects 1 argument\(s\)/)
  })

  it("an optional chain, a constant key and a key expression that is not a plain read are refused", async () => {
    const { status, at } = await extracted(REFUSED)
    for (const name of ["optionalCall", "constantKey", "keyedByCall"]) expect(status(name), name).toEqual(["refused", ["TSL-E213"]])
    expect(at("optionalCall").join("\n")).toMatch(/an optional chain \(`Math\?\.\[k\]`, `Math\[k\]\?\.\(\)`\) is not modelled/)
    expect(at("constantKey").join("\n")).toMatch(/a key the program's constants fix is not modelled: call the member by name/)
    expect(at("keyedByCall").join("\n")).toMatch(/a key expression that is not a plain read \(the match tests it once per arm\)/)
  })

  it("a number-literal key and a member outside the catalogue's name grammar are refused, naming the member", async () => {
    const { status, at } = await extracted(REFUSED)
    for (const name of ["numericKey", "oddKey"]) expect(status(name), name).toEqual(["refused", ["TSL-E213"]])
    expect(at("numericKey").join("\n")).toMatch(/a computed `Math` member call: its key type admits 0, which names no `Math` function/)
    expect(at("oddKey").join("\n")).toMatch(/a computed `Math` member call: its key type admits "not a name", which names no `Math` function/)
  })

  it("a key expression the lowering refuses is refused once, by its own refusal", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("refusedKey")[0]).toBe("refused")
    expect(at("refusedKey")).toHaveLength(1)
    expect(at("refusedKey").join("\n")).not.toMatch(/computed `Math` member call/)
  })

  it("a member `Math` does not declare, read by name, keeps its unresolved-callee refusal", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("undeclaredMember")).toEqual(["refused", ["TSL-E213"]])
    expect(at("undeclaredMember").join("\n")).toMatch(/callee does not resolve to a local or a collected declaration/)
    expect(at("undeclaredMember").join("\n")).not.toMatch(/computed `Math` member call/)
  })

  it("`new Math[k](…)` never reaches this lowering: it keeps the `new` refusal", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("newKeyed")).toEqual(["refused", ["TSL-E205"]])
    expect(at("newKeyed").join("\n")).not.toMatch(/computed `Math` member call/)
  })

  it("a local named `Math` is an ordinary value: never this lowering, never a `Math` row", async () => {
    const { mod, status, at } = await extracted(REFUSED)
    expect(at("shadowed").join("\n")).not.toMatch(/computed `Math` member call/)
    const fn = mod.functions.find((f) => f.name === "shadowed")
    expect(status("shadowed")[0] === "extracted" ? JSON.stringify(fn) : "").not.toMatch(/lib:es\/Math#/)
  })
})

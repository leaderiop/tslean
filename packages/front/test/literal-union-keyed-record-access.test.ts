import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-23: `rec[k]`, where `rec` names a `const` whose initializer is an object literal with only static keys and `k`'s
 * checker type is a union of string (or number) literals each of which is one of the literal's own keys, lowers to a
 * match on `k` (`k === m₁ ? rec.m₁ : … k === mₙ ? rec.mₙ : (undefined as T)`) typed as the checker types the access:
 * every arm is guarded, and a key outside the members (the key type is trusted, never checked: a type predicate that
 * lies narrows a `string` to it) reaches the fallback, `undefined` unwrapped under a recorded TSL-S4 `cast` assumption,
 * a model failure rather than another arm's field. A key whose type admits a value
 * that is not an own key (a `string`, a wider union), a literal with a `constructor`/`__proto__` key, an optional
 * field, a key expression that is not a plain read, a `let` receiver, a member receiver and a write stay `TSL-E214`.
 * Node agreement of the lowered match: `packages/translate/test/literal-union-keyed-record-access.test.ts`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/literal-union-keyed-record-access"

async function extracted(dir: string) {
  const result = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const rel = `${dir}/input.ts`
  const mod = result.program.modules.find((m) => m.path === rel) as TsirModule
  const status = (name: string): readonly [string, readonly string[]] => {
    const outcome = result.outcomes.find((o) => o.decl === `v:${rel}#${name}`)!
    return [outcome.status, outcome.codes]
  }
  const diagnostics = (result.program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  // The diagnostics located inside a function of the fixture (from its `function` line to its closing `}`).
  const source = readFileSync(join(repositoryRoot(), rel), "utf8").split("\n")
  const at = (name: string): string[] => {
    const first = source.findIndex((line) => new RegExp(`^(export )?function ${name}\\(`).test(line)) + 1
    const last = first + source.slice(first).findIndex((line) => line === "}") + 1
    if (first === 0) throw new Error(`no function ${name} in ${rel}`)
    return diagnostics.filter((d) => d.span.file === rel && d.span.line >= first && d.span.line <= last).map((d) => `${d.code} ${d.message}`)
  }
  return { mod, status, at }
}

/** The returned expression of a one-statement function. */
function returned(mod: TsirModule, name: string): TsirExpr {
  const body = mod.functions.find((f) => f.name === name)!.body
  const last = body[body.length - 1]!
  if (last.k !== "return" || last.value === null) throw new Error(`${name}: no returned value`)
  return last.value
}

/** The match's arms as `[tested key, field read]`, spans and types dropped; the fallback after the last guarded arm
 * must be the failing assumption (`undefined` as the access's type), never a field read. */
function arms(expr: TsirExpr): (readonly [string | number, string])[] {
  const out: (readonly [string | number, string])[] = []
  let at = expr
  while (at.k === "cond") {
    const test = at.test
    const value = test.k === "eq" ? test.r : test.k === "num" ? test.args[1]! : undefined
    if (value?.k !== "lit" || at.then.k !== "field") throw new Error(`not a match arm: ${JSON.stringify(at.test)}`)
    out.push([value.value as string | number, at.then.name])
    at = at.else
  }
  if (at.k !== "assumeCast") throw new Error(`the fallback is not the failing assumption: ${at.k}`)
  const present = expr.type.k === "option" ? expr.type.some : expr.type
  expect(at.arg).toMatchObject({ k: "libConst", type: { k: "option", some: present, none: "undef" } })
  expect(at.to).toEqual(present)
  expect(String(at.assumption)).toMatch(/^a:cast\.\d+$/)
  return out
}

describe("a literal-union-keyed read of a `const` object literal lowers to a match on the key (T-P6-23)", () => {
  it("every accepted declaration, and the tables it reads, extract", async () => {
    const { status } = await extracted(DIR)
    for (const name of ["opMap", "holds", "weights", "weightOf", "weightOfSubset", "mixed", "mixedOf", "numeric", "nameOf", "localTable", "localOps", "single", "constantKey", "reversed", "reversedOf", "byStringEnum", "surrogate", "surrogateOf", "optionalChainOf", "maybeWeights", "optionalReceiverOf", "isAB", "viaPredicate", "isA", "viaPredicate1"]) {
      expect(status(name), name).toEqual(["extracted", []])
    }
  })

  it("the read is a match: one strict `eq` test per member in the literal's key order, every member guarded", async () => {
    const { mod } = await extracted(DIR)
    expect(arms(returned(mod, "weightOf"))).toEqual([["low", "low"], ["mid", "mid"], ["high", "high"]])
    // only the members of the key type, in the literal's order (not the union's: `AB` is spelled "a" | "b" before the literal)
    expect(arms(returned(mod, "weightOfSubset"))).toEqual([["low", "low"], ["high", "high"]])
    expect(arms(returned(mod, "reversedOf"))).toEqual([["b", "b"], ["a", "a"]])
    // a string-enum key: its members' values, tested against the enum-typed key
    const byEnum = returned(mod, "byStringEnum") as Extract<TsirExpr, { k: "cond" }>
    expect(arms(byEnum)).toEqual([["on", "on"], ["off", "off"]])
    expect(byEnum.test).toMatchObject({ k: "eq", l: { k: "var", ref: "l:mode", type: { k: "ref" } }, r: { k: "lit", value: "on" } })
    // a lone surrogate key: the exact code units of the source literal, never the checker's lossy U+FFFD
    expect(arms(returned(mod, "surrogateOf"))).toEqual([["\uD800", "\uD800"], ["plain", "plain"]])
    const holds = returned(mod, "holds")
    expect(holds).toMatchObject({ k: "libCall", model: "lib:es/Array#prototype.includes" })
    const receiver = (holds as Extract<TsirExpr, { k: "libCall" }>).receiver!
    expect(arms(receiver)).toEqual([[">", ">"], [">=", ">="], ["=", "="], ["<=", "<="], ["<", "<"], ["!=", "!="]])
    const test = (receiver as Extract<TsirExpr, { k: "cond" }>).test
    expect(test).toMatchObject({ k: "eq", strict: true, negate: false, l: { k: "var", ref: "l:op" }, r: { k: "lit", value: ">" } })
  })

  it("a number-literal key is tested with `num` equality against the number, and reads the field named by its ToPropertyKey", async () => {
    const { mod } = await extracted(DIR)
    const nameOf = returned(mod, "nameOf")
    expect(arms(nameOf)).toEqual([[1, "1"], [2, "2"], [3, "3"]])
    expect((nameOf as Extract<TsirExpr, { k: "cond" }>).test).toMatchObject({ k: "num", op: "eq", args: [{ k: "var", ref: "l:n" }, { k: "lit", value: 1 }] })
  })

  it("the match has the access's checker type; each arm has its field's type", async () => {
    const { mod } = await extracted(DIR)
    const mixedOf = returned(mod, "mixedOf") as Extract<TsirExpr, { k: "cond" }>
    expect(mixedOf.then.type).toEqual({ k: "num" })
    expect((mixedOf.else as Extract<TsirExpr, { k: "cond" }>).then.type).toEqual({ k: "str" })
    expect(mixedOf.type).not.toEqual({ k: "num" })
    expect(mixedOf.type).not.toEqual({ k: "str" })
    const weightOf = returned(mod, "weightOf") as Extract<TsirExpr, { k: "cond" }>
    expect(weightOf.type).toEqual({ k: "num" })
  })

  it("a one-literal key is a one-arm match, still guarded; a constant key stays the plain field read", async () => {
    const { mod } = await extracted(DIR)
    expect(arms(returned(mod, "single"))).toEqual([["mid", "mid"]])
    expect(returned(mod, "constantKey")).toMatchObject({ k: "field", name: "mid", type: { k: "num" } })
  })

  it("a key a lying type predicate narrows (a union, one literal) reaches the failing fallback, recorded as a TSL-S4 assumption", async () => {
    const { mod } = await extracted(DIR)
    for (const [name, members] of [["viaPredicate", [["a", "a"], ["b", "b"]]], ["viaPredicate1", [["a", "a"]]]] as const) {
      const picked = returned(mod, name)
      if (picked.k !== "cond") throw new Error(`${name}: not the predicate's conditional`)
      expect(arms(picked.then), name).toEqual(members)
    }
    const notes = mod.assumptions.filter((a) => a.k === "cast" && /the key is assumed one of the literal's own keys/.test(a.note))
    // one per literal-union-keyed read of the fixture, each at its access
    expect(notes.length).toBe(15)
    expect(notes.every((a) => a.span.file === mod.path)).toBe(true)
  })

  it("an optional-chain read `rec?.[k]` is the optional read in every arm on an optional receiver, the plain read otherwise", async () => {
    const { mod } = await extracted(DIR)
    const optional = { k: "option", some: { k: "num" }, none: "undef" }
    let at = returned(mod, "optionalReceiverOf")
    expect(arms(at)).toEqual([["low", "low"], ["high", "high"]])
    expect(at.type).toEqual(optional)
    while (at.k === "cond") {
      expect(at.then).toMatchObject({ k: "field", optionalChain: true, obj: { type: { k: "option" } }, type: optional })
      at = at.else
    }
    let plain = returned(mod, "optionalChainOf")
    expect(arms(plain)).toEqual([["low", "low"], ["high", "high"]])
    while (plain.k === "cond") {
      expect(plain.then).toMatchObject({ k: "field", optionalChain: false, type: { k: "num" } })
      plain = plain.else
    }
  })
})

describe("a key that is not total, or a receiver that is not a `const` object literal, stays TSL-E214 (T-P6-23)", () => {
  const REFUSED = `${DIR}/refused`

  it("a `string` key and a wider union are refused at the key, naming the member that is not an own key", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("byString")).toEqual(["refused", ["TSL-E214"]])
    expect(at("byString").join("\n")).toMatch(/element access key on the `const` object literal table: its type is not a union of the literal's own keys: a member `string` that is not a string or number literal/)
    expect(status("notOwnKey")).toEqual(["refused", ["TSL-E214"]])
    expect(at("notOwnKey").join("\n")).toMatch(/its type admits "c", which is not one of the literal's own keys — the read would be `undefined` or a prototype member/)
  })

  it("an optional field, a `constructor` key in the literal and a key expression that is not a plain read are refused", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("optionalField")).toEqual(["refused", ["TSL-E214"]])
    expect(at("optionalField").join("\n")).toMatch(/the field "a" is optional in the record/)
    expect(status("ctorKey")).toEqual(["refused", ["TSL-E214"]])
    expect(at("ctorKey").join("\n")).toMatch(/the literal holds the key "constructor", which is not modelled as a plain field/)
    expect(status("keyedByCall")).toEqual(["refused", ["TSL-E214"]])
    expect(at("keyedByCall").join("\n")).toMatch(/a key expression that is not a plain read \(the match tests it once per arm\)/)
  })

  it("a key type mixing a string and a number literal, a spread, a computed name and a key the lowering refuses are refused at the key", async () => {
    const { status, at } = await extracted(REFUSED)
    for (const name of ["mixedKey", "withSpread", "withComputed", "refusedKey"]) expect(status(name), name).toEqual(["refused", ["TSL-E214"]])
    expect(at("mixedKey").join("\n")).toMatch(/a key type that mixes string and number literals/)
    expect(at("withSpread").join("\n")).toMatch(/the literal holds a spread, a method or an accessor, so its keys are not its static names/)
    expect(at("withComputed").join("\n")).toMatch(/the literal holds a computed or numeric name whose key is not static/)
    // the key's own refusal, reported once: never a second "not a plain read" refusal of the match
    expect(at("refusedKey")).toEqual([expect.stringMatching(/unsupported binary operator/)])
  })

  it("a lone-surrogate member that is not an own key, a variant's tag and a member no source literal spells are refused", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("loneSurrogates")).toEqual(["refused", ["TSL-E214"]])
    expect(at("loneSurrogates").join("\n")).toMatch(/its type admits "\\udc00", which is not one of the literal's own keys/)
    // narrowed to the variant `circle`, whose record does not hold the tag as a field
    expect(status("unionHolder")).toEqual(["refused", ["TSL-E214"]])
    expect(at("unionHolder").join("\n")).toMatch(/its type admits "kind", which is not one of the literal's own keys/)
    // the type mapper refuses the key's type first (its code units are unknown), so the body is never lowered
    expect(status("builtKey")).toEqual(["refused", ["TSL-E103"]])
    expect(at("builtKey").filter((d) => d.startsWith("TSL-E214"))).toEqual([])
  })

  it("a literal asserted to a union, and a namespace import's member, never reach the match", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("asUnion")).toEqual(["refused", ["TSL-E214"]])
    expect(at("asUnion").join("\n")).toMatch(/element access key on a record whose value is not fixed by the program's constants: a name that is not a `const`/)
    expect(status("viaNamespace")).toEqual(["refused", ["TSL-E213"]])
    expect(at("viaNamespace").filter((d) => d.startsWith("TSL-E214"))).toEqual([])
  })

  it("a `const` initialised by a call, and a constant key an assertion retypes, keep the constant-key path (never a match)", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("fromCall")).toEqual(["refused", ["TSL-E214"]])
    expect(at("fromCall").join("\n")).toMatch(/element access key on a record whose value is not fixed by the program's constants: a name that is not a `const`/)
    expect(status("assertedKey")).toEqual(["refused", ["TSL-E214"]])
    expect(at("assertedKey").join("\n")).toMatch(/whose value "low" is not its checker type's literal "mid"/)
  })

  it("a `let` receiver and a member receiver keep the constant-key refusal, which names the admitted read; a write does not name it", async () => {
    const { status, at } = await extracted(REFUSED)
    expect(status("letTable")).toEqual(["refused", ["TSL-E214"]])
    expect(at("letTable").join("\n")).toMatch(/whose value is not fixed by the program's constants: .*; a read of a `const` binding whose initializer is an object literal also admits a key whose type is a union of the literal's own keys/)
    expect(status("nestedOf")).toEqual(["refused", ["TSL-E214"]])
    expect(at("nestedOf").join("\n")).toMatch(/also admits a key whose type is a union of the literal's own keys/)
    expect(status("writeThrough")[0]).toBe("refused")
    const write = at("writeThrough").filter((d) => d.startsWith("TSL-E214"))
    expect(write).toHaveLength(1)
    expect(write[0]).toMatch(/whose value is not fixed by the program's constants/)
    expect(write[0]).not.toMatch(/also admits/)
  })
})

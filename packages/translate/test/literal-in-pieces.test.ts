import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirPart, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { PIECE_WEIGHT, WHOLE_WEIGHT, literalWeight, literalsWeight, crowdedParts, pieces } from "../src/literal-size.ts"
import { translate } from "../src/translation.ts"
import { INPUT, SIZES } from "./fixtures/literal-in-pieces/write.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-741: Lean's code generator recurses over the values that one definition allocates, and stopped at records of some thousand constants. A
 * declaration of large literals is written in pieces, each a function of its own (`TsLean.piece`). The program is written by
 * `fixtures/literal-in-pieces/write.ts`. */

const DIR = "packages/translate/test/fixtures/literal-in-pieces"

async function extracted(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === `${DIR}/input.ts`)!
}
const fieldsOf = (mod: TsirModule, name: string) => {
  const decl = mod.types.find((t) => t.name === name) as unknown as { readonly fields: readonly { readonly name: string; readonly type: TsirType }[] }
  return decl.fields
}
const probe = (mod: TsirModule, rows: readonly string[], text = moduleText(mod).join("\n")): string => {
  const records = [...text.matchAll(/^abbrev (Record_P\w+) /gm)].map((m) => m[1]!)
  return [HEADER([mod]), text, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", records, text), ...rows].join("\n")
}
/** `#guard`s that the record `term` of the type `type` holds `value`, a field at a time: the whole is more than Lean takes in one definition. */
const guards = (mod: TsirModule, term: string, type: string, value: object): string[] =>
  fieldsOf(mod, type).map((field) => `#guard ${term}.${field.name} == ${leanTerm((value as Record<string, unknown>)[field.name], field.type, mod)}`)

const FORMS = Object.entries(SIZES).flatMap(([part, kinds]) => Object.entries(kinds).flatMap(([kind, sizes]) => sizes.map(([size, n]) => ({ name: `${size}${part}${kind}`, part, size, n }))))

describe("a large literal that is no list (T-P6-741)", () => {
  it("the program is the one write.ts writes", () => {
    expect(readFileSync(join(REPO, DIR, "input.ts"), "utf8")).toBe(INPUT)
  })

  it("Lean compiles each form under the threshold, over it and over what one definition takes, and has Node's values", { timeout: 1800000 }, async () => {
    const mod = await extracted()
    expect(FORMS).toHaveLength(18)
    const js = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, object>
    const small = { ...mod, functions: [], constants: mod.constants.filter((c) => FORMS.some((f) => f.name === c.name)) }
    const text = moduleText(small).join("\n")
    const definition = (name: string): string => text.split("\n").find((l) => l.startsWith(`def ${name} `))!
    for (const { name, size } of FORMS) expect([name, definition(name).includes("TsLean.piece")]).toEqual([name, size !== "under"])
    const outcome = await lean(probe(small, FORMS.flatMap(({ name }) => guards(small, name, `R${name}`, js[name]!)), text), { name: "PiecesForms", runTimeoutMs: 1500000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean does not take the large ones whole", { timeout: 900000 }, async () => {
    const mod = await extracted()
    for (const { name } of FORMS.filter((f) => f.size === "large")) {
      const one = { ...mod, functions: [], constants: mod.constants.filter((c) => c.name === name) }
      const whole = moduleText(one).join("\n").replaceAll("TsLean.piece fun _ => ", "")
      const outcome = await lean(probe(one, [], whole), { name: "PiecesWhole", runTimeoutMs: 300000 })
      expect([name, /maximum recursion depth (?:has been )?reached/.test(outcome.output)]).toEqual([name, true])
    }
  })

  it("a proof about a part of it is that of a small one", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const one = (name: string) => ({ ...mod, functions: [], constants: mod.constants.filter((c) => c.name === name) })
    for (const [name, at] of [["underRowint", 9], ["largeRowint", 24]] as const) {
      const n = SIZES.Row.int.find(([size]) => name.startsWith(size))![1]
      const holds = (value: number): string => `${name}.f${at}.g3 = ${leanTerm(value, { k: "num" }, mod)}`
      const value = 5000 + at * n + 3
      const rows = [
        `example : ${holds(value)} := rfl`,
        `example : ${holds(value)} := by simp [${name}]`,
        `example : ${holds(value)} := by decide`,
        `example : ${holds(value)} := by native_decide`,
      ]
      const outcome = await lean(probe(one(name), rows), { name: "PiecesProof", runTimeoutMs: 600000 })
      expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
      expect(outcome.status).toBe(0)
      const wrong = await lean(probe(one(name), [`#guard ${name}.f${at}.g3 == ${leanTerm(value + 1, { k: "num" }, mod)}`]), { name: "PiecesProofControl", runTimeoutMs: 600000 })
      expectRejected(wrong, FALSE_GUARD)
    }
  })

  it("in a function, in a list, in many statements, in a lambda and in a tuple", { timeout: 1800000 }, async () => {
    const mod = await extracted()
    const js = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, never>
    const small = { ...mod, constants: mod.constants.filter((c) => ["inList", "inTuple"].includes(c.name)) }
    const call = (name: string): string => `def ran_${name} := match (${name} (ε := Empty)).run with | some (.ok v) => some v | _ => none`
    const run = (name: string): unknown => (js[name] as unknown as () => unknown)()
    const [first, , [second, one]] = js["inTuple"] as unknown as [object, string, [object, number]]
    const rows = [
      ...["inFunction", "inStatements", "inLambda"].map(call),
      ...fieldsOf(mod, "Columns").map((f) => `#guard ran_inFunction.map (·.${f.name}) == some ${leanTerm((run("inFunction") as Record<string, unknown>)[f.name], f.type, mod)}`),
      `#guard ran_inStatements == some ${leanTerm(run("inStatements"), { k: "num" }, mod)}`,
      `#guard ran_inLambda == some ${leanTerm(run("inLambda"), mod.functions.find((f) => f.name === "inLambda")!.result, mod)}`,
      "#guard inList.length == 3",
      ...(js["inList"] as unknown as readonly object[]).flatMap((value, i) => [`def at_${i} := inList[${i}]!`, ...guards(mod, `at_${i}`, "Columns", value)]),
      ...guards(mod, "inTuple.1", "Columns", first),
      ...guards(mod, "inTuple.2.2.1", "Columns", second),
      `#guard inTuple.2.2.2 == ${leanTerm(one, { k: "num" }, mod)}`,
    ]
    const text = moduleText(small).join("\n")
    const inhabited = derivingInstance("Inhabited", ["Record_Columns"], text)
    const outcome = await lean(probe(small, [inhabited, ...rows], text), { name: "PiecesPlaces", runTimeoutMs: 1500000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
    expect([...translate([small]).declarations.values()].filter((d) => d.status === "refused")).toEqual([])
  })
})

describe("which literals are pieces", () => {
  const NUM = { k: "num" }
  const num = (value: number): TsirExpr => ({ k: "lit", value, type: NUM }) as unknown as TsirExpr
  const object = (...values: readonly TsirExpr[]): TsirExpr => ({ k: "object", decl: "t:a.ts#R", fields: values.map((value, i) => ({ name: `f${i}`, value })), type: { k: "ref", decl: "t:a.ts#R" } }) as unknown as TsirExpr
  const array = (...values: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: values.map((value) => ({ k: "item", value })), type: { k: "array", elem: NUM, readonly: true } }) as unknown as TsirExpr
  const numbers = (n: number): TsirExpr[] => Array.from({ length: n }, (_, i) => num(i))
  const of = (root: TsirPart, isTuple = false): readonly TsirExpr[] => [...pieces(root, () => isTuple)]

  it("none in a declaration up to the threshold, whose literals count together", () => {
    const half = object(...numbers(WHOLE_WEIGHT / 2 - 4))
    expect(literalWeight(half)).toBe(WHOLE_WEIGHT / 2)
    const returns = (...values: readonly TsirExpr[]): TsirPart => values.map((value) => ({ k: "return", value })) as never
    expect(literalsWeight(returns(half, half))).toBe(WHOLE_WEIGHT)
    expect(of(returns(half, half))).toEqual([])
    // One is enough: what is left is no more than the threshold.
    const more = object(...numbers(WHOLE_WEIGHT / 2 - 3))
    expect(of(returns(half, more))).toEqual([more])
  })

  it("the heaviest parts of a literal, until it is no more than a piece", () => {
    const [light, heavy, middle] = [object(...numbers(56)), object(...numbers(300)), object(...numbers(250))]
    expect(of(object(light, heavy, middle))).toEqual([heavy, middle])
    expect(literalWeight(light)).toBeLessThan(PIECE_WEIGHT)
  })

  it("a long list is cut between its elements, and each element is no more than a piece; a tuple is as a record", () => {
    const long = array(...numbers(700))
    const [a, b] = [object(...numbers(200)), object(...numbers(201))]
    expect(of(long)).toEqual([])
    expect(of(array(object(a, b), num(1), object(a)))).toEqual([b])
    // An element that is no literal itself may hold several.
    const call = { k: "call", callee: "v:a.ts#f", args: [a, b], type: NUM } as unknown as TsirExpr
    expect(of(array(call, object(a)))).toEqual([b])
    expect(of(array(a, b, object(...numbers(300))), true)).toEqual([expect.objectContaining({ k: "object" }), b])
  })

  it("the body of a function counts for itself", () => {
    const lambda = (value: TsirExpr): TsirExpr => ({ k: "lambda", params: [], body: [{ k: "return", value }], captures: [], type: NUM }) as unknown as TsirExpr
    const large = object(...numbers(WHOLE_WEIGHT))
    expect(of(lambda(large))).toEqual([large])
    const both = object(...numbers(WHOLE_WEIGHT - 10))
    expect(of(object(lambda(both), lambda(both)))).toEqual([])
  })
})

describe("which long texts and concatenations are pieces (T-P6-820)", () => {
  const STR = { k: "str" }
  const num = (value: number): TsirExpr => ({ k: "lit", value, type: { k: "num" } }) as unknown as TsirExpr
  /** A text that is written in `n` elements. */
  const text = (n: number): TsirExpr => ({ k: "lit", value: "x".repeat(n), type: STR }) as unknown as TsirExpr
  const call = (...args: readonly TsirExpr[]): TsirExpr => ({ k: "call", callee: "v:a.ts#f", args, type: STR }) as unknown as TsirExpr
  const object = (...values: readonly TsirExpr[]): TsirExpr => ({ k: "object", decl: "t:a.ts#R", fields: values.map((value, i) => ({ name: `f${i}`, value })), type: { k: "ref", decl: "t:a.ts#R" } }) as unknown as TsirExpr
  const array = (...values: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: values.map((value) => ({ k: "item", value })), type: { k: "array", elem: STR, readonly: true } }) as unknown as TsirExpr
  const joined = (...parts: readonly TsirExpr[]): TsirExpr => ({ k: "strConcat", parts, type: STR }) as unknown as TsirExpr
  const numbers = (n: number): TsirExpr[] => Array.from({ length: n }, (_, i) => num(i))
  const shorts = (n: number): TsirExpr[] => Array.from({ length: n }, () => text(1))
  const of = (root: TsirPart, isTuple = false): readonly TsirExpr[] => [...crowdedParts(root, () => isTuple, pieces(root, () => isTuple), (one) => one.length)]

  it("every one of a definition that builds more than the threshold, and none in one that builds as much", () => {
    const [a, b, c] = [text(900), text(899), text(900)]
    expect(of(call(a, c))).toEqual([])
    expect(of(call(a, c, text(1)))).toEqual([a, c])
    expect(of(call(a, b, text(1)))).toEqual([])
  })

  it("a literal beside them counts three for its weight", () => {
    const [a, b] = [text(400), text(401)]
    // 4 + 296 = 300, which is 900.
    expect(of(call(array(...numbers(296)), a, text(500)))).toEqual([])
    expect(of(call(array(...numbers(296)), b, text(500)))).toEqual([b, expect.anything()])
  })

  it("a concatenation is one with those it starts with, and a piece where it has more than one run of parts", () => {
    const inner = joined(...shorts(30))
    const outer = joined(inner, ...shorts(3))
    const long = text(1750)
    expect(of(call(outer, long))).toEqual([outer, long])
    expect(of(call(joined(...shorts(32)), long))).toEqual([long])
    expect(of(call(joined(...shorts(25)), long))).toEqual([])
  })

  it("a literal that is a piece, and each piece of a list that is cut, is counted alone", () => {
    const record = (t: TsirExpr): TsirExpr => object(...numbers(590), t)
    const [a, b] = [text(10), text(10)]
    // Two of them are too many for one definition: one is taken out.
    expect(of(call(record(a), record(b)))).toEqual([])
    const [c, d, e] = [text(1000), text(1000), text(1000)]
    expect(of(call(object(...numbers(700), d, e)))).toEqual([d, e])
    // Weights of 9.3 each, and of 251 for the numbers between them.
    expect(of(array(c, d, ...numbers(700)))).toEqual([c, d])
    expect(of(array(c, ...numbers(700), d))).toEqual([])
    expect(of(array(c, ...numbers(700), d, e))).toEqual([d, e])
    expect(of(array(c, ...numbers(700), d), true)).toEqual([c, d])
  })
})

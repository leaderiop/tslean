import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { walkStmts, type TsirProgram } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-303: a function that is given more arguments than its type shows. `[5, 5].map(g)` gives `g: (a: number) => number` the index too,
 * and Lean proved that the two elements are equal. What the program does not show is stated; what it does show is passed on
 * (`packages/translate/test/callback-signatures.test.ts`) or, where a type hides a rest list, refused. */
const DIR = "packages/front/test/fixtures/callback-signatures"
const REPO = resolve(import.meta.dirname, "../../..")
const SOURCE = readFileSync(join(REPO, DIR, "input.ts"), "utf8").split("\n")
/** Each function is on one line. */
const lineOf = (name: string): number => SOURCE.findIndex((line) => line.startsWith(`export function ${name}(`)) + 1

const NONE_PAST = "it is assumed to read none of the arguments past them"
const HAND_OFF = "; "

describe("a function that is given more arguments than its type shows (T-P6-303)", () => {
  let program: TsirProgram
  beforeEach(async () => {
    program = (await extractCached(`${DIR}/tsconfig.json`, REPO)).program
  })
  /** The entries of one declaration that speak of further arguments. */
  const entries = (name: string): readonly string[] =>
    program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith(`a:function-input.${name}.`) && a.note.includes(NONE_PAST)).map((a) => a.note)

  it.each([
    ["plain", "`g` whose body"], ["inField", "`g` whose body"], ["inList", "`g` whose body"], ["answer", "`g` whose body"], ["param", "`g` whose body"], ["choice", "`g` whose body"],
    ["maybe", "`g` whose body"], ["fallback", "`g` whose body"], ["built", "`g` whose body"], ["inAlias", "the function value whose body"],
    ["fromField", "`r`, or one in it, whose body"], ["fromList", "`gs`, or one in it, whose body"], ["answered", "`k`, or one in it, whose body"], ["paramOfParam", "`k`, or one in it, whose body"],
    ["pairAsList", "`p`, or one in it, whose body"], ["inEffect", "`e`, or one in it, whose body"], ["inUnion", "`u`, or one in it, whose body"], ["besideText", "`u`, or one in it, whose body"],
    ["inAnswer", "`k`, or one in it, whose body"], ["mapped", "`m`, or one in it, whose body"], ["pair", "`p`, or one in it, whose body"], ["builtPair", "`g` whose body"], ["cast", "`g` whose body"], ["eitherField", "`g` whose body"], ["spreadList", "`gs`, or one in it, whose body"], ["tree", "`t`, or one in it, whose body"],
  ])("%s: the place where the type gains a parameter is stated", (name, what) => {
    const found = entries(name)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(what)
    expect(found[0]).toContain("stands where a type shows 2 parameters, and its own type shows 1 parameter")
  })

  it.each([
    ["lib", "1 parameter and the call gives 3"], ["sorts", "1 parameter and the call gives 2"], ["sortsMaybe", "1 parameter and the call gives 2"], ["reduces", "2 parameters and the call gives 4"], ["froms", "1 parameter and the call gives 2"],
    ["replaces", "1 parameter and the call may give more"],
  ])("%s: the entry of the library call says what it gives", (name, what) => {
    const found = entries(name)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`its type shows ${what}: ${NONE_PAST}`)
  })

  it.each([
    ["chosenFrom", ["the type of `g` in it shows 1 parameter and the call gives 2"]], ["eitherFrom", ["the type of `g` in it shows 1 parameter and the call gives 2"]],
    ["chosenMap", ["the type of `g` in it shows 1 parameter and the call gives 3", "the type of `h` in it shows 2 parameters and the call gives 3"]], ["knownArm", ["the type of `g` in it shows 1 parameter and the call gives 2"]],
  ] as const)("%s: of a choice, each function that the program does not show is stated by its own type", (name, whats) => {
    const [found, ...others] = entries(name)
    expect(others).toEqual([])
    expect(found!.split("; the type of").slice(1).map((what) => `the type of${what}`.split(HAND_OFF)[0])).toEqual(whats.map((what) => `${what}: ${NONE_PAST}`))
  })

  it.each([["callsTwo", "`f`", "2 arguments"], ["callsThree", "`f`", "3 arguments"], ["callsNamed", "`h`", "2 arguments"], ["callsPacked", "`f`", "2 arguments"], ["callsSpread", "`f`", "a spread, which may give more"]] as const)("%s: a call that gives more than the type of its instance shows is stated", (name, what, given) => {
    const found = program.modules.flatMap((m) => m.functions.map((f) => f.name)).filter((f) => f.startsWith(`${name}__fn(num);`)).flatMap(entries)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`${what} whose body the program does not show is called here with ${given}, and its type shows 1 parameter: ${NONE_PAST}`)
  })

  it.each("call2 instanceEnough callsEnough__fn(num,num);str instanceKnown callsKnown__fn(num);str instancePackedOne callsPackedOne__fn(num);str libAll enough wrapped known knownBuilt knownList knownPair same".split(" "))("%s: nothing is stated", (name) => {
    expect(program.modules.flatMap((m) => m.functions.map((f) => f.name))).toContain(name)
    expect(entries(name)).toEqual([])
  })

  it.each("hidParam hidResult hidField hidList hidLet hidChoice hidIn hidWide hidGiven".split(" "))("%s: a type that hides a rest list is refused", (name) => {
    const [diagnostic] = program.diagnostics.filter((d) => d.span.line === lineOf(name))
    expect(diagnostic?.code).toBe("TSL-E214")
    expect(diagnostic?.message).toContain("a function with a rest parameter stands at a type that does not show it")
  })
})

/** Whether a place gives a function more is asked of the whole program, so each row is a program. */
describe("a type that hides a rest list, by what the program gives a function of that type (T-P6-303)", () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-hidden-rest-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const HIDDEN = `type N1 = (a: number) => number
type N2 = (a: number, b: number) => number
type N3 = (a: number, b: number, c: number) => number
type N4 = (a: number, b: number, c: number, d: number) => number
function apply(f: N2): number { const h = f; return h(1, 2) }
export function hides(c: boolean, g: N2): number { return apply(c ? g : (...a: readonly number[]) => a.length) }
`
  it.each([
    ["nothing gives more", "", 0],
    ["a function whose type shows more parameters is given more", "export function more(g: N3): N4 { return g }", 0],
    ["a place gives more", "export function more(g: N2): N3 { return g }", 1],
    ["a place gives more to a type with fewer parameters", "export function more(g: N1): N2 { return g }", 1],
    ["a function of another argument is given more", "export function more(xs: readonly string[], g: (a: string) => number): number[] { return xs.map(g) }", 0],
    ["a function of another answer is given more", "export function more(xs: readonly number[], g: (a: number) => string): string[] { return xs.map(g) }", 0],
    ["a function whose answer is not read is given more", "export function more(g: (a: number) => void): (a: number, b: number) => void { return g }", 1],
    ["a library function gives more", "export function more(xs: readonly number[], g: N1): number[] { return xs.map(g) }", 1],
    ["the place that hides it", "export function more(c: boolean): N2 { let f: N1 = (a) => a; if (c) f = (...a: readonly number[]) => a.length; return f }", 1],
    ["the place that hides it, by a field of the same name", "export function more(n: number): number { const f: N1 = (...a: readonly number[]) => a.length; const o = { f }; const g: { readonly f: N2 } = o; const h = g.f; return h(1, n) }", 1],
    ["a function that shows all it takes is given more", "export function more(): number { const f: N1 = (a) => a; const g: N2 = f; return g(1, 2) }", 0],
  ])("%s", async (_name, more, refused) => {
    expect(await refuses(HIDDEN + more)).toBe(refused === 1)
  })

  const N = "type N1 = (a: number) => number\ntype N2 = (a: number, b: number) => number\nconst count = (...a: readonly number[]): number => a.length\nconst X: readonly number[] = [5, 5, 7]\n"
  const APP = "function app<F extends N2>(f: F): number { return f(1, 2) }\n"
  const FROM = "function from(c: boolean, g: N1, h: N2): number { return Array.from(X, c ? g : h).length }\n"
  const OR = "function from(g: N1 | undefined, h: N2): number { return Array.from(X, g ?? h).length }\n"
  it.each([
    ["an instance whose type hides it calls it with more", `${APP}export function hides(): number { return app<N1>(count) }`, true],
    ["an instance whose type shows what the call gives", `${APP}export function hides(): number { return app<N2>(count) }`, false],
    ["an instance whose constraint takes a rest list calls it with more", "function app<F extends (...a: readonly number[]) => number>(f: F): number { return f(1, 2) }\nexport function hides(): number { return app<N1>(count) }", true],
    ["an instance whose constraint takes a rest list calls it with one", "function app<F extends (...a: readonly number[]) => number>(f: F): number { return f(1) }\nexport function hides(): number { return app<N1>(count) }", false],
    ["a name is given to such an instance", `${APP}export function hides(): number { const k: N1 = count; return app(k) }`, true],
    ["a parameter is given on to such an instance", `${APP}function pass(f: N1): number { return app(f) }\nexport function hides(): number { return pass(count) }`, true],
    ["such an instance calls it in a closure", "function app<F extends N2>(f: F): number { const k = (): number => f(1, 2); return k() }\nexport function hides(): number { return app<N1>(count) }", true],
    ["a choice that a library function is given has it in an arm", `${FROM}export function hides(): number { return from(true, count, (a, i) => a + i) }`, true],
    ["a choice that a library function is given has it on the left", `${OR}export function hides(): number { return from(count, (a, i) => a + i) }`, true],
    ["a field of a constant", "const o: { readonly f: N1 } = { f: count }\nexport function hides(): number { return Array.from(X, o.f).length }", true],
    ["another parameter of the function is only called", "function p(f: N1, g: N1): number { const h = f; return Array.from(X, h).length + g(1) }\nexport function hides(): number { return p(count, (a) => a) }", true],
    ["a function that answers it lands at a type that lets a caller give more", "export function hides(): number { const mk = (): N1 => count; const w: () => N2 = mk; const h = w(); return h(1, 2) }", true],
  ])("%s", async (_name, source, refused) => {
    expect(await refuses(N + source)).toBe(refused)
  })

  it("the place that hides it is a parameter that is only called: a place that gives another function more is no matter", async () => {
    const program = (body: string): string => HIDDEN.replace("const h = f; return h(1, 2)", body) + "export function more(g: N2): N3 { return g }"
    expect(await refuses(program("return f(1, 2)"))).toBe(false)
    expect(await refuses(program("const k = (): number => { const h = f; return h(1, 2) }; return f(1, 2) + k()"))).toBe(true)
    expect(await refuses(program("return f(1, 2)").replace("f: N2): number", "f: { readonly g: N2 }): number").replace("return f(1", "const h = f.g; return h(1").replace("apply(c ? g : (...a: readonly number[]) => a.length)", "apply({ g: c ? g : (...a: readonly number[]) => a.length })"))).toBe(true)
  })

  it("the parameter that is only called answers the function whose type hides the list", async () => {
    const program = 'type N2 = (a: number, b: number) => number\nfunction apply(mk: () => N2): number { const h = mk(); return h(1, 2) }\nexport function hides(): number { const mk = () => (...a: readonly number[]) => a.length; return apply(mk) }\n'
    expect(await refuses(program)).toBe(false)
    expect(await refuses(program + "export function more(g: N2): (a: number, b: number, c: number) => number { return g }")).toBe(true)
  })

  it("the place that gives more takes a part of the argument that the type which hides the list shows", async () => {
    const program = "function wide(f: (a: number | string) => number): (a: number) => number { return f }\nexport function hidden(): (a: number) => number { return wide((...a: readonly (number | string)[]) => a.length) }\n"
    expect(await refuses(program)).toBe(false)
    expect(await refuses(program + "export function more(g: (a: number) => number): (a: number, b: number) => number { return g }")).toBe(true)
  })

  const refuses = async (source: string): Promise<boolean> => {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, files: ["input.ts"] }))
    writeFileSync(join(dir, "input.ts"), source)
    const found = (await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).program.diagnostics.map((d) => d.code)
    // What uses a refused constant is refused after it.
    expect(found.filter((code) => code !== "TSL-E214" && code !== "TSL-E217")).toEqual([])
    expect(found.length === 0 || found.includes("TSL-E214")).toBe(true)
    return found.length > 0
  }
})

/* The search for the function of such a name ends (T-P6-523). Before, it ended by running out of stack, and the front end refused all three
 * (`TSL-E241`); a circle of number constants went to the translator already. */
it("two constants that are each other's value, in two modules, are extracted, and neither they nor their user are emitted (T-P6-303)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-circular-names-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, files: ["a.ts"] }))
    writeFileSync(join(dir, "a.ts"), 'import { b } from "./b.ts"\nexport const a: (n: number) => number = b\nexport function use(): readonly number[] { return [1].map(a) }\n')
    writeFileSync(join(dir, "b.ts"), 'import { a } from "./a.ts"\nexport const b: (n: number) => number = a\n')
    const { outcomes, program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(outcomes.map((o) => [o.decl.replace(/^.*#/, ""), o.codes])).toEqual([["a", []], ["use", ["TSL-E309"]], ["b", []]])
    expect([...translate(program.modules).declarations.values()].map((d) => [d.id.replace(/^.*#/, ""), d.status, d.status === "refused" ? d.code : ""]).sort()).toEqual([["a", "refused", "TSL-E511"], ["b", "refused", "TSL-E511"]])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** The names whose type hides a parameter keep it. What it answers is `packages/translate/test/callback-signatures.test.ts`, on recorded TSIR. */
describe("a name keeps what its function takes (T-P6-303)", () => {
  it.each([
    ["widened", "f", 1, true], ["withTail", "f", 2, true], ["mapDefault", "f", 2, false], ["mapConstant", "keptAdd", 2, false], ["mapImported", "farDefault", 2, false],
    ["mapOptional", "g", 2, false], ["mapDirect", "add", 2, false], ["plain", "f", 1, false], ["sortRest", "f", 1, true], ["declared", "f", 2, false], ["parens", "f", 2, false],
    ["expression", "f", 2, false], ["short", "f", 1, true],
  ])("%s: `%s`", async (fn, name, params, rest) => {
    const { program } = await extractProgram("packages/translate/test/fixtures/callback-signatures/tsconfig.json", { repoRoot: REPO })
    const types: unknown[] = []
    walkStmts(program.modules.flatMap((m) => m.functions).find((f) => f.name === fn)!.body, {
      expr: (e) => {
        if (e.k === "var" && e.type.k === "fn" && new RegExp(`[#:]${name}(_\\d+)?$`).test(String(e.ref))) types.push([e.type.params.length, e.type.rest === true])
      },
    })
    expect(types.length).toBeGreaterThan(0)
    expect(new Set(types.map((type) => JSON.stringify(type)))).toEqual(new Set([JSON.stringify([params, rest])]))
  })
})

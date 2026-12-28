import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-353: a constant declared at `F | undefined` whose initialiser is an arrow or a function expression is a function of the module, and
 * every read of it has the function's type. The reads had the optional type, and Lean rejected every test of one. It has the declared result. */

const DIR = "packages/translate/test/fixtures/optional-constant-of-an-arrow"

const extracted = async (): Promise<Awaited<ReturnType<typeof recorded>>> => recorded(`${DIR}/tsconfig.json`)
const moduleAt = (modules: readonly TsirModule[], name: string): TsirModule => modules.find((m) => m.path === `${DIR}/${name}`)!
describe("a constant whose initialiser is an arrow (T-P6-353)", () => {
  it("is a function at any type it is declared at", async () => {
    const { program } = await extracted()
    const input = moduleAt(program.modules, "input.ts")
    const optional = ["inParentheses", "satisfied"]
    // Behind parentheses or `satisfies` it is a constant, as before.
    expect(Object.fromEntries(input.constants.map((c) => [c.name, c.type.k]))).toEqual({ ...Object.fromEntries(optional.map((name) => [name, "option"])), mkParen: "fn" })
    expect(moduleAt(program.modules, "elsewhere.ts").functions.map((f) => f.name)).toEqual(["farOff"])
    const result = (name: string): unknown => input.functions.find((f) => f.name === name)?.result
    expect(result("plain")).toEqual({ k: "num" })
    expect(result("unannotated")).toEqual({ k: "num" })
    // The declared result, not the inferred `{ v: number }` and `number`; `void` says nothing about the value.
    expect(result("mk")).toEqual({ k: "ref", decl: `t:${DIR}/input.ts#Opt` })
    for (const name of ["mkBlock", "mkAliased", "mkMaybe"]) expect(result(name), name).toEqual({ k: "ref", decl: `t:${DIR}/input.ts#Opt` })
    expect(result("counted")).toEqual({ k: "num" })
    expect(result("half")).toEqual({ k: "option", some: { k: "num" }, none: "undef" })
    // An annotation of its own is the result.
    expect(result("own")).toEqual({ k: "num" })
  })

  it.each([["input.ts", ["elsewhere.ts", "input.ts"], 20], ["read.ts", ["elsewhere.ts", "read.ts"], 20], ["cycle.ts", ["elsewhere.ts", "cycle.ts"], 4]] as const)("gives Node's values in Lean: %s", { timeout: 900000 }, async (file, names, count) => {
    const { program } = await extracted()
    const modules = names.map((name) => moduleAt(program.modules, name))
    const { files, modules: emitted, declarations } = translate(modules)
    for (const [id, d] of declarations) expect(d, id).toMatchObject({ status: "emitted" })
    const node = (await import(pathToFileURL(join(REPO, DIR, file)).href)) as Record<string, (n: number) => number>
    expect(Object.keys(node)).toHaveLength(count)
    const guards = Object.keys(node).flatMap((name) => [-4, 0, 8].map((n) => `#guard (match (${name} ${numberTerm(n)} : TsLean.JsResult TsLean.TslValue _).run with | some (.ok v) => v == ${numberTerm(node[name]!(n))} | _ => false)`))
    const blocks = modules.map((m) => files[emitted.get(m.path)!.file]!).map((text) => text.slice(text.indexOf("\nnamespace ")))
    const result = await lean([HEADER(modules), ...blocks, `open ${namespacePrefix(modules.at(-1)!.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n") + "\n", { name: `OptionalConstantOfAnArrow_${file.slice(0, -3)}` })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("gives Node's value in Lean where the function gives an Effect computation", { timeout: 900000 }, async () => {
    const { program } = await extracted()
    const module = moduleAt(program.modules, "effects.ts")
    expect(module.functions.map((f) => f.name)).toContain("computed")
    const { files, modules: emitted, declarations } = translate([module])
    for (const [id, d] of declarations) expect(d, id).toMatchObject({ status: "emitted" })
    const { run } = (await import(pathToFileURL(join(REPO, DIR, "effects.ts")).href)) as { run: (n: number) => Effect.Effect<number> }
    const file = files[emitted.get(module.path)!.file]!
    const guard = `#guard (match (run ${numberTerm(4)} : TsLean.JsResult TsLean.TslValue _).run with | some (.ok eff) => (match (eff ()).run with | some (.ok v) => v == ${numberTerm(Effect.runSync(run(4)))} | _ => false) | _ => false)`
    const result = await lean([HEADER([module]), file.slice(file.indexOf("\nnamespace ")), `open ${namespacePrefix(module.path, DEFAULT_LEAN_ROOT)}`, guard].join("\n") + "\n", { name: "OptionalEffectConstant" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("takes a function that reads the clock", async () => {
    const { program } = await extracted()
    const { declarations } = translate([moduleAt(program.modules, "clock.ts")])
    expect([...declarations].map(([id, d]) => [id.split("#")[1], d.status])).toEqual([["clock", "emitted"], ["timed", "emitted"]])
  })

  it("refuses a returned value whose type does not show a field of the declared result, and a function that is said not to be there", async () => {
    const { outcomes } = await extracted()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts`)).map((o) => [o.decl.split("#")[1], o.status, o.codes])).toEqual([
      ["named", "refused", ["TSL-E305"]],
      ["readNamed", "refused", ["TSL-E217"]],
      ["gone", "refused", ["TSL-E116"]],
    ])
  })
})

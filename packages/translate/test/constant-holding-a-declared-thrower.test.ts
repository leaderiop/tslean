import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { C, FN, NUM, REL, SPAN, TYPES, assign, at, call, cn, e, fn, lit, num, object, rec, record, ret, sub, thr } from "./support/backward-module.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { moduleOf } from "./support/translate-one.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { throwGuard, valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-351: a constant that holds a function which throws a declared type is stated at that type, where it was stated at `TslValue` and
 * Lean rejected the module. Its definition, a reference that carries its type and the lift of a call read one answer
 * (`scope.ts#errorTypeOfDeclaration`). One whose functions throw at two types is refused where it stands. */

const DIR = "packages/translate/test/fixtures/constant-holding-a-declared-thrower"

const extracted = async (name: string): Promise<readonly TsirModule[]> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  return ["elsewhere.ts", name].map((file) => program.modules.find((m) => m.path === `${DIR}/${file}`)!)
}

const exportsOf = async (name: string): Promise<Readonly<Record<string, (x: never) => number>>> => (await import(pathToFileURL(join(REPO, DIR, name)).href)) as Record<string, (x: never) => number>

/** What `f` gives in Node: its value, or the `code` of the `Bad` it throws. */
const outcomeIn = (f: () => number): { readonly value: number } | { readonly code: number } => {
  try {
    return { value: f() }
  } catch (error) {
    return { code: (error as { readonly code: number }).code }
  }
}

const probe = async (modules: readonly TsirModule[], guards: readonly string[], name: string): Promise<void> => {
  const { files, modules: emitted } = translate(modules)
  const blocks = modules.map((m) => files[emitted.get(m.path)!.file]!).map((file) => file.slice(file.indexOf("\nnamespace ")))
  const result = await lean([HEADER(modules), ...blocks, `open ${namespacePrefix(modules.at(-1)!.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n") + "\n", { name })
  expect(result.output).not.toContain("error")
  expect(result.status).toBe(0)
}

describe("a constant that holds a function which throws a declared type (T-P6-351)", () => {
  it("is stated at that type, and every use of it gives Node's value or Node's throw in Lean", { timeout: 900000 }, async () => {
    const modules = await extracted("input.ts")
    for (const [id, d] of translate(modules).declarations) expect(d, id).toMatchObject({ status: "emitted" })
    const node = await exportsOf("input.ts")
    const thrown = new Set<string>()
    const guards = Object.keys(node).flatMap((name) => [-3, 2, 12].map((n) => {
      const outcome = outcomeIn(() => node[name]!(n as never))
      if ("code" in outcome) thrown.add(name)
      const holds = "code" in outcome ? `some (.error (.thrown b)) => b.code == ${numberTerm(outcome.code)}` : `some (.ok v) => v == ${numberTerm(outcome.value)}`
      return `#guard (match (${name} ${numberTerm(n)}).run with | ${holds} | _ => false)`
    }))
    expect(Object.keys(node).filter((name) => !thrown.has(name)).sort()).toEqual(["caught", "caughtNarrowed"])
    expect(Object.keys(node)).toHaveLength(20)
    await probe(modules, guards, "ConstantDeclaredThrower")
  })

  it("runs with a function written in it that throws what has no declared type, or catches it", { timeout: 900000 }, async () => {
    const modules = await extracted("untyped.ts")
    for (const [id, d] of translate(modules).declarations) expect(d, id).toMatchObject({ status: "emitted" })
    const node = await exportsOf("untyped.ts")
    const thrown = new Set<string>()
    const guards = Object.keys(node).flatMap((name) => [-3, 2].map((n) => {
      const call = `${name} ${numberTerm(n)}`
      try {
        return valueGuard(call, numberTerm(node[name]!(n as never)))
      } catch (error) {
        thrown.add(name)
        return throwGuard(call, error, null, modules.at(-1)!)
      }
    }))
    expect(Object.keys(node).filter((name) => !thrown.has(name))).toEqual(["ofCatches"])
    expect(Object.keys(node)).toHaveLength(6)
    await probe(modules, guards, "ConstantUntypedThrower")
  })

  it("has the error type of a field that it puts one into, and so has the function itself (T-P6-722)", { timeout: 900000 }, async () => {
    const modules = await extracted("fields.ts")
    const { declarations } = translate(modules)
    for (const [id, d] of declarations) expect(d, id).toMatchObject({ status: "emitted" })
    expect(declarations.get(`v:${DIR}/elsewhere.ts#strict`)).toMatchObject({ errorType: "opaque" })
    const node = await exportsOf("fields.ts")
    expect(Object.keys(node)).toHaveLength(5)
    const thrownBy = (name: string): unknown => {
      try {
        return `${name} gave ${node[name]!(-3 as never)}`
      } catch (error) {
        return error
      }
    }
    const guards = Object.keys(node).flatMap((name) => [
      valueGuard(`${name} ${numberTerm(2)}`, numberTerm(node[name]!(2 as never))),
      throwGuard(`${name} ${numberTerm(-3)}`, thrownBy(name), null, modules.at(-1)!),
    ])
    await probe(modules, guards, "ConstantDeclaredThrowerInAField")
  })

  it("is refused where it stands when its functions throw at two types, a record field being one", { timeout: 900000 }, async () => {
    const modules = await extracted("refused.ts")
    const { declarations } = translate(modules)
    const refusal = (name: string): string => {
      const d = declarations.get(`v:${DIR}/refused.ts#${name}`) as { readonly code?: string; readonly detail?: string }
      return `${d.code}: ${d.detail}`
    }
    const space = (file: string): string => namespacePrefix(`${DIR}/${file}`, DEFAULT_LEAN_ROOT)
    const at = (first: string, second: string): string => `TSL-E500: holds functions that throw at two types, ${first} and ${second}: a function value of the model has one error type`
    const strict = `\`strict\` at \`${space("elsewhere.ts")}.Record_Bad\``
    expect(refusal("twoTypes")).toBe(at(strict, `\`other\` at \`${space("refused.ts")}.Record_Worse\``))
    expect(refusal("typedAndNot")).toBe(at("`untyped` at `TsLean.TslValue`", strict))
    expect(refusal("writtenAndNot")).toBe(at("a function in its place at `TsLean.TslValue`", strict))
    expect(refusal("besideAField")).toBe(at("a record field at `TsLean.TslValue`", strict))
    // A value holds no function: refused for the throw at load, not for two types.
    const fallible = "TSL-E502: has a fallible initialiser (not a pure term): it"
    expect(refusal("value")).toBe(`${fallible} uses a function that may throw (JavaScript fails to load the module when an initialiser throws)`)
    expect(refusal("valueOfTwo")).toBe(`${fallible} calls \`other\`, which may throw (JavaScript fails to load the module when an initialiser throws)`)
    expect(refusal("inEffect")).toMatch(/^TSL-E500: a call of `.*#held`, which throws a declared type, inside an Effect computation/)
    for (const name of ["held", "plainField", "untypedField", "readsField", "stepOfField", "boxAndThrower"]) expect(declarations.get(`v:${DIR}/refused.ts#${name}`), name).toMatchObject({ status: "emitted" })
    await probe(modules, [`#guard (match (readsField ${numberTerm(4)}).run with | some (.ok v) => v == ${numberTerm((await exportsOf("refused.ts")).readsField!(4 as never))} | _ => false)`], "ConstantDeclaredThrowerRefused")
  })

  it("throws with the post-state in a function that writes its parameter back", { timeout: 900000 }, async () => {
    const BAD = rec("Bad")
    const MAYBE = { k: "option", some: FN, none: "undef" } as TsirType
    const named = (name: string, type: TsirType): TsirExpr => e("var", type, { ref: `v:${REL}#${name}` })
    const constant = (name: string, type: TsirType): TsirConst => ({ id: `v:${REL}#${name}`, name, exported: false, type, value: named("fail", FN), span: SPAN }) as unknown as TsirConst
    const absent = e("libConst", { k: "undef" }, { model: "lib:es/undefined#value" })
    const narrowed = e("cond", NUM, { test: e("eq", { k: "bool" }, { strict: true, negate: false, l: named("maybe", MAYBE), r: absent }), then: lit(0), else: call("maybe", [], NUM) })
    const addFive = assign(sub(at("c"), "n"), num("add", cn("c"), lit(5)))
    const facts = { mutates: ["c"], throws: BAD }
    const module = moduleOf(REL, {
      types: [...TYPES, record("Bad", [["code", NUM]])],
      constants: [constant("held", FN), constant("maybe", MAYBE)],
      functions: [
        fn("fail", [], NUM, [thr(object("Bad", [["code", lit(3)]]))], { throws: BAD }),
        fn("setThenFail", C, NUM, [addFive, ret(call("held", [], NUM))], facts),
        fn("setThenFailNarrowed", C, NUM, [addFive, ret(narrowed)], facts),
      ],
    })
    const node = await exportsOf("backward.ts")
    const guards = ["setThenFail", "setThenFailNarrowed"].map((name) => {
      const c = { n: 1 }
      const outcome = outcomeIn(() => node[name]!(c as never)) as { readonly code: number }
      return `#guard (match (${name} { n := ${numberTerm(1)} }).run with | some (.error (.thrown (b, p))) => b.code == ${numberTerm(outcome.code)} && p.n == ${numberTerm(c.n)} | _ => false)`
    })
    expect(guards[0]).toContain(`b.code == ${numberTerm(3)} && p.n == ${numberTerm(6)}`)
    await probe([module], guards, "ConstantDeclaredThrowerBackward")
  })
})

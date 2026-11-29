import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirProgram, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-CHK-43: the monomorphization planner binds what TypeScript infers. One declaration per item of the task, each instance key the
 * type argument TypeScript's own inference gives at that call (probed against the checker's resolved signature): (1) a union
 * argument binds from its members, (2) `T | undefined` against `number | undefined` binds number, (3) a literal is widened exactly
 * when TypeScript widens it, (4) an `undefined`/`null` argument at `T | undefined` binds nothing when another argument or the
 * constraint decides. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/mono-inference"
const INPUT = `${DIR}/input.ts`

const extract = async () => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: root })
const functionsOf = (program: TsirProgram): readonly TsirFunction[] => program.modules.flatMap((m) => m.functions)
const named = (program: TsirProgram, name: string): TsirFunction | undefined => functionsOf(program).find((f) => f.name === name)
const instancesOf = (program: TsirProgram, base: string): string[] =>
  functionsOf(program)
    .map((f) => f.name)
    .filter((n) => n.startsWith(`${base}__`))
    .sort()
const calleesOf = (fn: TsirFunction | undefined): string[] => {
  const found: string[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (value !== null && typeof value === "object") {
      const record = value as Record<string, unknown>
      if (typeof record.callee === "string") found.push(record.callee)
      Object.values(record).forEach(walk)
    }
  }
  walk(fn?.body)
  return found
}
const refusalOf = (program: TsirProgram, name: string): string[] =>
  program.diagnostics.filter((d) => d.code === "TSL-E122" && d.message.includes(`${name} is generic`)).map((d) => d.message)
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }

describe("monomorphization inference agrees with TypeScript (T-CHK-43)", () => {
  it("(1) a union-of-records argument binds T from its members: `au(r)` is au__num", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "au")).toEqual(["au__num"])
    expect(named(program, "au__num")?.result).toEqual({ k: "array", elem: NUM, readonly: false })
    expect(calleesOf(named(program, "useAu"))).toContain(`v:${INPUT}#au__num`)
  })

  it("(2) `T | undefined` against `number | undefined` binds T = number, and `T | null` against `string | null` T = string", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "un")).toEqual(["un__num"])
    expect(named(program, "un__num")?.params.map((p) => p.type)).toEqual([{ k: "option", some: NUM, none: "undef" }])
    expect(instancesOf(program, "nu")).toEqual(["nu__str"])
  })

  it("(2) several members left: the argument without its `undefined` when that is all that matched (`ue`), else the call is refused (`ul`)", async () => {
    const { program } = await extract()
    const [name] = instancesOf(program, "ue")
    expect(instancesOf(program, "ue")).toHaveLength(1)
    expect(name).toMatch(/^ue__ref\(t:.*\)$/)
    expect(name).not.toContain("opt(")
    expect(instancesOf(program, "ul")).toEqual([])
    expect(refusalOf(program, "ul")).toEqual([expect.stringContaining("a type argument is not inferable")])
  })

  it("(3) a top-level literal is widened when T has no primitive constraint and is not the return type: `lw(\"x\")` and `lw(\"y\")` are one instance", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "lw")).toEqual(["lw__bool", "lw__num", "lw__str"])
    expect(calleesOf(named(program, "useLwX"))).toEqual(calleesOf(named(program, "useLwY")))
    expect(named(program, "lw__str")?.params.map((p) => p.type)).toEqual([STR])
  })

  it("(3) TypeScript keeps the literal where it does not widen: a primitive constraint, T the return type itself, a literal below the top level", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "lk")).toEqual(['lk__lit("x")'])
    expect(instancesOf(program, "idt")).toEqual(['idt__lit("x")'])
    expect(instancesOf(program, "fv")).toEqual(["fv__lit(1)"])
  })

  it("(4) an `undefined` argument at `T | undefined` binds nothing: the constraint decides (`g(undefined)` is g__str), or another argument does (`h(r, undefined)` is h__num)", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "g")).toEqual(["g__str"])
    expect(instancesOf(program, "h")).toEqual(["h__num"])
    expect(instancesOf(program, "hn")).toEqual(["hn__str"])
  })

  it("the T-CHK-14 occurrence rule still refuses a default where the unifier binds nothing (a callback's return type, also through a type query)", async () => {
    const { program } = await extract()
    expect(instancesOf(program, "cb")).toEqual([])
    expect(refusalOf(program, "cb")).toEqual([expect.stringContaining("type parameter T occurs in the type of a parameter that receives an argument")])
    expect(instancesOf(program, "cbq")).toEqual([])
    expect(refusalOf(program, "cbq")).toEqual([expect.stringContaining("type parameter T occurs in the type of a parameter that receives an argument")])
  })

  it("no other declaration of the fixture is refused", async () => {
    const { outcomes } = await extract()
    const refused = outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status === "refused").map((o) => o.decl.split("#")[1])
    expect(refused.sort()).toEqual(["cb", "cbq", "ul", "useCb", "useCbq", "useUl"])
  })
})

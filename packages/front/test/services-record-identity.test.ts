import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/lower/module.ts"

/** T-CHK-11: the services record of an Effect requirement set is an anonymous record, so its identity is the
 * full structural key (port keys with their operations records), never the key names alone. Tested through the
 * TEST-ONLY `keepEffectComputations` option, which has no effect since T-P5-03b removed the TSL-E400 gate: the
 * default path extracts the computations too. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/services-identity"

const extract = (dir: string, keep = true) =>
  extractProgram(`${DIR}/${dir}/tsconfig.json`, {
    repoRoot: REPO,
    ...(keep ? { keepEffectComputations: true } : {}),
  })

const moduleOf = (x: Awaited<ReturnType<typeof extract>>, dir: string): TsirModule =>
  x.program.modules.find((m) => m.path === `${DIR}/${dir}/input.ts`) as TsirModule

/** The requirement (third argument) of the Effect type of a function's result. */
const requirement = (fn: TsirFunction | undefined): TsirType => {
  const result = fn?.result as TsirType & { k: "lib"; args: TsirType[] }
  expect(result?.k).toBe("lib")
  return result.args[2]!
}
const servicesOf = (m: TsirModule, fn: string) => {
  const req = requirement(m.functions.find((f) => f.name === fn))
  if (req.k !== "ref") throw new Error(`${fn}: requirement is not a record ref`)
  const decl = m.types.find((d) => d.id === req.decl)
  if (decl?.k !== "record") throw new Error(`${fn}: not a record`)
  return decl
}
const servicesRecords = (m: TsirModule): TsirTypeDecl[] => m.types.filter((d) => /#Services/.test(d.id))
const fieldRef = (d: ReturnType<typeof servicesOf>, i = 0): string => {
  const t = d.fields[i]!.type
  if (t.k !== "ref") throw new Error("field is not a ref")
  return t.decl
}

describe("services records are keyed by their structural identity (T-CHK-11)", () => {
  for (const [dir, first, second] of [
    ["collide", "useA", "useB"],
    ["reversed", "useA", "useB"],
  ] as const) {
    it(`${dir}: two ports under one key with different shapes get two records, each requirement refs its own`, async () => {
      const x = await extract(dir)
      expect(
        x.outcomes
          .filter((o) => o.decl.includes("#use"))
          .sort((p, q) => (p.decl < q.decl ? -1 : 1))
          .map((o) => [o.decl.split("#")[1], o.status, o.codes]),
      ).toEqual([
        ["useA", "extracted", []],
        ["useB", "extracted", []],
      ])
      const m = moduleOf(x, dir)
      const a = servicesOf(m, first)
      const b = servicesOf(m, second)
      expect(a.id).not.toBe(b.id)
      expect(a.name).not.toBe(b.name)
      expect(a.name).toMatch(/^ServicesApp_Same-[0-9a-f]{12}$/)
      expect(b.name).toMatch(/^ServicesApp_Same-[0-9a-f]{12}$/)
      expect(fieldRef(a)).toBe(`t:${DIR}/${dir}/input.ts#ShapeA`)
      expect(fieldRef(b)).toBe(`t:${DIR}/${dir}/input.ts#ShapeB`)
      expect(a.fields[0]!.name).toBe("app/Same")
      expect(servicesRecords(m).length).toBe(2)
    })
  }

  it("the names are deterministic: a second extraction gives the same two names", async () => {
    const names = async () => {
      const m = moduleOf(await extract("reversed"), "reversed")
      return [servicesOf(m, "useA").name, servicesOf(m, "useB").name]
    }
    expect(await names()).toEqual(await names())
  })

  it("the default path extracts the computations (no TSL-E400 since T-P5-03b) and registers each port's own record", async () => {
    const x = await extract("collide", false)
    const codes = x.outcomes
      .filter((o) => o.decl.includes("#use"))
      .sort((p, q) => (p.decl < q.decl ? -1 : 1))
      .map((o) => o.codes)
    expect(codes).toEqual([[], []])
    const m = moduleOf(x, "collide")
    const records = servicesRecords(m)
    expect(records.length).toBe(2)
    const shapes = records.map((d) => (d.k === "record" ? fieldRef(d as ReturnType<typeof servicesOf>) : "")).sort()
    expect(shapes).toEqual([`t:${DIR}/collide/input.ts#ShapeA`, `t:${DIR}/collide/input.ts#ShapeB`])
  })

  it("two ports under one key with the SAME shape share one record", async () => {
    const m = moduleOf(await extract("same"), "same")
    const one = servicesOf(m, "useOne")
    const two = servicesOf(m, "useTwo")
    expect(one.id).toBe(two.id)
    expect(servicesRecords(m).length).toBe(1)
  })

  it("nested: shapes that differ only inside a nested anonymous record, alone and in a two-port block", async () => {
    const m = moduleOf(await extract("nested"), "nested")
    const num = servicesOf(m, "useNum")
    const str = servicesOf(m, "useStr")
    expect(num.id).not.toBe(str.id)
    expect(fieldRef(num)).toBe(`t:${DIR}/nested/input.ts#NestedNum`)
    expect(fieldRef(str)).toBe(`t:${DIR}/nested/input.ts#NestedStr`)
    const numOther = servicesOf(m, "useNumAndOther")
    const strOther = servicesOf(m, "useStrAndOther")
    expect(numOther.id).not.toBe(strOther.id)
    expect(numOther.fields.map((f) => f.name)).toEqual(["app/Cfg", "app/Other"])
    expect(fieldRef(numOther, 0)).toBe(fieldRef(num))
    expect(fieldRef(strOther, 0)).toBe(fieldRef(str))
    // the `app/Other` slot is the same anonymous operations record in both blocks
    expect(fieldRef(numOther, 1)).toBe(fieldRef(strOther, 1))
    expect(new Set(servicesRecords(m).map((d) => d.id)).size).toBe(servicesRecords(m).length)
  })

  it("one requirement set holding two ports of one key with different shapes is refused TSL-E403, never merged", async () => {
    const x = await extract("union")
    expect(x.outcomes.find((o) => o.decl.endsWith("#both"))).toMatchObject({
      status: "refused",
      codes: ["TSL-E403"],
    })
    // Only each port read's own one-field record exists: no record holds both shapes under the one key.
    const records = servicesRecords(moduleOf(x, "union"))
    expect(records.map((d) => (d.k === "record" ? d.fields.length : -1))).toEqual(records.map(() => 1))
    expect(new Set(records.map((d) => (d.k === "record" ? fieldRef(d as ReturnType<typeof servicesOf>) : ""))).size).toBe(records.length)
  })
})

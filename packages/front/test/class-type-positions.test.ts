import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"

/* T-P6-05: a class the class lowering admits (`recordClassShape`, the one predicate `lowerClass` and the type mapper read)
 * maps to the record of its fields, `t:<file>#<Class>`, wherever its type is used: a parameter, a field and a return type.
 * A class the lowering refuses is refused at every use with TSL-E107 naming the lowering's own code, never mapped
 * structurally. The DRT part (the fixture's functions run in Node and, translated and BUILT by the real Lean toolchain, in
 * the oracle) is packages/cli/test/drt-class-type-positions.test.ts: only a test under packages/cli may reach the CLI
 * pipeline (check-step 82, rule (c)). */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/front/test/fixtures/class-type-positions/input.ts"
const ENUM_REL = "packages/front/test/fixtures/class-type-positions/enum-member.ts"
const SOURCE = readFileSync(join(REPO, REL), "utf8")
const POINT = `t:${REL}#Point`
const POINT_REF: TsirType = { k: "ref", decl: POINT }

const extraction = memoInTests(() => extractTypeValid(`${REPO}/packages/front/test/fixtures/class-type-positions/tsconfig.json`, { repoRoot: REPO }))

async function fixture() {
  const { program, outcomes } = await extraction()
  const module = program.modules.find((m) => m.path === REL) as TsirModule
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}` || o.decl === `t:${REL}#${name}`)
  const fn = (name: string) => module.functions.find((f) => f.name === name)
  return { program, module, outcome, fn }
}

/** The 1-based line of the first line that starts with `text`. */
function lineOf(text: string): number {
  const index = SOURCE.split("\n").findIndex((line) => line.startsWith(text))
  if (index < 0) throw new Error(`no line starts with ${text}`)
  return index + 1
}

describe("an admitted class maps to its record at every type position (T-P6-05)", () => {
  it("the class is declared as the record of its readonly fields, under the lowering's id; its methods are not fields", { timeout: 60000 }, async () => {
    const { module, outcome } = await fixture()
    expect(outcome("Point")?.status).toBe("extracted")
    const record = module.types.find((t) => t.id === POINT)
    expect(record).toMatchObject({
      k: "record",
      name: "Point",
      exact: true,
      fields: [
        { name: "x", type: { k: "num" }, optional: false },
        { name: "y", type: { k: "num" }, optional: false },
        { name: "label", type: { k: "str" }, optional: true },
      ],
    })
    // No structural stand-in (the instance type with its methods as function fields) is synthesized beside it.
    expect(module.types.filter((t) => t.k === "record" && t.fields.some((f) => f.name === "sum"))).toEqual([])
  })

  it("a parameter, a field and a return type of the class extract as a reference to that record", { timeout: 60000 }, async () => {
    const { module, outcome, fn } = await fixture()
    for (const name of ["sumXY", "start", "width", "labelOf", "sumOfStart"]) expect(outcome(name)?.status, name).toBe("extracted")
    expect(fn("sumXY")?.params.map((p) => p.type)).toEqual([POINT_REF])
    expect(fn("start")?.result).toEqual(POINT_REF)
    const segment = module.types.find((t) => t.id === `t:${REL}#Segment`)
    expect(segment).toMatchObject({ k: "record", fields: [{ name: "from", type: POINT_REF }, { name: "to", type: POINT_REF }] })
  })

  it("a method's `self` is that record, so the lowering's self type names a declared type", { timeout: 60000 }, async () => {
    const { module, outcome, fn } = await fixture()
    expect(module.types.map((t) => t.id)).toContain(POINT)
    // T-P6-09: `this` in a method is its `self`, so `Point.sum` (`this.x + this.y`) reads the record's fields.
    expect(outcome("Point.sum")?.status).toBe("extracted")
    expect(fn("Point.sum")?.params[0]).toMatchObject({ name: "self", type: POINT_REF })
    expect(JSON.stringify(fn("Point.sum")?.body)).toContain('"ref":"l:self"')
  })

  it("identity on two instances stays refused TSL-E303: the record does not make two instances equal by value", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome("samePoint")).toMatchObject({ status: "refused", codes: ["TSL-E303"] })
  })
})

describe("an enum member that shares an admitted class's name is the member, not the class's record (T-P6-05)", () => {
  it("a field, a parameter, a return type and an alias target of `Shape.Point` never reference the record `Point`", { timeout: 60000 }, async () => {
    const { program, outcomes } = await extraction()
    const module = program.modules.find((m) => m.path === ENUM_REL) as TsirModule
    const outcome = (id: string) => outcomes.find((o) => o.decl === id)
    const point = `t:${ENUM_REL}#Point`
    const refsPoint = (t: unknown) => JSON.stringify(t).includes(`"decl":"${point}"`)
    // Control: the class itself maps to its record in its module.
    expect(module.functions.find((f) => f.name === "xOf")?.params.map((p) => p.type)).toEqual([{ k: "ref", decl: point }])
    const tagged = module.types.find((t) => t.id === `t:${ENUM_REL}#Tagged`)
    expect(outcome(`t:${ENUM_REL}#Tagged`)?.status).toBe("typeOnly")
    expect(tagged).toBeDefined()
    expect(refsPoint(tagged)).toBe(false)
    for (const name of ["shapeOf", "sameShape"]) {
      expect(outcome(`v:${ENUM_REL}#${name}`)?.status, name).toBe("extracted")
      const f = module.functions.find((fn) => fn.name === name)
      expect(f, name).toBeDefined()
      expect(refsPoint(f!.params.map((p) => p.type)), name).toBe(false)
      expect(refsPoint(f!.result), name).toBe(false)
    }
  })
})

describe("a class the lowering refuses is refused at every use, naming the lowering's code (T-P6-05)", () => {
  const cases = [
    { cls: "Point3", user: "readZ", code: "TSL-E121", detail: "has heritage" },
    { cls: "Box", user: "unbox", code: "TSL-E122", detail: "is generic" },
    { cls: "Counter", user: "countOf", code: "TSL-E121", detail: "member is a mutable field (count)" },
    { cls: "Secret", user: "shownOf", code: "TSL-E121", detail: "has a private member" },
  ] as const
  for (const { cls, user, code, detail } of cases) {
    it(`${cls}: the class is refused ${code}, its type TSL-E107 \`class ${cls}: ${code} …\`, and ${user} with it`, { timeout: 60000 }, async () => {
      const { program, outcome, fn } = await fixture()
      expect(outcome(cls)).toMatchObject({ status: "refused", codes: [code] })
      const typeRefusal = program.diagnostics.find((d) => d.code === "TSL-E107" && d.span?.file === REL && d.span.line === lineOf(`export class ${cls}`))
      expect(typeRefusal?.message).toContain(`class ${cls}: ${code} ${detail}`)
      expect(outcome(user)).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
      expect(fn(user)).toBeUndefined()
    })
  }

  it("the code a type refusal names is the code the class lowering refuses the class with (one predicate)", { timeout: 60000 }, async () => {
    const { program, outcome } = await fixture()
    const typeRefusals = program.diagnostics.filter((d) => d.code === "TSL-E107" && d.span?.file === REL && /^.*: class \w+: TSL-E\d{3} /.test(d.message))
    expect(typeRefusals.length).toBe(cases.length)
    for (const diagnostic of typeRefusals) {
      const [, cls, code] = /class (\w+): (TSL-E\d{3}) /.exec(diagnostic.message)!
      expect(outcome(cls!)?.codes, cls).toEqual([code])
    }
  })
})

describe("a class outside the shape's reach keeps its declaration-level refusal; a member or field the shape refuses refuses it (T-P6-05)", () => {
  const SHAPES_REL = "packages/front/test/fixtures/class-type-positions/shapes.ts"
  const SHAPES = readFileSync(join(REPO, SHAPES_REL), "utf8")
  const shapesLine = (text: string) => SHAPES.split("\n").findIndex((line) => line.startsWith(text)) + 1

  for (const { cls, user } of [{ cls: "Merged", user: "mergedX" }, { cls: "Ambient", user: "ambientX" }] as const) {
    it(`${cls}: refused TSL-E107 as an ambient or merged class, and ${user} never names a record of the class's own fields`, { timeout: 60000 }, async () => {
      const { program } = await extraction()
      const module = program.modules.find((m) => m.path === SHAPES_REL) as TsirModule
      const line = shapesLine(`export ${cls === "Ambient" ? "declare " : ""}class ${cls}`)
      expect(line).toBeGreaterThan(0)
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E107" && d.span?.file === SHAPES_REL && d.span.line === line)
      expect(refusal?.message).toContain(`class ${cls} (an ambient or merged class is outside v0 records)`)
      // The merged interface declares the record of the whole instance type (as before T-P6-05); the class never declares the
      // record of its own fields under that id, and the ambient class declares none.
      const record = module.types.find((t) => t.id === `t:${SHAPES_REL}#${cls}`)
      if (cls === "Merged") expect(record?.k === "record" ? record.fields.map((f) => f.name).sort() : record).toEqual(["extra", "x"])
      else expect(record).toBeUndefined()
      if (cls === "Ambient") expect(JSON.stringify(module.functions.find((f) => f.name === user) ?? null)).not.toContain(`"decl":"t:${SHAPES_REL}#${cls}"`)
    })
  }

  it("WithGetter: a get accessor is admitted since T-P6-09 (the function `WithGetter.double` over `self`); its type is its record", { timeout: 60000 }, async () => {
    const { program, outcomes } = await extraction()
    expect(outcomes.find((o) => o.decl === `t:${SHAPES_REL}#WithGetter`)?.status).toBe("extracted")
    expect(outcomes.find((o) => o.decl === `v:${SHAPES_REL}#WithGetter.double`)?.status).toBe("extracted")
    expect(program.diagnostics.filter((d) => d.code === "TSL-E107" && d.span?.file === SHAPES_REL && d.span.line === shapesLine("export class WithGetter"))).toEqual([])
    expect(outcomes.find((o) => o.decl === `v:${SHAPES_REL}#getterX`)?.status).toBe("extracted")
    expect(outcomes.find((o) => o.decl === `t:${SHAPES_REL}#GetterAlias`)?.status).not.toBe("refused")
  })

  for (const { alias, cls, code } of [{ alias: "HolderOfNumber", cls: "Holder", code: "TSL-E122" }] as const) {
    it(`${alias}: an alias of the refused class ${cls} is refused TSL-E107 at the alias, naming the class it depends on`, { timeout: 60000 }, async () => {
      const { program, outcomes } = await extraction()
      expect(outcomes.find((o) => o.decl === `t:${SHAPES_REL}#${cls}`)).toMatchObject({ status: "refused", codes: [code] })
      expect(outcomes.find((o) => o.decl === `t:${SHAPES_REL}#${alias}`)).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E107" && d.span?.file === SHAPES_REL && d.span.line === shapesLine(`export type ${alias}`))
      expect(refusal?.message).toContain(`type ${alias} depends on the refused class ${cls} (t:${SHAPES_REL}#${cls})`)
    })
  }

  it("AnyField: a field whose type the mapper refuses refuses the class with that code, in the lowering and the type mapper", { timeout: 60000 }, async () => {
    const { program, outcomes } = await extraction()
    expect(outcomes.find((o) => o.decl === `t:${SHAPES_REL}#AnyField`)).toMatchObject({ status: "refused", codes: ["TSL-E100"] })
    expect(program.modules.find((m) => m.path === SHAPES_REL)?.types.map((t) => t.id)).not.toContain(`t:${SHAPES_REL}#AnyField`)
  })
})

describe("the class lowering's own refusals keep their order and their id (T-P6-05)", () => {
  const DECORATED_REL = "packages/front/test/fixtures/class-type-positions/decorated.ts"

  it("a decorated tagged data class is refused TSL-E242 before the adapter sets it aside; the undecorated one is not", { timeout: 60000 }, async () => {
    const { outcomes } = await extraction()
    expect(outcomes.find((o) => o.decl === `t:${DECORATED_REL}#Stamped`)).toMatchObject({ status: "refused", codes: ["TSL-E242"] })
    expect(outcomes.find((o) => o.decl === `t:${DECORATED_REL}#Plain`)?.status).not.toBe("refused")
  })

  it("a panic in the lowering of an admitted class refuses it under its type id, the id of its record, never a value id", { timeout: 120000 }, async () => {
    // Every contained read made from inside `lowerClass` panics: the per-declaration containment refuses the class TSL-E241.
    probeNativeReads(() => {
      if ((new Error().stack ?? "").includes("lowerClass")) throw new Error("injected checker panic (T-P6-05)")
    })
    let faulted: Awaited<ReturnType<typeof extractTypeValid>>
    try {
      faulted = await extractTypeValid(`${REPO}/packages/front/test/fixtures/class-type-positions/tsconfig.json`, { repoRoot: REPO })
    } finally {
      probeNativeReads(undefined)
    }
    expect(faulted.outcomes.find((o) => o.decl === POINT)).toMatchObject({ status: "refused", codes: ["TSL-E241"] })
    expect(faulted.outcomes.filter((o) => o.decl === `v:${REL}#Point`)).toEqual([])
  })
})

describe("a method of an admitted class is not a field of its record (T-P6-05 review F1, F2)", () => {
  const METHODS_REL = "packages/front/test/fixtures/class-type-positions/methods.ts"
  const methods = async () => {
    const { program, outcomes } = await extraction()
    const module = program.modules.find((m) => m.path === METHODS_REL) as TsirModule
    const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${METHODS_REL}#${name}` || o.decl === `t:${METHODS_REL}#${name}`)
    return { program, module, outcome }
  }
  it("a field read, through `?.` and destructured, extracts; the record holds the fields only", { timeout: 60000 }, async () => {
    const { module, outcome } = await methods()
    for (const name of ["Tag", "readN", "readNOpt", "destrN"]) expect(outcome(name)?.status, name).toBe("extracted")
    expect(module.types.find((t) => t.id === `t:${METHODS_REL}#Tag`)).toMatchObject({ k: "record", fields: [{ name: "n" }] })
  })

  for (const name of ["getRef", "destrM", "inObj", "optM"] as const) {
    it(`${name}: a method read as a value is refused TSL-E214, located, naming the method`, { timeout: 60000 }, async () => {
      const { program, module, outcome } = await methods()
      expect(outcome(name)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      expect(module.functions.find((f) => f.name === name)).toBeUndefined()
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E214" && d.span?.file === METHODS_REL && d.message.includes("`.m` of an instance of class Tag read as a value"))
      expect(refusal?.message).toContain("a method is the function `Tag.m` over `self`, not a field")
    })
  }

  it("elemM: a method read by element access is refused TSL-E214 (a key the record does not declare)", { timeout: 60000 }, async () => {
    const { outcome } = await methods()
    expect(outcome("elemM")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })

  it("build, choose: a literal that must carry the class's methods is refused TSL-E214 (T-P6-62), so k2 and kChoose are TSL-E217; a method-free class's literal is exact", { timeout: 60000 }, async () => {
    const { outcome } = await methods()
    // The record of Tag would drop the literal's own `m` (T-P6-62, packages/front/test/record-class-literal-extra-members.test.ts):
    // the literal is refused where it is built, before `Object.keys` could count its keys (it was TSL-E305 at the count).
    expect(outcome("build")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome("choose")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome("k2")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    expect(outcome("kChoose")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    expect(outcome("mkPlain")?.status).toBe("extracted")
    expect(outcome("kPlain")?.status).toBe("extracted")
  })

  // The module still builds in real Lean and its field reads agree with Node: packages/cli/test/drt-class-type-positions.test.ts
  // (only a test under packages/cli may reach the CLI pipeline, check-step 82 rule (c)).
})

describe("a class the lowering refuses is refused where another module names its type, as in its own module (T-P6-48)", () => {
  const CROSS_REL = "packages/front/test/fixtures/class-type-positions/cross-module.ts"
  const ERRORS_REL = "packages/front/test/fixtures/class-type-positions/errors.ts"
  const CROSS = readFileSync(join(REPO, CROSS_REL), "utf8")
  const crossLine = (text: string) => {
    const index = CROSS.split("\n").findIndex((line) => line.startsWith(text))
    if (index < 0) throw new Error(`no line of cross-module.ts starts with ${text}`)
    return index + 1
  }
  const across = async () => {
    const { program, outcomes } = await extraction()
    const module = program.modules.find((m) => m.path === CROSS_REL) as TsirModule
    const outcome = (path: string, name: string) => outcomes.find((o) => o.decl === `v:${path}#${name}` || o.decl === `t:${path}#${name}`)
    const typeRefusals = (path: string, line: number) =>
      program.diagnostics.filter((d) => d.code === "TSL-E107" && d.span?.file === path && d.span.line === line).map((d) => d.message)
    return { module, outcome, typeRefusals }
  }

  it("Counter (TSL-E121, a mutable field) at a parameter, a return and a field: TSL-E107 naming the class's own code, never its fields' record", { timeout: 60000 }, async () => {
    const { module, outcome, typeRefusals } = await across()
    const verdict = `class Counter of another module (t:${REL}#Counter): TSL-E121 member is a mutable field (count)`
    // The class's own module: the same class, the same use, the same verdict.
    expect(outcome(REL, "Counter")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(outcome(REL, "countOf")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    for (const [name, line] of [["countAcross", "export function countAcross"], ["counterAcross", "export function counterAcross"], ["CounterHolder", "export interface CounterHolder"]] as const) {
      expect(outcome(CROSS_REL, name), name).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
      expect(typeRefusals(CROSS_REL, crossLine(line)).join("\n"), name).toContain(verdict)
    }
    expect(module.functions.map((f) => f.name)).not.toContain("countAcross")
    expect(module.functions.map((f) => f.name)).not.toContain("counterAcross")
    // Never mapped structurally: no record of the instance type's `count` is synthesized in the importing module.
    expect(module.types.filter((t) => t.k === "record" && t.fields.some((f) => f.name === "count"))).toEqual([])
    expect(module.types.map((t) => t.id)).not.toContain(`t:${CROSS_REL}#CounterHolder`)
  })

  it("Point3 (TSL-E121, heritage) of another module: TSL-E107 naming TSL-E121, as readZ in its own module", { timeout: 60000 }, async () => {
    const { outcome, typeRefusals } = await across()
    expect(outcome(REL, "readZ")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(outcome(CROSS_REL, "zAcross")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(typeRefusals(CROSS_REL, crossLine("export function zAcross")).join("\n")).toContain(`class Point3 of another module (t:${REL}#Point3): TSL-E121 has heritage`)
  })

  it("an error class (T-P6-06) of another module: TSL-E107 naming the error class, as in its own module, never TSL-E101 for `cause: unknown`", { timeout: 60000 }, async () => {
    const { outcome, typeRefusals } = await across()
    expect(outcome(ERRORS_REL, "faultMessage")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(outcome(CROSS_REL, "faultAcross")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(typeRefusals(CROSS_REL, crossLine("export function faultAcross")).join("\n")).toContain(`class Fault of another module (t:${ERRORS_REL}#Fault): it extends Error`)
  })

  it("control: an admitted class of another module is a reference to its module's record", { timeout: 60000 }, async () => {
    const { module, outcome } = await across()
    expect(outcome(CROSS_REL, "xAcross")?.status).toBe("extracted")
    expect(module.functions.find((f) => f.name === "xAcross")?.params.map((p) => p.type)).toEqual([POINT_REF])
  })
})

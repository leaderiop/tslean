import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { ERROR_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-06: class heritage. A class that extends an admitted program class is the record of its base's fields then its
 * own, and its methods are its own plus every base method it does not override (the base's body over the subclass's
 * record); `implements` is admitted; every other `extends` is refused TSL-E121 at the heritage clause. A class that extends
 * `Error` or a NativeError (directly or through such classes) and adds nothing to the instance is an error class: `new E(m)`
 * builds the modelled error value of its native base. The end-to-end halves are packages/translate/test/class-heritage.test.ts
 * (real Lean against Node) and packages/cli/test/drt-class-heritage.test.ts (the DRT, check-step 82 rule (c)). */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/class-heritage"
const RECORDS = `${DIR}/records.ts`
const BASE = `${DIR}/base.ts`
const ERRORS = `${DIR}/errors.ts`
const REFUSALS = `${DIR}/refusals.ts`
const ERROR_REFUSALS = `${DIR}/error-refusals.ts`
const NO_DEFINE = `${DIR}/no-define/input.ts`

const packageDirs: string[] = []
afterAll(() => {
  for (const dir of packageDirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))
const noDefine = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/no-define/tsconfig.json`, { repoRoot: REPO }))

async function fixture() {
  const { program, outcomes } = await extraction()
  const module = (rel: string) => program.modules.find((m) => m.path === rel) as TsirModule
  const outcome = (rel: string, name: string) => outcomes.find((o) => o.decl === `v:${rel}#${name}` || o.decl === `t:${rel}#${name}`)
  const fn = (rel: string, name: string) => module(rel).functions.find((f) => f.name === name)
  const record = (rel: string, name: string) => module(rel).types.find((t) => t.id === `t:${rel}#${name}`)
  return { program, module, outcome, fn, record }
}

const ref = (rel: string, name: string): TsirType => ({ k: "ref", decl: `t:${rel}#${name}` })
const fieldsOf = (decl: unknown) => (decl as { fields: { name: string; type: TsirType; optional: boolean }[] }).fields.map((f) => [f.name, f.type.k, f.optional])

/** The 1-based line of the first line of `rel` that contains `text`. */
function lineOf(rel: string, text: string): number {
  const index = readFileSync(join(REPO, rel), "utf8").split("\n").findIndex((line) => line.includes(text))
  if (index < 0) throw new Error(`no line of ${rel} contains ${text}`)
  return index + 1
}

/** Every `libCall` model a function's body builds. */
function libModels(body: readonly TsirStmt[]): string[] {
  const models: string[] = []
  walkStmts(body, { expr: (e: TsirExpr) => void (e.k === "libCall" && models.push(e.model)) })
  return models
}

describe("a class that extends an admitted program class is the record of its base's fields then its own (T-P6-06)", () => {
  it("Point3 extends Point: { x, y, z }; Point4 extends Point3: { x, y, z, w? }; Named extends a class of another module: { id, name }", { timeout: 60000 }, async () => {
    const { outcome, record } = await fixture()
    for (const name of ["Point", "Point3", "Point4", "Named", "Pair"]) expect(outcome(RECORDS, name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(fieldsOf(record(RECORDS, "Point3"))).toEqual([["x", "num", false], ["y", "num", false], ["z", "num", false]])
    expect(fieldsOf(record(RECORDS, "Point4"))).toEqual([["x", "num", false], ["y", "num", false], ["z", "num", false], ["w", "str", true]])
    expect(fieldsOf(record(RECORDS, "Named"))).toEqual([["id", "num", false], ["name", "str", false]])
    expect(record(RECORDS, "Point3")).toMatchObject({ k: "record", exact: true })
  })

  it("`implements` alone changes nothing at run time: Pair is the record of its own fields", { timeout: 60000 }, async () => {
    const { record } = await fixture()
    expect(fieldsOf(record(RECORDS, "Pair"))).toEqual([["x", "num", false], ["y", "num", false]])
  })

  it("functions over subclass records read their own and inherited fields; a subclass value where its base is expected is admitted when the callee cannot let it out (T-P6-70)", { timeout: 60000 }, async () => {
    const { program, outcome, fn } = await fixture()
    for (const name of ["sum3", "sum4", "nameLength", "baseX", "pairX"]) expect(outcome(RECORDS, name), name).toMatchObject({ status: "extracted" })
    expect(fn(RECORDS, "sum3")?.params.map((p) => p.type)).toEqual([ref(RECORDS, "Point3")])
    expect(fn(RECORDS, "nameLength")?.params.map((p) => p.type)).toEqual([ref(RECORDS, "Named")])
    // T-P6-67: the record of Point holds x and y only, so `baseX(p)` with `p: Point3` drops `z`, an own property the object
    // keeps. T-P6-70: `baseX` returns a number, throws nothing and only reads `p.x` and `p.y`, so the narrowed value never
    // leaves it: `viaBase` is extracted again, its argument the Point3 itself.
    expect(outcome(RECORDS, "viaBase")).toMatchObject({ status: "extracted", codes: [] })
    expect(fn(RECORDS, "viaBase")?.params.map((p) => p.type)).toEqual([ref(RECORDS, "Point3")])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E214" && d.span?.file === RECORDS && d.span.line === lineOf(RECORDS, "return baseX(p) + p.z"))).toEqual([])
  })
})

describe("a subclass's methods are its own and every base method it does not override (T-P6-06)", () => {
  it("Point3 overrides norm1 and inherits scale; Point4 inherits Point3's norm1 and Point's scale; each is a function over its own record", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const [cls, methods] of [["Point3", ["norm1", "scale"]], ["Point4", ["tag", "norm1", "scale"]], ["Named", ["kind", "weight"]]] as const) {
      for (const method of methods) {
        expect(outcome(RECORDS, `${cls}.${method}`), `${cls}.${method}`).toMatchObject({ status: "extracted" })
        expect(fn(RECORDS, `${cls}.${method}`)?.params[0], `${cls}.${method}`).toMatchObject({ name: "self", type: ref(RECORDS, cls) })
      }
    }
    // The override is the subclass's own body, the inherited method the base's (both read no `this`).
    const returned = (name: string) => JSON.stringify(fn(RECORDS, name)?.body)
    expect(returned("Point3.norm1")).toContain('"value":3')
    expect(returned("Point4.norm1")).toContain('"value":3')
    expect(returned("Point.norm1")).toContain('"value":1')
    expect(fn(RECORDS, "Point4.scale")?.params.map((p) => p.name)).toEqual(["self", "k"])
  })

  it("an inherited method of a base in another module is lowered from that module's declaration (its spans are there)", { timeout: 60000 }, async () => {
    const { fn } = await fixture()
    expect(fn(RECORDS, "Named.weight")?.span.file).toBe(BASE)
    expect(fn(RECORDS, "Named.weight")?.span.line).toBe(lineOf(BASE, "weight(k: number)"))
    expect(fn(BASE, "Entity.weight")?.params[0]?.type).toEqual(ref(BASE, "Entity"))
  })

  it("an overridden method is never dispatched: no method call through a value is lowered (TSL-E213, located at the call)", { timeout: 60000 }, async () => {
    const { outcome, program } = await fixture()
    expect(outcome(RECORDS, "dispatch")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    const at = program.diagnostics.find((d) => d.code === "TSL-E213" && d.span?.file === RECORDS)
    expect(at?.span?.line).toBe(lineOf(RECORDS, "return p.norm1()"))
  })
})

describe("every other `extends` is refused TSL-E121 at its heritage clause, and the class's type TSL-E107 naming it (T-P6-06)", () => {
  const cases = [
    { cls: "NumBox", detail: "it extends a generic base (type arguments)" },
    { cls: "Mixed", detail: "it extends an expression (a call, a member or a mixin)" },
    { cls: "Stamp", detail: "it extends the built-in Date, which only Error and the NativeErrors are modelled for" },
    { cls: "GenericStamp", detail: "it extends the built-in Date, which only Error and the NativeErrors are modelled for" },
    { cls: "Counter2", detail: "its base Counter is outside the record+methods shape (TSL-E121: class Counter member is a mutable field (count)" },
    { cls: "FromAlias", detail: "its base PointAlias is not a class of the program" },
    { cls: "FromAmbient", detail: "its base Ambient is not a class of the program" },
    { cls: "FromLibrary", detail: "its base LibraryBase is not a class of the program" },
  ] as const
  for (const { cls, detail } of cases) {
    it(`${cls}: ${detail}`, { timeout: 60000 }, async () => {
      const { program, outcome } = await fixture()
      expect(outcome(REFUSALS, cls)).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E121" && d.span?.file === REFUSALS && d.message.includes(`class ${cls} `))
      expect(refusal?.message).toContain(`class ${cls} has heritage — ${detail}`)
      // Located at the heritage clause, on the class's own line.
      expect(refusal?.span?.line).toBe(lineOf(REFUSALS, `class ${cls}`))
      expect(refusal?.span?.column).toBe(readFileSync(join(REPO, REFUSALS), "utf8").split("\n")[refusal!.span!.line - 1]!.indexOf("extends") + 1)
      const typeRefusal = program.diagnostics.find((d) => d.code === "TSL-E107" && d.span?.file === REFUSALS && d.message.includes(`class ${cls}: TSL-E121 has heritage`))
      expect(typeRefusal, cls).toBeDefined()
    })
  }

  it("a base in an installed package (a `.ts` file under node_modules, not a source of the project) is not a class of the program", { timeout: 60000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-class-heritage-pkg-"))
    packageDirs.push(dir)
    mkdirSync(join(dir, "node_modules/base-pkg"), { recursive: true })
    writeFileSync(join(dir, "node_modules/base-pkg/package.json"), JSON.stringify({ name: "base-pkg", version: "1.0.0", types: "./index.ts" }))
    writeFileSync(join(dir, "node_modules/base-pkg/index.ts"), "export class PackageBase {\n  readonly id!: number\n}\n")
    writeFileSync(join(dir, "input.ts"), 'import { PackageBase } from "base-pkg"\n\nexport class FromPackage extends PackageBase {}\n')
    const options = JSON.parse(readFileSync(join(REPO, DIR, "tsconfig.json"), "utf8")) as { compilerOptions: object }
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: options.compilerOptions, files: ["input.ts"] }))
    const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(outcomes.find((o) => o.decl === "t:input.ts#FromPackage")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(program.diagnostics.find((d) => d.code === "TSL-E121")?.message).toContain("class FromPackage has heritage — its base PackageBase is not a class of the program")
  })

  it("a use of a refused subclass's type is refused with it", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome(REFUSALS, "count2")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
  })

  it("a redeclared base field (admitted by the checker without class-field definition) is refused: the record would narrow the base's", { timeout: 60000 }, async () => {
    const { program, outcomes } = await noDefine()
    expect(outcomes.find((o) => o.decl === `t:${NO_DEFINE}#Base`)).toMatchObject({ status: "extracted" })
    expect(outcomes.find((o) => o.decl === `t:${NO_DEFINE}#Narrowed`)).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    const refusal = program.diagnostics.find((d) => d.code === "TSL-E121")
    expect(refusal?.message).toContain("class Narrowed redeclares the inherited field kind")
    expect(refusal?.span?.line).toBe(lineOf(NO_DEFINE, `readonly kind!: "narrow"`))
  })
})

describe("an error class builds the modelled error value of its native base (T-P6-06)", () => {
  it("AppError, NotFound (through AppError), BadInput (a forwarding constructor) and OutOfRange are admitted, with no record and no function", { timeout: 60000 }, async () => {
    const { outcome, module } = await fixture()
    for (const name of ["AppError", "NotFound", "BadInput", "OutOfRange"]) expect(outcome(ERRORS, name), name).toMatchObject({ status: "extracted", codes: [] })
    expect(module(ERRORS).types.filter((t) => t.id.startsWith(`t:${ERRORS}#`))).toEqual([])
    expect(module(ERRORS).functions.map((f) => f.name).sort()).toEqual(["checkDigit", "either", "lookup"])
  })

  it("`new E(m)` is the native constructor's call: the model of the nearest native base, the one thrown type", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["lookup", "checkDigit", "either"]) {
      expect(outcome(ERRORS, name), name).toMatchObject({ status: "extracted" })
      expect(fn(ERRORS, name)?.throws, name).toEqual(ERROR_VALUE_TYPE)
    }
    expect(libModels(fn(ERRORS, "lookup")!.body)).toEqual(["lib:es/Error#constructor", "lib:es/RangeError#constructor"])
    expect(libModels(fn(ERRORS, "checkDigit")!.body)).toContain("lib:es/TypeError#constructor")
    expect(libModels(fn(ERRORS, "either")!.body)).toEqual(["lib:es/Error#constructor", "lib:es/Error#constructor"])
  })

  it("an error class that adds to the instance is refused TSL-E121 at the member, located", { timeout: 60000 }, async () => {
    const { program, outcome } = await fixture()
    const cases = [
      { cls: "Wrapped", at: "constructor(code: number)", detail: "extends Error with a constructor that does more than forward its parameters to super" },
      { cls: "Coded", at: "readonly code!: number", detail: "extends Error and declares a member: the modelled error value holds only name and message" },
      { cls: "Renamed", at: "constructor(message: string)", detail: "extends Error with a constructor that does more than forward its parameters to super" },
      { cls: "Defaulted", at: "constructor(message = \"unknown\")", detail: "extends Error with a constructor that does more than forward its parameters to super" },
      { cls: "Carrying", at: "constructor(readonly message: string)", detail: "extends Error with a constructor that does more than forward its parameters to super" },
      { cls: "Dropping", at: "constructor(message: string, extra: number)", detail: "extends Error with a constructor that does more than forward its parameters to super" },
      { cls: "Fixed", at: "super(fixed)", above: 1, detail: "extends Error with a constructor that does more than forward its parameters to super" },
    ]
    for (const { cls, at, detail, above } of cases as readonly { cls: string; at: string; detail: string; above?: number }[]) {
      expect(outcome(ERROR_REFUSALS, cls), cls).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E121" && d.message.includes(`class ${cls} `))
      expect(refusal?.message, cls).toContain(`class ${cls} ${detail}`)
      expect(refusal?.span?.line, cls).toBe(lineOf(ERROR_REFUSALS, at) - (above ?? 0))
    }
  })

  it("only `new` of an error class of the program, named by an identifier, is the native call: a qualified callee and a library's error class stay TSL-E205", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome(ERROR_REFUSALS, "qualified")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(outcome(ERROR_REFUSALS, "library")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    // A local holding the class is a value read of the class first (TSL-E213).
    expect(outcome(ERROR_REFUSALS, "aliased")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
  })

  it("an error class's identity and type are not the model's: `instanceof` TSL-E213, its type TSL-E107 (same module) or unmapped (TSL-E101), `stack` TSL-E214", { timeout: 60000 }, async () => {
    const { program, outcome } = await fixture()
    expect(outcome(ERROR_REFUSALS, "isApp")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(outcome(ERROR_REFUSALS, "messageOf")?.status).toBe("refused")
    expect(outcome(ERROR_REFUSALS, "stackOf")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    const typeRefusal = program.diagnostics.find((d) => d.code === "TSL-E107" && d.span?.file === ERRORS && d.span.line === lineOf(ERRORS, "class AppError"))
    expect(typeRefusal?.message).toContain("class AppError extends Error: its instance is the modelled error value, which only `new` builds")
  })
})

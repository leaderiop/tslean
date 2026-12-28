import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-09: class members beyond readonly fields and methods. A constructor that assigns every field once, from its
 * parameters and pure expressions, is the function `Class.constructor` returning the record, and `new C(…)` its call; a
 * field initialiser is one of its assignments; a `get` accessor is the function `Class.key` over `self`; a static method
 * is the module function `Class.key`, and `C.m(…)` its call; `this` in a method or an accessor is `self`. Every other
 * member kind is refused TSL-E121 naming the kind, and a constructor that reads or leaks `this`, or does not assign each
 * field once in a definable order, is refused alone, located. The translator's half is
 * packages/translate/test/class-member-kinds.test.ts; the DRT half packages/cli/test/drt-class-member-kinds.test.ts. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/class-member-kinds"
const ADMITTED = `${DIR}/admitted.ts`
const REFUSALS = `${DIR}/refusals.ts`
const NO_DEFINE = `${DIR}/no-define/input.ts`
const INHERITED = `${DIR}/inherited.ts`

const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))
const noDefine = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/no-define/tsconfig.json`, { repoRoot: REPO }))

async function fixture() {
  const { program, outcomes } = await extraction()
  const outcome = (rel: string, name: string) => outcomes.find((o) => o.decl === `v:${rel}#${name}` || o.decl === `t:${rel}#${name}`)
  const fn = (rel: string, name: string) => (program.modules.find((m) => m.path === rel) as TsirModule).functions.find((f) => f.name === name)
  const at = (code: string, rel: string, line: number) => program.diagnostics.filter((d) => d.code === code && d.span?.file === rel && d.span.line === line)
  return { program, outcome, fn, at }
}

/** The 1-based line of the first line of `rel` that contains `text`. */
function lineOf(rel: string, text: string): number {
  const index = readFileSync(join(REPO, rel), "utf8").split("\n").findIndex((line) => line.includes(text))
  if (index < 0) throw new Error(`no line of ${rel} contains ${text}`)
  return index + 1
}

/** The 1-based line of the first line containing `text` after the line containing `anchor`. */
function lineAfter(rel: string, anchor: string, text: string): number {
  const lines = readFileSync(join(REPO, rel), "utf8").split("\n")
  const start = lines.findIndex((line) => line.includes(anchor))
  const offset = lines.slice(start + 1).findIndex((line) => line.includes(text))
  if (start < 0 || offset < 0) throw new Error(`no line of ${rel} contains ${text} after ${anchor}`)
  return start + offset + 2
}

const ref = (rel: string, cls: string): TsirType => ({ k: "ref", decl: `t:${rel}#${cls}` })

/** Every `call` callee in a body. */
function callees(body: unknown): string[] {
  const found: string[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (value !== null && typeof value === "object") {
      const node = value as { k?: string; callee?: string }
      if (node.k === "call" && typeof node.callee === "string") found.push(node.callee)
      Object.values(value).forEach(walk)
    }
  }
  walk(body)
  return found
}

describe("the constructor is the function `Class.constructor` returning the record (T-P6-09)", () => {
  it("Rect's constructor: its parameters, the initialiser then the body's assignments as values, and the record of them", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(ADMITTED, "Rect")?.status).toBe("extracted")
    expect(outcome(ADMITTED, "Rect.constructor")?.status).toBe("extracted")
    const ctor = fn(ADMITTED, "Rect.constructor")!
    expect(ctor.params.map((p) => [p.name, p.type])).toEqual([["w", { k: "num" }], ["h", { k: "num" }]])
    expect(ctor.result).toEqual(ref(ADMITTED, "Rect"))
    const lets = ctor.body.filter((s): s is Extract<TsirStmt, { k: "let" }> => s.k === "let").map((s) => s.name)
    // The initialiser of `kind` runs first, then the body: its local, then the two field assignments.
    expect(lets).toEqual(["kind", "width", "w", "h"])
    const last = ctor.body.at(-1) as Extract<TsirStmt, { k: "return" }>
    const built = last.value as Extract<TsirExpr, { k: "object" }>
    expect(built.k).toBe("object")
    expect(built.decl).toBe(`t:${ADMITTED}#Rect`)
    // The record's fields in declaration order, each the value its definition gave.
    expect(built.fields.map((f) => f.name)).toEqual(["w", "h", "kind"])
  })

  it("an implicit constructor builds a class whose every field is initialised; a throwing constructor throws", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(ADMITTED, "Defaults.constructor")?.status).toBe("extracted")
    expect(fn(ADMITTED, "Defaults.constructor")?.params).toEqual([])
    expect(fn(ADMITTED, "Positive.constructor")?.effects.throws).toBe(true)
  })

  it("`new C(…)` is the call of `C.constructor`, typed by the record; its fields are read as fields", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["rectWidth", "defaultsCount", "rectKind"]) expect(outcome(ADMITTED, name)?.status, name).toBe("extracted")
    expect(callees(fn(ADMITTED, "rectWidth")?.body)).toEqual([`v:${ADMITTED}#Rect.constructor`])
    expect(callees(fn(ADMITTED, "defaultsCount")?.body)).toEqual([`v:${ADMITTED}#Defaults.constructor`])
  })
})

describe("a get accessor is the function `Class.key` over `self`; `this` in a member is `self` (T-P6-09)", () => {
  it("Rect.area and Rect.perimeter are functions of the record, reading `this.w` and `this.h` as fields of `self`", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["Rect.area", "Rect.perimeter", "Positive.doubled"]) expect(outcome(ADMITTED, name)?.status, name).toBe("extracted")
    const area = fn(ADMITTED, "Rect.area")!
    expect(area.params).toMatchObject([{ name: "self", type: ref(ADMITTED, "Rect") }])
    expect(area.result).toEqual({ k: "num" })
    expect(JSON.stringify(area.body)).toContain('"k":"field","obj":{"k":"var","ref":"l:self"')
  })

  it("`this.key` of an accessor in a method is the call of the class's accessor; an arrow function reads its enclosing `this`", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(ADMITTED, "Rect.scaledArea")?.status).toBe("extracted")
    expect(callees(fn(ADMITTED, "Rect.scaledArea")?.body)).toEqual([`v:${ADMITTED}#Rect.area`])
    expect(outcome(ADMITTED, "Rect.sumWith")?.status).toBe("extracted")
    expect(JSON.stringify(fn(ADMITTED, "Rect.sumWith")?.body)).toContain('"ref":"l:self"')
  })

  it("an accessor of a fresh instance (`new C(…).key`, a `const` bound to `new C(…)`) is the class's accessor", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["rectArea", "rectPerimeter", "positiveDoubled"]) expect(outcome(ADMITTED, name)?.status, name).toBe("extracted")
    expect(callees(fn(ADMITTED, "rectArea")?.body).sort()).toEqual([`v:${ADMITTED}#Rect.area`, `v:${ADMITTED}#Rect.constructor`])
    expect(callees(fn(ADMITTED, "rectPerimeter")?.body).sort()).toEqual([`v:${ADMITTED}#Rect.constructor`, `v:${ADMITTED}#Rect.perimeter`])
  })

  it("an accessor read through a value of the class type is refused TSL-E310, located: it may be a literal's own field", { timeout: 60000 }, async () => {
    const { outcome, at } = await fixture()
    expect(outcome(ADMITTED, "areaOf")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
    const [refusal] = at("TSL-E310", ADMITTED, lineOf(ADMITTED, "return r.area"))
    expect(refusal?.message).toContain("the get accessor Rect.area read through a value of the class type")
    // Such a value exists in JavaScript: a literal of the class type with its own `area`. Its function is refused
    // TSL-E214 at that property (T-P6-62, packages/front/test/record-class-literal-extra-members.test.ts), since the
    // record of the class would drop it; a literal with exactly the record's fields is the record.
    expect(outcome(ADMITTED, "literalRect")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome(ADMITTED, "literalInit")?.status).toBe("extracted")
  })
})

describe("a static method is the module function `Class.key`, and `C.m(…)` its call (T-P6-09)", () => {
  it("Rect.square has no `self`; squareSide calls it", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(ADMITTED, "Rect.square")?.status).toBe("extracted")
    expect(fn(ADMITTED, "Rect.square")?.params.map((p) => p.name)).toEqual(["side"])
    expect(callees(fn(ADMITTED, "Rect.square")?.body)).toEqual([`v:${ADMITTED}#Rect.constructor`])
    expect(outcome(ADMITTED, "squareSide")?.status).toBe("extracted")
    expect(callees(fn(ADMITTED, "squareSide")?.body)).toEqual([`v:${ADMITTED}#Rect.square`])
  })

  it("`this` in a static method is the class: refused TSL-E211, located; a nested `function`'s own `this` too", { timeout: 60000 }, async () => {
    const { outcome, at } = await fixture()
    expect(outcome(REFUSALS, "StaticThis.make")).toMatchObject({ status: "refused", codes: ["TSL-E211"] })
    expect(at("TSL-E211", REFUSALS, lineOf(REFUSALS, "return this.name.length"))[0]?.message).toContain("`this` in a static method of class StaticThis is the class itself")
    expect(outcome(REFUSALS, "NestedFunction.m")).toMatchObject({ status: "refused", codes: ["TSL-E211"] })
    expect(at("TSL-E211", REFUSALS, lineOf(REFUSALS, "return this.x"))).toHaveLength(1)
  })
})

describe("every member kind the record cannot hold is refused TSL-E121, naming the kind (T-P6-09)", () => {
  const cases = [
    { cls: "WithSetter", text: "set y(", detail: "member is a set accessor" },
    { cls: "WithStaticBlock", text: "static {", detail: "member is a static block" },
    { cls: "WithIndex", text: "[key: string]", detail: "member is an index signature" },
    { cls: "WithMutable", text: "count = 0", detail: "member is a mutable field (count)" },
    { cls: "WithStaticField", text: "static readonly zero", detail: "member is a static field" },
    { cls: "WithParameterProperty", text: "constructor(readonly x", detail: "member is a constructor with a parameter property" },
  ] as const
  for (const { cls, text, detail } of cases) {
    it(`${cls}: ${detail}, located at the member; its type TSL-E107 naming it`, { timeout: 60000 }, async () => {
      const { outcome, at } = await fixture()
      expect(outcome(REFUSALS, cls)).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
      const [refusal] = at("TSL-E121", REFUSALS, lineOf(REFUSALS, text))
      expect(refusal?.message).toContain(`class ${cls} ${detail}`)
      expect(at("TSL-E107", REFUSALS, lineOf(REFUSALS, `export class ${cls}`))[0]?.message).toContain(`class ${cls}: TSL-E121 ${detail}`)
    })
  }
})

describe("a constructor outside the rules is refused alone, located; the class stands, and `new` is refused with it (T-P6-09)", () => {
  const cases = [
    { cls: "ReadsThis", detail: "reads `this` in the value of b" },
    { cls: "Twice", detail: "assigns the field a twice" },
    { cls: "Branch", detail: "uses `this` outside a top-level `this.<field> = <value>` statement" },
    { cls: "Missing", detail: "does not assign the field b" },
    { cls: "Escapes", detail: "reads `this` in the value of f" },
  ] as const
  for (const { cls, detail } of cases) {
    it(`${cls}: ${detail}`, { timeout: 60000 }, async () => {
      const { outcome, program } = await fixture()
      expect(outcome(REFUSALS, cls)?.status).toBe("extracted")
      expect(outcome(REFUSALS, `${cls}.constructor`)).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
      const refusal = program.diagnostics.find((d) => d.code === "TSL-E121" && d.span?.file === REFUSALS && d.message.includes(`class ${cls} constructor ${detail}`))
      expect(refusal, cls).toBeDefined()
      // Located inside the class: at or after its declaration line.
      expect(refusal!.span.line).toBeGreaterThan(lineOf(REFUSALS, `export class ${cls}`))
    })
  }

  it("`new` of a class whose constructor is refused is refused TSL-E217; of a class without a constructor function TSL-E205", { timeout: 60000 }, async () => {
    const { outcome, at } = await fixture()
    expect(outcome(REFUSALS, "readsThis")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    expect(outcome(REFUSALS, "noCtor")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(at("TSL-E205", REFUSALS, lineOf(REFUSALS, "return new NoCtor().x"))[0]?.message).toContain("class NoCtor has no constructor and its field x has no initialiser")
    // A class with no constructor function puts none in the program.
    expect(outcome(REFUSALS, "NoCtor.constructor")).toBeUndefined()
  })

  it("`new` of a class imported from another module is the call of its constructor function: its type is its record there (T-P6-47)", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(REFUSALS, "importedRect")?.status).toBe("extracted")
    const body = JSON.stringify(fn(REFUSALS, "importedRect")?.body)
    expect(body).toContain(`"k":"call","callee":"v:${ADMITTED}#Rect.constructor"`)
    expect(body).toContain(`"type":{"k":"ref","decl":"t:${ADMITTED}#Rect"}`)
  })
})

describe("where class fields are not defined, the fields' definitions must follow their declaration order (T-P6-09)", () => {
  it("OutOfOrder and InitialisedLast are refused at the constructor; InOrder is admitted", { timeout: 60000 }, async () => {
    const { program, outcomes } = await noDefine()
    const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${NO_DEFINE}#${name}`)
    expect(outcome("OutOfOrder.constructor")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(outcome("InitialisedLast.constructor")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(outcome("InOrder.constructor")?.status).toBe("extracted")
    const messages = program.diagnostics.filter((d) => d.code === "TSL-E121" && d.span?.file === NO_DEFINE).map((d) => d.message)
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining("class OutOfOrder constructor defines its fields in the order b, a, not their declaration order a, b"),
        expect.stringContaining("class InitialisedLast constructor defines its fields in the order kind, w, not their declaration order w, kind"),
      ]),
    )
  })

  it("where they are defined (ES2022), the same out-of-order constructor is admitted: every key is defined in declaration order first", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome(REFUSALS, "OutOfOrder.constructor")?.status).toBe("extracted")
  })
})

describe("the remaining guards of the shape, the constructor, `new`, static calls and accessor reads (T-P6-09)", () => {
  it("a derived class's constructor refuses the class TSL-E121 (`super` is not modelled); a derived class without one has no constructor function", { timeout: 60000 }, async () => {
    const { outcome, at } = await fixture()
    expect(outcome(REFUSALS, "Base0.constructor")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "Derived0")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(at("TSL-E121", REFUSALS, lineAfter(REFUSALS, "export class Derived0", "constructor("))[0]?.message).toContain("class Derived0 member is a constructor of a derived class")
    expect(outcome(REFUSALS, "Derived1")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "Derived1.constructor")).toBeUndefined()
    // Even with every field initialised: its construction runs its base's through the implicit `super`.
    expect(outcome(REFUSALS, "InitBase.constructor")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "InitDerived")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "InitDerived.constructor")).toBeUndefined()
    expect(outcome(REFUSALS, "newDerived")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(at("TSL-E205", REFUSALS, lineOf(REFUSALS, "return new Derived1(a).b"))[0]?.message).toContain("Derived1 extends a program class")
  })

  it("a static method whose function would share an instance member's name, and an overloaded constructor, refuse the class TSL-E121", { timeout: 60000 }, async () => {
    const { outcome, at } = await fixture()
    expect(outcome(REFUSALS, "StaticClash")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(at("TSL-E121", REFUSALS, lineOf(REFUSALS, "static x(): number"))[0]?.message).toContain("has a static method x whose function `StaticClash.x` would share its name with an instance member's")
    expect(outcome(REFUSALS, "OverloadedCtor")).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
    expect(at("TSL-E121", REFUSALS, lineAfter(REFUSALS, "export class OverloadedCtor", "constructor("))[0]?.message).toContain("member is a constructor with overload signatures")
  })

  it("`new` of a constructor with a rest parameter, and a call of a static method with one, are refused (their arguments are not packed)", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome(REFUSALS, "RestCtor.constructor")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "restCtor")).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
    expect(outcome(REFUSALS, "RestStatic.count")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "restStatic")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })

  const constructors = [
    { cls: "Returns", detail: "returns" },
    { cls: "AssignsMethod", detail: "assigns m, which is not a readonly field of the class" },
    { cls: "WithOptional", detail: "cannot build the optional field a" },
    { cls: "WithDeclare", detail: "cannot build the `declare` field a" },
    { cls: "InitThis", detail: "reads `this` in the initialiser of b" },
  ] as const
  for (const { cls, detail } of constructors) {
    it(`${cls}: the constructor is refused TSL-E121 (${detail}); the class stands`, { timeout: 60000 }, async () => {
      const { outcome, program } = await fixture()
      expect(outcome(REFUSALS, cls)?.status).toBe("extracted")
      expect(outcome(REFUSALS, `${cls}.constructor`)).toMatchObject({ status: "refused", codes: ["TSL-E121"] })
      expect(program.diagnostics.some((d) => d.code === "TSL-E121" && d.span?.file === REFUSALS && d.message.includes(`class ${cls} constructor ${detail}`)), cls).toBe(true)
    })
  }

  it("a static call through the class's own name is the module function; through another value of the class it is not", { timeout: 60000 }, async () => {
    const { outcome, fn, at } = await fixture()
    expect(outcome(REFUSALS, "viaName")?.status).toBe("extracted")
    expect(callees(fn(REFUSALS, "viaName")?.body)).toEqual([`v:${REFUSALS}#Maker.one`])
    expect(outcome(REFUSALS, "viaAlias")?.status).toBe("refused")
    // A parameter holding the class may be a subclass overriding the static: its call is unresolved, located.
    expect(outcome(REFUSALS, "viaParameter")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(at("TSL-E213", REFUSALS, lineOf(REFUSALS, "return k.one()"))).toHaveLength(1)
  })

  it("an accessor read through an optional chain, a `let`, or a static method's result is refused TSL-E310: none is a fresh instance", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    for (const name of ["areaOptional", "areaLet", "areaStatic"]) expect(outcome(REFUSALS, name), name).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
  })

  it("a field is judged by its modifiers: `public readonly` and `private readonly` are readonly fields of the record", { timeout: 60000 }, async () => {
    const { program, outcome } = await fixture()
    expect(outcome(REFUSALS, "Visible")?.status).toBe("extracted")
    const record = program.modules.find((m) => m.path === REFUSALS)?.types.find((t) => t.id === `t:${REFUSALS}#Visible`)
    expect(record?.k === "record" ? record.fields.map((f) => f.name) : record).toEqual(["a", "b"])
    expect(outcome(REFUSALS, "visibleSum")?.status).toBe("extracted")
  })

  it("a `return` inside a nested function of the constructor is that function's: the constructor is admitted", { timeout: 60000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome(REFUSALS, "Totals.constructor")?.status).toBe("extracted")
    expect(outcome(REFUSALS, "totalOf")?.status).toBe("extracted")
  })
})

describe("a derived class inherits its base's get accessors like its methods (T-P6-09)", () => {
  it("Tripler.dbl is the base's accessor over Tripler's record, Tripler.tri its own override, and `this.key` in Tripler calls Tripler's", { timeout: 60000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["Doubler", "Doubler.dbl", "Doubler.tri", "Tripler", "Tripler.dbl", "Tripler.tri", "Tripler.sum"]) expect(outcome(INHERITED, name)?.status, name).toBe("extracted")
    const self = (name: string) => fn(INHERITED, name)?.params.map((p) => [p.name, p.type])
    expect(self("Tripler.dbl")).toEqual([["self", ref(INHERITED, "Tripler")]])
    expect(self("Tripler.tri")).toEqual([["self", ref(INHERITED, "Tripler")]])
    // The inherited accessor has the base's body (it reads `a`, at the base's span); the override reads `b`.
    const reads = (name: string) => {
      const found: string[] = []
      const walk = (value: unknown): void => {
        if (Array.isArray(value)) value.forEach(walk)
        else if (value !== null && typeof value === "object") {
          const node = value as { k?: string; name?: string }
          if (node.k === "field" && typeof node.name === "string") found.push(node.name)
          Object.values(value).forEach(walk)
        }
      }
      walk(fn(INHERITED, name)?.body)
      return found
    }
    expect(reads("Tripler.dbl")).toEqual(["a"])
    expect(fn(INHERITED, "Tripler.dbl")?.body).toEqual(JSON.parse(JSON.stringify(fn(INHERITED, "Doubler.dbl")?.body).replaceAll(`t:${INHERITED}#Doubler`, `t:${INHERITED}#Tripler`)))
    expect(reads("Tripler.tri")).toEqual(["b"])
    expect(callees(fn(INHERITED, "Tripler.sum")?.body)).toEqual([`v:${INHERITED}#Tripler.dbl`, `v:${INHERITED}#Tripler.tri`])
  })
})

/* A static method declared in a class outside the program's source files (a package's declaration file), reached through
 * the name of a program class that extends it: not the module function of a class of the program (there is none to call),
 * so the call is lowered as the package's own member. The package lives under a temporary `node_modules` (ignored by git). */
const tempDirs: string[] = []
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

describe("a static call whose method is declared outside the program is not a program function (T-P6-09)", () => {
  it("`Sub.twice(n)`, `twice` inherited from a package class: the package external, never `v:node_modules/…#Base.twice`", { timeout: 60000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-static-external-"))
    tempDirs.push(dir)
    const pkg = join(dir, "node_modules/tsl-base")
    mkdirSync(pkg, { recursive: true })
    writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "tsl-base", version: "1.0.0", types: "index.d.ts" }))
    writeFileSync(join(pkg, "index.d.ts"), "export declare class Base {\n  static twice(n: number): number\n}\n")
    writeFileSync(join(dir, "input.ts"), [
      'import { Base } from "tsl-base"',
      "export class Sub extends Base {}",
      "export function viaSub(n: number): number {",
      "  return Sub.twice(n)",
      "}",
      "",
    ].join("\n"))
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }, files: ["input.ts"] }))
    const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, reportOwnershipOnly: true }) // the lowered call: extraction refuses it (T-P6-89)
    expect(outcomes.find((o) => o.decl === "v:input.ts#viaSub")?.status).toBe("extracted")
    const viaSub = program.modules.find((m) => m.path === "input.ts")?.functions.find((f) => f.name === "viaSub")
    expect(callees(viaSub?.body)).toEqual([])
    expect(JSON.stringify(viaSub?.body)).toContain(`"k":"extCall","ext":"x:tsl-base/`)
    expect(JSON.stringify(program)).not.toContain("node_modules")
  })
})

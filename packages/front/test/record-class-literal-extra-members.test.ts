import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-62: an object literal at the type of an admitted record class (T-P6-05, T-P6-09) whose own property is a member of
 * the class that is not a field of its record (a get accessor, a method) is refused TSL-E214, located at that property:
 * the class type declares the member, so TypeScript's excess-property check does not fire, and the record of the class
 * would drop an own property JavaScript keeps (the DRT saw it on `literalRect`, packages/cli/test/drt-class-member-kinds.test.ts).
 * A literal whose own properties are exactly the record's fields is still the record. A literal at an interface or alias
 * record type is unaffected: there TypeScript's excess-property check refuses the program first. */

const REPO = resolve(import.meta.dirname, "../../..")
const ADMITTED = "packages/front/test/fixtures/class-member-kinds/admitted.ts"

/** A record class of another module (T-P6-47): its type reaches the literal through an import. */
const OTHER = `export class Box {
  readonly v: number
  constructor(v: number) {
    this.v = v
  }
  get twice(): number {
    return this.v * 2
  }
}
`

const SRC = `import { Box } from "./other.ts"
export function imported(): Box {
  return { v: 1, twice: 2 }
}
export class Rect {
  readonly w: number
  readonly h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
  }
  get area(): number {
    return this.w * this.h
  }
  scaled(k: number): number {
    return this.w * k
  }
}
export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export interface IPt {
  readonly x: number
  readonly y: number
}
export function take(r: Rect): number {
  return r.w
}
export function returned(): Rect {
  return { w: 1, h: 2, area: 7, scaled: () => 0 }
}
export function methodFirst(): Rect {
  return { w: 1, h: 2, scaled: (k: number) => k, area: 7 }
}
export function annotated(): number {
  const r: Rect = { w: 1, h: 2, area: 7, scaled: () => 0 }
  return r.w
}
export function optional(b: boolean): Rect | undefined {
  return b ? { w: 1, h: 2, area: 7, scaled: () => 0 } : undefined
}
export function element(): readonly Rect[] {
  return [{ w: 1, h: 2, area: 7, scaled: () => 0 }]
}
export function argument(): number {
  return take({ w: 1, h: 2, area: 7, scaled: () => 0 })
}
export function nested(): { readonly r: Rect } {
  return { r: { w: 1, h: 2, area: 7, scaled: () => 0 } }
}
export function spread(r: Rect): Rect {
  return { ...r, area: 1, scaled: () => 0 }
}
export async function awaited(): Promise<Rect> {
  return { w: 1, h: 2, area: 7, scaled: () => 0 }
}
export function conditionalSpread(b: boolean): Rect {
  return { w: 1, h: 2, ...(b ? { area: 1, scaled: () => 0 } : { area: 2, scaled: () => 1 }) }
}
export function exact(x: number): Pt {
  return { x, y: 2 }
}
export class TagA {
  readonly tag = "a"
  readonly v: number = 0
  get twice(): number {
    return this.v * 2
  }
}
export class TagB {
  readonly tag = "b"
  readonly w: number = 0
}
export function eitherTag(w: number): TagA | TagB {
  return { tag: "b", w }
}
export class TagC {
  readonly tag = "c"
  readonly u: number = 0
  get half(): number {
    return this.u / 2
  }
}
export function secondPart(u: number): TagA | TagC {
  return { tag: "c", u, half: 0 }
}
export function shorthand(): Rect {
  const area = 7
  const scaled = (k: number): number => k
  return { w: 1, h: 2, area, scaled }
}
export function spreadFirst(area: { readonly area: number }): Rect {
  return { w: 1, h: 2, ...area, area: 3, scaled: () => 0 }
}
export function early(): number {
  return later({ q: 1 })
}
export function later(x: { readonly q: number; readonly r?: number } | undefined): number {
  return x === undefined ? 0 : x.q
}
export function earlyBoth(): number {
  return laterBoth({ s: 1 })
}
export function laterBoth(x: ({ readonly s: number } & { readonly t?: number }) | undefined): number {
  return x === undefined ? 0 : x.s
}
export class Base {
  readonly a: number = 0
  get dbl(): number {
    return this.a * 2
  }
}
export class Derived extends Base {
  readonly b: number = 0
}
export function inheritedMember(): Derived {
  return { a: 1, b: 2, dbl: 4 }
}
export function computed(): Rect {
  return { w: 1, h: 2, ["area"]: 7, ["scaled"]: () => 0 }
}
export function iface(x: number): IPt {
  return { x, y: 2 }
}
export class Opt {
  readonly a: number = 0
  m?(): number
}
export function condElse(b: boolean): Opt {
  return { a: 1, ...(b ? {} : { m: () => 2 }) }
}
export function condThen(b: boolean): Opt {
  return { a: 1, ...(b ? { m: () => 2 } : {}) }
}
export interface Wide {
  readonly w: number
  readonly area: number
}
export function unionOther(): Rect | Wide {
  return { w: 1, area: 2 }
}
export class TagD {
  readonly tag = "d"
  readonly v: number = 0
  twice(): number {
    return this.v * 2
  }
}
export function eitherTagged(w: number): TagD | TagB {
  return { tag: "b", w }
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

function project(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-class-literal-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), source)
  writeFileSync(join(dir, "other.ts"), OTHER)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...FLAGS, allowImportingTsExtensions: true }, files: ["input.ts", "other.ts"] }))
  return dir
}

const extraction = memoInTests(async () => {
  const dir = project(SRC)
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

async function fixture() {
  const { program, outcomes } = await extraction()
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:input.ts#${name}`)
  const fn = (name: string) => (program.modules.find((m) => m.path === "input.ts") as TsirModule).functions.find((f) => f.name === name)
  const e214 = program.diagnostics.filter((d) => d.code === "TSL-E214" && d.span?.file === "input.ts")
  return { outcome, fn, e214 }
}

/** The 1-based line and column of the `nth` (0-based) occurrence of `text` after the line containing `anchor`. */
function siteOf(source: string, anchor: string, text: string): { readonly line: number; readonly column: number } {
  const lines = source.split("\n")
  const start = lines.findIndex((line) => line.includes(anchor))
  for (let i = start; i >= 0 && i < lines.length; i++) {
    const column = lines[i]!.indexOf(text)
    if (column >= 0) return { line: i + 1, column: column + 1 }
  }
  throw new Error(`no ${text} after ${anchor}`)
}

describe("a literal of a record class type with an own member that is not a field is refused TSL-E214, located (T-P6-62)", () => {
  it("literalRect of the class-member-kinds fixture is refused at its `area`", { timeout: 120000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${REPO}/packages/front/test/fixtures/class-member-kinds/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.find((o) => o.decl === `v:${ADMITTED}#literalRect`)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    const source = readFileSync(join(REPO, ADMITTED), "utf8")
    const at = siteOf(source, "export function literalRect", "area: 7")
    const refusal = program.diagnostics.find((d) => d.code === "TSL-E214" && d.span?.file === ADMITTED && d.span.line === at.line)
    expect(refusal?.span?.column).toBe(at.column)
    expect(refusal?.message).toContain("object literal of class type Rect with its own property `area`, a get accessor of the class")
    expect(refusal?.message).toContain("the record of Rect holds only its readonly fields (w, h, kind)")
    // A literal with exactly the record's fields is admitted, the record of the class.
    expect(outcomes.find((o) => o.decl === `v:${ADMITTED}#literalInit`)?.status).toBe("extracted")
    const literalInit = (program.modules.find((m) => m.path === ADMITTED) as TsirModule).functions.find((f) => f.name === "literalInit")
    expect(literalInit?.body).toMatchObject([{ k: "return", value: { k: "object", decl: `t:${ADMITTED}#Init`, type: { k: "ref", decl: `t:${ADMITTED}#Init` } } }])
  })

  it("at every contextual position: a return, an annotation, an option, an array element, an argument, a field, a spread, an async result, a conditional spread of literals", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    const refusedInSourceOrder = ["imported", "returned", "methodFirst", "annotated", "optional", "element", "argument", "nested", "spread", "awaited", "conditionalSpread", "secondPart", "shorthand", "spreadFirst", "inheritedMember", "computed", "condElse", "condThen", "unionOther"]
    for (const name of refusedInSourceOrder) expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    // Each refusal sits at the first own property that is a member of the class and not a field, in source order.
    const sites = [
      // A class of another module, through an import.
      siteOf(SRC, "function imported", "twice: 2"),
      siteOf(SRC, "function returned", "area: 7"),
      siteOf(SRC, "function methodFirst", "scaled: (k"),
      siteOf(SRC, "function annotated", "area: 7"),
      siteOf(SRC, "function optional", "area: 7"),
      siteOf(SRC, "function element", "area: 7"),
      siteOf(SRC, "function argument", "area: 7"),
      siteOf(SRC, "function nested", "area: 7"),
      siteOf(SRC, "function spread", "area: 1"),
      siteOf(SRC, "function awaited", "area: 7"),
      // A key of a spread literal has no property of the outer literal: the refusal sits at the literal.
      siteOf(SRC, "function conditionalSpread", "{ w: 1"),
      // A union of record classes: the class whose member the literal gives, whichever part it is.
      siteOf(SRC, "function secondPart", "half: 0"),
      // A shorthand property is located like any other; a computed name has no static key, so the refusal sits at the literal.
      siteOf(SRC, "return { w: 1, h: 2, area, scaled }", "area"),
      // A spread of a value named like the key is not the property.
      siteOf(SRC, "function spreadFirst", "area: 3"),
      // A member the class inherits from a record class it extends.
      siteOf(SRC, "function inheritedMember", "dbl: 4"),
      siteOf(SRC, "function computed", "{ w: 1"),
      // An optional method given by one branch of a conditional spread only: each branch's keys are read, the else
      // branch's (`condElse`) as well as the then branch's (`condThen`); the refusal sits at the literal.
      siteOf(SRC, "function condElse", "{ a: 1"),
      siteOf(SRC, "function condThen", "{ a: 1"),
      // Accepted over-refusal (completeness only, sound): every class part of the contextual type judges the keys, so a
      // literal of the non-class part `Wide`, whose field `area` is the getter `area` of `Rect`, is refused by `Rect`.
      siteOf(SRC, "function unionOther", "area: 2"),
    ]
    expect(e214.map((d) => ({ line: d.span?.line, column: d.span?.column }))).toEqual(sites)
    const messageAt = (name: string) => e214[refusedInSourceOrder.indexOf(name)]?.message
    expect(messageAt("imported")).toContain("object literal of class type Box with its own property `twice`, a get accessor of the class: the record of Box holds only its readonly fields (v)")
    expect(messageAt("methodFirst")).toContain("own property `scaled`, a member that is not a field (a method) of the class")
    expect(messageAt("secondPart")).toContain("object literal of class type TagC with its own property `half`, a get accessor of the class")
    expect(messageAt("inheritedMember")).toContain("object literal of class type Derived with its own property `dbl`, a get accessor of the class")
    for (const name of ["condElse", "condThen"]) expect(messageAt(name), name).toContain("object literal of class type Opt with its own property `m`, a member that is not a field (a method) of the class")
    expect(messageAt("unionOther")).toContain("object literal of class type Rect with its own property `area`, a get accessor of the class")
    for (const name of refusedInSourceOrder.filter((n) => !["imported", "secondPart", "inheritedMember", "condElse", "condThen"].includes(n))) expect(messageAt(name), name).toContain("build the value with `new Rect(…)`")
  })

  it("a literal with exactly the record's fields, a literal of another union part and an interface literal are admitted", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["exact", "eitherTagged", "iface", "take"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
    // A getter of the other part of the union is no field of its variant (T-P6-811).
    expect(outcome("eitherTag")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
    expect(fn("exact")?.body).toMatchObject([{ k: "return", value: { k: "object", fields: [{ name: "x" }, { name: "y" }] } }])
  })

  it("only a class part of the contextual type is mapped: a synthesized record's site stays where the program names it", { timeout: 120000 }, async () => {
    const { program } = await extraction()
    const module = program.modules.find((m) => m.path === "input.ts") as TsirModule
    const qr = module.types.find((t) => t.k === "record" && t.fields.map((f) => f.name).join() === "q,r")
    expect(qr?.span?.line).toBe(siteOf(SRC, "export function later", "{ readonly q").line)
    // A part without a symbol (an intersection) is no class either.
    const st = module.types.find((t) => t.k === "record" && t.fields.map((f) => f.name).join() === "s,t")
    expect(st?.span?.line).toBe(siteOf(SRC, "export function laterBoth", "{ readonly s").line)
  })

  it("at an interface or a class type, a key the type does not declare is TypeScript's excess-property error, before the front end", { timeout: 120000 }, async () => {
    for (const body of ["export interface IPt { readonly x: number }\nexport function f(): IPt { return { x: 1, z: 2 } }\n", "export class C { readonly x: number = 0 }\nexport function f(): C { return { x: 1, z: 2 } }\n"]) {
      const dir = project(body)
      await expect(extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir }), body).rejects.toThrow(/TS2353|Object literal may only specify known properties/)
    }
  })
})

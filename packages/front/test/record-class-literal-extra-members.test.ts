import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/* T-P6-62: an object literal at the type of an admitted record class (T-P6-05, T-P6-09) whose own property is a member of
 * the class that is not a field of its record (a get accessor, a method) is refused TSL-E214, located at that property:
 * the class type declares the member, so TypeScript's excess-property check does not fire, and the record of the class
 * would drop an own property JavaScript keeps (the DRT saw it on `literalRect`, packages/cli/test/drt-class-member-kinds.test.ts).
 * A literal whose own properties are exactly the record's fields is still the record. A literal at an interface or alias
 * record type is unaffected: there TypeScript's excess-property check refuses the program first. */

const REPO = resolve(import.meta.dirname, "../../..")
const ADMITTED = "packages/front/test/fixtures/class-member-kinds/admitted.ts"

const SRC = `export class Rect {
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
export function iface(x: number): IPt {
  return { x, y: 2 }
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

function project(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-class-literal-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), source)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: FLAGS, files: ["input.ts"] }))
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

  it("at every contextual position: a return, an annotation, an option, an array element, an argument, a field, a spread, an async result", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    const refused = ["returned", "methodFirst", "annotated", "optional", "element", "argument", "nested", "spread", "awaited"]
    for (const name of refused) expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    // Each refusal sits at the first own property that is a member of Rect and not a field, in source order.
    const sites = [
      siteOf(SRC, "function returned", "area: 7"),
      siteOf(SRC, "function methodFirst", "scaled: (k"),
      siteOf(SRC, "function annotated", "area: 7"),
      siteOf(SRC, "function optional", "area: 7"),
      siteOf(SRC, "function element", "area: 7"),
      siteOf(SRC, "function argument", "area: 7"),
      siteOf(SRC, "function nested", "area: 7"),
      siteOf(SRC, "function spread", "area: 1"),
      siteOf(SRC, "function awaited", "area: 7"),
    ]
    expect(e214.map((d) => ({ line: d.span?.line, column: d.span?.column }))).toEqual(sites)
    expect(e214[1]?.message).toContain("own property `scaled`, a member that is not a field (a method) of the class")
    for (const d of e214) expect(d.message).toContain("build the value with `new Rect(…)`")
  })

  it("a literal with exactly the record's fields, a literal of another union part and an interface literal are admitted", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    for (const name of ["exact", "eitherTag", "iface", "take"]) expect(outcome(name), name).toMatchObject({ status: "extracted" })
    expect(fn("exact")?.body).toMatchObject([{ k: "return", value: { k: "object", fields: [{ name: "x" }, { name: "y" }] } }])
  })

  it("at an interface or a class type, a key the type does not declare is TypeScript's excess-property error, before the front end", { timeout: 120000 }, async () => {
    for (const body of ["export interface IPt { readonly x: number }\nexport function f(): IPt { return { x: 1, z: 2 } }\n", "export class C { readonly x: number = 0 }\nexport function f(): C { return { x: 1, z: 2 } }\n"]) {
      const dir = project(body)
      await expect(extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir }), body).rejects.toThrow(/TS2353|Object literal may only specify known properties/)
    }
  })
})

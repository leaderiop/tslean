import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { extractProgram } from "../../front/src/extract.ts"
import { translate } from "../src/index.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { TYPE_TREE_LIMIT, typeTree } from "../src/large-types.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-448: Lean's compiler writes the arguments of a parameterised type out, so a type that many paths lead through is refused by name, and
 * the rest of the program is emitted. */
const dir = mkdtempSync(join(tmpdir(), "tslean-large-types-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
afterEach(() => {
  typeTree.limit = TYPE_TREE_LIMIT
})

const pairs = (levels: number, at: (i: number) => string = (i) => `readonly [T${i + 1}, T${i + 1}]`): string =>
  Array.from({ length: levels }, (_, i) => `export type T${i} = ${at(i)}\n`).join("") + `export type T${levels} = number\n`

async function translated(text: string) {
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  const translation = translate(program.modules)
  const outcomes = Object.fromEntries([...translation.declarations].map(([id, outcome]) => [id.slice(id.indexOf("#") + 1), outcome.status === "refused" ? `${outcome.code} ${outcome.detail}` : outcome.status]))
  return { outcomes, translation, modules: program.modules }
}

describe("a type over the limit", () => {
  const REST = "export function rest(n: number): number { return n + 1 }\n"

  it("is refused where a function has it, by its place and its size", async () => {
    const { outcomes } = await translated(`${pairs(30)}export function first(x: T0): T1 { return x[0] }\nexport function made(n: T1): T2 { return n[1] }\n${REST}`)
    expect(outcomes["first"]).toMatch(/^TSL-E500 has the parameter `x` of the type `readonly \[readonly \[readonly \[…, …\], .*\]`, which Lean's compiler writes out in about 2 · 10\^9 parts, over the limit of .*: declare one level of it as an interface with two fields.*T-P6-450/)
    expect(outcomes["made"]).toMatch(/^TSL-E500 has the parameter `n` of the type /)
    expect(outcomes["rest"]).toBe("emitted")
  })

  it("is refused at a record that holds it, and at all that holds the record", async () => {
    const { outcomes, translation } = await translated(`${pairs(30)}export interface Held { readonly cells: T0; readonly n: number }\nexport interface Outer { readonly held: Held }\nexport function count(h: Held): number { return h.n }\nexport function outer(o: Outer): number { return o.held.n }\n${REST}`)
    expect(outcomes["Held"]).toMatch(/^TSL-E500 type Held has the field `cells` of the type /)
    expect(outcomes["Outer"]).toMatch(/^TSL-E500 type Outer holds `Held`, which has the field `cells` of the type /)
    expect(outcomes["count"]).toMatch(/^TSL-E500 uses `Held`, which has no Lean type: /)
    expect(outcomes["outer"]).toMatch(/^TSL-E500 uses `(Held|Outer)`, which has no Lean type: /)
    expect(outcomes["rest"]).toBe("emitted")
    expect(Object.values(translation.files).join("\n")).not.toContain("Tuple_2_")
    // Nor a codec, which would build a value of a type nothing is known of.
    const text = Object.values(translation.files).join("\n")
    for (const name of ["Held", "Outer"]) expect(text).toContain(`-- no codec for ${name}: Lean has no type for it`)
    expect(text).not.toMatch(/(?:enc|dec)_Record_/)
  })

  it("is not refused where nothing but its alias has it: Lean does not compile that", async () => {
    const { outcomes } = await translated(`${pairs(30)}${REST}`)
    expect(Object.values(outcomes).filter((outcome) => outcome.startsWith("TSL-"))).toEqual([])
    expect(outcomes["rest"]).toBe("emitted")
  })

  it("counts what is written out: every path through pairs, lists and functions, and a record once", async () => {
    typeTree.limit = 40
    const body = "export function f(x: T0): T0 { return x }\n"
    // As `A × A × A`: 2 + 3 · (2 + 3 · (2 + 3)) parts.
    expect((await translated(pairs(3, (i) => `readonly [T${i + 1}, T${i + 1}, T${i + 1}]`) + body)).outcomes["f"]).toMatch(/in 53 parts/)
    // A chain of n pairs has 2^(n + 1) - 1 parts.
    expect((await translated(pairs(4) + body)).outcomes["f"]).toBe("emitted")
    expect((await translated(pairs(5) + body)).outcomes["f"]).toMatch(/in 63 parts, over the limit of 40/)
    expect((await translated(pairs(4, (i) => `readonly (readonly [T${i + 1}, T${i + 1}])[]`) + body)).outcomes["f"]).toMatch(/in 46 parts/)
    expect((await translated("export interface P { readonly a: T3; readonly b: T3 }\n" + pairs(6, (i) => (i === 2 ? "P" : `readonly [T${i + 1}, T${i + 1}]`)) + body)).outcomes["f"]).toBe("emitted")
  })

  it("Lean builds a program just below the limit, and one with the interface that the refusal asks for", async () => {
    // 12 levels of triples: 1,062,881 parts, the largest that was measured to build.
    const below = await translated(`${pairs(12, (i) => `readonly [T${i + 1}, T${i + 1}, T${i + 1}]`)}export function first(x: T0): T1 { return x[0] }\n`)
    expect(below.outcomes["first"]).toBe("emitted")
    const helped = await translated(`export interface P { readonly a: T11; readonly b: T11 }\nexport interface Q { readonly a: T21; readonly b: T21 }\n${pairs(30, (i) => (i === 10 ? "P" : i === 20 ? "Q" : `readonly [T${i + 1}, T${i + 1}]`))}export function first(x: T0): T1 { return x[0] }\nexport function deep(x: T10): T11 { return x.a }\n`)
    expect(helped.outcomes).toMatchObject({ first: "emitted", deep: "emitted" })
    for (const { modules } of [below, helped]) {
      const outcome = await lean([HEADER(modules), ...moduleText(modules[0]!), `#check ${namespacePrefix("a.ts", DEFAULT_LEAN_ROOT)}.first`].join("\n"), { name: "LargeTypes" })
      expect({ status: outcome.status, errors: outcome.output.split("\n").filter((line) => line.includes("error")) }).toEqual({ status: 0, errors: [] })
    }
  }, 600_000)
})

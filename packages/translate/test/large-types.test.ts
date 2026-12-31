import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { declarationsAt, translate } from "../src/index.ts"
import type { Translation } from "../src/index.ts"
import { TYPE_TREE_LIMIT, typeTree } from "../src/large-types.ts"
import { lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-448: Lean's compiler writes the arguments of a parameterised type out, so a type that many paths lead through is refused by name, and
 * the rest of the program is emitted. */
const dir = mkdtempSync(join(tmpdir(), "tslean-large-types-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
afterEach(() => {
  typeTree.limit = TYPE_TREE_LIMIT
})

const pairs = (levels: number, at: (i: number) => string = (i) => `readonly [T${i + 1}, T${i + 1}]`): string =>
  Array.from({ length: levels }, (_, i) => `export type T${i} = ${at(i)}\n`).join("") + `export type T${levels} = number\n`

async function translated(text: string, gaveUp: ReadonlyMap<string, string> = new Map()) {
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const translation = translate(program.modules, { gaveUp })
  const outcomes = Object.fromEntries([...translation.declarations].map(([id, outcome]) => [id.slice(id.indexOf("#") + 1), outcome.status === "refused" ? `${outcome.code} ${outcome.detail}` : outcome.status]))
  return { outcomes, translation }
}

describe("a type over the limit", () => {
  const REST = "export function rest(n: number): number { return n + 1 }\n"

  it("is refused where a function has it, by its place and its size", async () => {
    const { outcomes } = await translated(`${pairs(30)}export function first(x: T0): T1 { return x[0] }\nexport function made(n: T1): T2 { return n[1] }\n${REST}`)
    expect(outcomes["first"]).toMatch(/^TSL-E500 has the parameter `x` of the type `readonly \[readonly \[readonly \[…, …\], .*\]`, which Lean's compiler writes out in about 2 · 10\^9 parts, more than the 8388606 that it is asked for, since each further one takes memory: declare one level of it as an interface with two fields.*T-P6-450/)
    expect(outcomes["made"]).toMatch(/^TSL-E500 has the parameter `n` of the type /)
    expect(outcomes["rest"]).toBe("emitted")
  })

  it("a type of a library is named as the program names it (T-P6-672)", async () => {
    const { program } = await recorded(join(import.meta.dirname, "fixtures/shared-types/library/tsconfig.json"))
    typeTree.limit = 1_000
    const said = (name: string): string => {
      const outcome = [...translate(program.modules).declarations].find(([id]) => id.endsWith(`#${name}`))![1]
      return outcome.status === "refused" ? `${outcome.code} ${outcome.detail}` : outcome.status
    }
    expect(said("sameResult")).toMatch(/^TSL-E500 has the parameter `r` of the type `Result<Result<Result<…, …>, Result<…, …>>, .*>`, which Lean's compiler writes out in \d+ parts, more than the 1000 .*: declare one level of it as an interface that has it in a field, /)
    expect(said("sameEffect")).toMatch(/ of the type `Effect<Effect<Effect<…, …, never>, Effect<…, …, never>, never>, .*, never>`, /)
    expect(said("smallResult")).toBe("emitted")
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
    expect((await translated(pairs(5) + body)).outcomes["f"]).toMatch(/in 63 parts, more than the 40 /)
    expect((await translated(pairs(4, (i) => `readonly (readonly [T${i + 1}, T${i + 1}])[]`) + body)).outcomes["f"]).toMatch(/in 46 parts/)
    expect((await translated("export interface P { readonly a: T3; readonly b: T3 }\n" + pairs(6, (i) => (i === 2 ? "P" : `readonly [T${i + 1}, T${i + 1}]`)) + body)).outcomes["f"]).toBe("emitted")
  })

  it("Lean builds a program with the interface that the refusal asks for", async () => {
    const helped = await translated(`export interface P { readonly a: T11; readonly b: T11 }\nexport interface Q { readonly a: T21; readonly b: T21 }\n${pairs(30, (i) => (i === 10 ? "P" : i === 20 ? "Q" : `readonly [T${i + 1}, T${i + 1}]`))}export function first(x: T0): T1 { return x[0] }\nexport function deep(x: T20): Q { return x }\n`)
    expect(helped.outcomes).toMatchObject({ first: "emitted", deep: "emitted" })
    expect(await saidOf(helped)).toEqual([])
  }, 600_000)

  it("the limit is where the memory begins: 21 levels of pairs are left to Lean, 22 are not", async () => {
    const { outcomes } = await translated(`export interface Point { readonly a: number; readonly b: number }\n${chain("A", PAIR, 21)}${chain("B", PAIR, 22)}export function under(x: A0): number { return 1 }\nexport function over(x: B0): number { return 1 }\n`)
    expect(outcomes["under"]).toBe("emitted")
    expect(outcomes["over"]).toMatch(/^TSL-E500 has the parameter `x` of the type .* in 8388607 parts, more than the 8388606 /)
  })
})

const PAIR = (t: string, u: string): string => `readonly [${t}, ${u}]`
const FN = (t: string, u: string): string => `(x: ${t}) => ${u}`

/** `levels` types, each of the next one twice; the first one's second part is `cut` levels further down, for the sizes between two chains. */
const chain = (name: string, of: (t: string, u: string) => string, levels: number, cut = 0): string =>
  `${Array.from({ length: levels }, (_, i) => `type ${name}${i} = ${of(`${name}${i + 1}`, `${name}${i === 0 ? 1 + cut : i + 1}`)}\n`).join("")}type ${name}${levels} = Point\n`

/** What real Lean says of a translated program: its errors, each with the declarations it is of and what is written there. */
async function saidOf({ translation }: { readonly translation: Translation }, limit = false) {
  const { root, files, modules } = translation
  const probe = [
    "import TsLean",
    "import TsLean.Value",
    ...[`${root}/Shapes.lean`, `${root}/External.lean`, ...[...modules.values()].map((m) => m.file)].flatMap((file) => files[file]!.split("\n").filter((l) => !l.startsWith("import "))),
  ].join("\n")
  const { output } = await lean(probe, { name: "LargeTypes", limit })
  return output.split("\n").flatMap((line) => {
    const error = /^[^:]+:(\d+):\d+: error: (.*)$/.exec(line)
    if (error === null) return []
    const at = probe.split("\n")[Number(error[1]) - 1]!
    const ids = Object.entries(files).flatMap(([file, text]) => text.split("\n").flatMap((l, i) => (l === at ? declarationsAt(translation, file, i + 1) : [])))
    return [{ ids: [...new Set(ids)], said: error[2]! }]
  })
}

/* Each row is measured with the Lean of `lean-toolchain`. One that fails after a new Lean says that the table at `TYPE_TREE_LIMIT` is to be
 * measured again; what a user gets does not depend on it. */
describe("a type that Lean builds or gives up on, by the place it stands in", () => {
  const POINT = "export interface Point { readonly a: number; readonly b: number }\n"
  it.each([
    ["pairs, a local function that nothing uses", chain("A", PAIR, 21, 3), chain("B", PAIR, 21, 2), (n: string, t: string) => `export function ${n}(n: number): number { const g = (x: ${t}): number => 1; return n }\n`],
    ["pairs, a local list that nothing uses", chain("A", PAIR, 21, 3), chain("B", PAIR, 21, 2), (n: string, t: string) => `export function ${n}(n: number): number { const x: readonly ${t}[] = []; return n }\n`],
    ["functions, a local function that nothing uses", chain("A", FN, 17), chain("B", FN, 18), (n: string, t: string) => `export function ${n}(n: number): number { const g = (x: ${t}): number => 1; return n }\n`],
    ["pairs, a list as a parameter", chain("A", PAIR, 20, 3), chain("B", PAIR, 20, 1), (n: string, t: string) => `export function ${n}(x: readonly ${t}[]): number { return x.length }\n`],
    ["pairs, a field", chain("A", PAIR, 19, 3), chain("B", PAIR, 19), (n: string, t: string) => `export interface Of${n} { readonly ${n}: ${t}; readonly n: number }\nexport function ${n}(x: Of${n}): number { return x.n }\n`],
    ["pairs, parameter and result", chain("A", PAIR, 19, 3), chain("B", PAIR, 19), (n: string, t: string) => `export function ${n}(x: ${t}): ${t} { return x }\n`],
    ["functions, a parameter", chain("A", FN, 17), chain("B", FN, 18), (n: string, t: string) => `export function ${n}(n: number, x: ${t}): number { return n }\n`],
    ["functions, a field", chain("A", FN, 17), chain("B", FN, 19), (n: string, t: string) => `export interface Of${n} { readonly ${n}: ${t}; readonly n: number }\nexport function ${n}(x: Of${n}): number { return x.n }\n`],
    ["functions, parameter and result", chain("A", FN, 16), chain("B", FN, 17), (n: string, t: string) => `export function ${n}(x: ${t}): ${t} { return x }\n`],
  ])("%s: the one below builds, the one above is refused by name, and the rest is built", async (_, below, above, holding) => {
    const source = `${POINT}${below}${above}${holding("under", "A0")}${holding("over", "B0")}export function rest(n: number): number { return n + 1 }\n`
    const whole = await translated(source)
    expect(whole.outcomes).toMatchObject({ under: "emitted", over: "emitted", rest: "emitted" })
    const said = await saidOf(whole, true)
    // One error at the least, and none that is not about `over` or the record it takes.
    expect(said.length).toBeGreaterThan(0)
    expect(said[0]!.said).toMatch(/^\(deterministic\) timeout at .*maximum number of heartbeats/)
    const gaveUp = new Map(said.flatMap(({ ids, said: why }) => ids.map((id) => [id, why] as const)))
    for (const id of gaveUp.keys()) expect(id).toMatch(/#(?:over|Ofover)$/)
    const without = await translated(source, gaveUp)
    expect(without.outcomes).toMatchObject({ under: "emitted", rest: "emitted" })
    expect(without.outcomes["over"]).toMatch(/^TSL-E500 .*Lean gave up on/)
    expect(await saidOf(without)).toEqual([])
  }, 900_000)
})

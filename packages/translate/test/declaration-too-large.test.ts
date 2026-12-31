import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { NESTING_LIMIT, nestingOf, withDepth } from "../src/elaboration.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-273: a type of hundreds of members and a term nested hundreds of levels. The file that has one allows Lean the depth it needs, by the size of
 * what it holds; what Lean's compiler takes at no depth is refused at its declaration. Each file is elaborated as it is written, its types and its
 * oracle with it, in a section of its own: what one allows, another does not get. */

const DIR = "packages/translate/test/fixtures/declaration-too-large"
let modules: readonly TsirModule[]
const only = (name: string): Translation => translate(modules.filter((m) => m.path === `${DIR}/${name}.ts`))

/** Every file of a program of one module as one text. */
function programText({ root, files, modules: outcomes }: Translation): string {
  const module = [...outcomes.values()][0]!.file
  const rest = Object.keys(files).filter((path) => ![`${root}.lean`, `${root}/External.lean`, `${root}/Shapes.lean`, module, `${root}/Oracle.lean`].includes(path))
  const order = [`${root}/External.lean`, `${root}/Shapes.lean`, module, ...rest, `${root}/Oracle.lean`].filter((path) => path in files)
  const bodies = order.map((path) => `section\n${files[path]!.split("\n").filter((line) => !line.startsWith("import ")).join("\n")}\nend`)
  return ["import TsLean", "import TsLean.Value", "import TsLean.Oracle", ...bodies].join("\n")
}

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  modules = program.modules.filter((m) => m.path.startsWith(DIR))
}, 300_000)

const guard = (ref: string, n: number, value: unknown): string =>
  `#guard (match (${ref} (ε := Empty) ${numberTerm(n)}).run with | some (.ok v) => v == ${typeof value === "boolean" ? value : numberTerm(value as number)} | _ => false)`

describe("a type or a term as large as Lean takes (T-P6-273)", () => {
  it.each([["fields", 2], ["variants", 1], ["nested", 9], ["names", 3]] as const)("%s.ts elaborates and answers as Node does", { timeout: 900_000 }, async (name, count) => {
    const translation = only(name)
    expect([...translation.declarations].filter(([, o]) => o.status === "refused")).toEqual([])
    expect(translation.oracle.flatMap((entry) => (entry.refused === null ? [] : [entry.refused]))).toEqual([])
    const js = (await import(pathToFileURL(join(REPO, DIR, `${name}.ts`)).href)) as Record<string, (...ns: readonly number[]) => unknown>
    const run = Object.entries(js).filter(([, fn]) => fn.length === 1)
    expect(Object.keys(js).length).toBe(count)
    const guards = run.flatMap(([fn, call]) => {
      const { lean: ref } = translation.declarations.get(`v:${DIR}/${name}.ts#${fn}`) as { readonly lean: string }
      return [0, 3].map((n) => guard(ref, n, call(n)))
    })
    const text = programText(translation)
    const outcome = await lean([text, ...guards].join("\n"), { name: `TooLarge_${name}`, runTimeoutMs: 800_000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the line that allows the depth is Lean's own, also where declarations of the source have its words as names", { timeout: 300_000 }, async () => {
    const translation = only("names")
    const { file, lean: namespace } = translation.modules.get(`${DIR}/names.ts`)!
    expect(translation.files[file]).toMatch(/^(?:import .*\n)+set_option maxRecDepth \d+\n/)
    expect([...translation.declarations.values()].map((o) => (o.status === "emitted" ? o.lean.slice(namespace.length + 1) : o.status))).toEqual(expect.arrayContaining(["maxRecDepth", "«set_option»"]))
    // The same line where all those names are in reach.
    const plain = `def negated (b : Bool) : Bool := ${"(!".repeat(240)}b${")".repeat(240)}\n`
    const inReach = (line: string): string => `${programText(translation)}\nopen ${namespace}\nnamespace ${namespace}\n${line}${plain}end ${namespace}\n`
    const outcome = await lean(inReach("set_option maxRecDepth 1536\n"), { name: "TooLargeNames" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expectRejected(await lean(inReach(""), { name: "TooLargeNamesFlat", limit: true }), /maximum recursion depth/)
  })

  it("a guard of a wrong value is rejected", { timeout: 900_000 }, async () => {
    const translation = only("nested")
    const { lean: ref } = translation.declarations.get(`v:${DIR}/nested.ts#lastMember`) as { readonly lean: string }
    expectRejected(await lean([programText(translation), guard(ref, 3, 11)].join("\n"), { name: "TooLargeControl", runTimeoutMs: 800_000 }), FALSE_GUARD)
  })

  it("a nested term is rejected in a file that allows no depth, and taken in the same file with it", { timeout: 300_000 }, async () => {
    const plain = `import TsLean\n\ndef negated (b : Bool) : Bool := ${"(!".repeat(240)}b${")".repeat(240)}\n`
    expectRejected(await lean(plain, { name: "TooLargeFlat", limit: true }), /maximum recursion depth/)
    const allowed = await lean(withDepth(plain), { name: "TooLargeAllowed" })
    expect(allowed.output).not.toContain("error")
    expect(allowed.status).toBe(0)
  })

  it("one more than Lean takes is refused at its declaration, and the rest of the file is emitted", { timeout: 300_000 }, async () => {
    const translation = only("refused")
    const said = Object.fromEntries([...translation.declarations].flatMap(([id, o]) => (o.status === "refused" ? [[id.slice(id.indexOf("#") + 1), `${o.code} ${o.detail}`]] : [])))
    const fields = "has 257 fields, more than the 256 that Lean's compiler takes: put a part of them into a record of its own"
    const variants = "has 245 variants, more than the 244 that Lean's compiler takes: make it a union of smaller unions, each with a field of its own"
    const members = "with a tuple of 1001 members, more than the 1000 that Lean builds in a bearable time: make it a list, or a record of shorter tuples"
    expect(said).toEqual({
      TooManyFields: `TSL-E500 type TooManyFields ${fields}`,
      TooManyVariants: `TSL-E500 type TooManyVariants ${variants}`,
      HoldsMembers: `TSL-E500 type HoldsMembers has the field \`t\` ${members}`,
      readsFields: `TSL-E500 uses \`TooManyFields\`, which has no Lean type: ${fields}`,
      readsVariants: `TSL-E500 uses \`TooManyVariants\`, which has no Lean type: ${variants}`,
      readsMembers: `TSL-E500 has the parameter \`x\` ${members}`,
      takesList: `TSL-E500 has the parameter \`x\` ${members}`,
      make: `TSL-E500 uses \`TooManyFields\`, which has no Lean type: ${fields}`,
      MADE: `TSL-E500 uses \`TooManyFields\`, which has no Lean type: ${fields}`,
    })
    // A function of more parameters than an entry of the oracle reads is translated; it only has no entry.
    const noEntry = translation.oracle.flatMap((entry) => (entry.refused === null ? [] : [[entry.name, entry.refused] as const])).filter(([name]) => !(name in said))
    expect(noEntry).toEqual([["takes201", "it has 201 arguments, more than the 200 that an entry reads"]])
    const outcome = await lean(programText(translation), { name: "TooLargeRefused", runTimeoutMs: 280_000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})

describe("the depth a file allows Lean (T-P6-273)", () => {
  const file = (body: string): string => `import A\nimport B\n\nnamespace X\n${body}\nend X\n`
  it("is a line in place of the empty one after the imports, by the nesting, and is bounded", () => {
    const nested = (n: number): string => `def x := ${"(".repeat(n)}1${")".repeat(n)}`
    expect(withDepth(file(nested(63)))).toBe(file(nested(63)))
    expect(withDepth(file(nested(64)))).toBe(file(nested(64)).replace("\n\n", "\nset_option maxRecDepth 1536\n"))
    expect(withDepth(file(nested(5000)))).toBe(file(nested(5000)).replace("\n\n", `\nset_option maxRecDepth ${512 + 16 * NESTING_LIMIT}\n`))
  })
  it("counts what nests: a bracket, a product, a function type, a pair; and no element of a list, no text and no comment", () => {
    expect(nestingOf("def a : (A × B × C) := (1, 2, 3)")).toBe(3)
    expect(nestingOf("def a := [1, 2, 3, 4, 5]")).toBe(1)
    expect(nestingOf('def a := "((((" -- ((((\n/- (((( -/\ndef b := (1)')).toBe(1)
    expect(nestingOf("def a := (f [(1, 2), (3, 4)])")).toBe(4)
    expect(nestingOf(`structure S where\n${"  f : A\n".repeat(10)}`)).toBe(5)
    expect(nestingOf(`structure S where\n${"  f : A\n".repeat(10)}structure T where\n${"  f : A\n".repeat(10)}`)).toBe(5)
  })
})

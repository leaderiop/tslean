import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { ARRANGES } from "../src/adapters/effect-types.ts"
import { extractTypeValid } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-288: a constant is schema wiring when it holds a schema of Effect. Before, its initializer had to be a call whose text begins with `Schema.`: a
 * number of the program's own `Schema` was lost without a code, and a schema under any other name was refused. */

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/schema-wiring-origin"
const load = () => extractCached(`${DIR}/tsconfig.json`, REPO)
const rowsOf = (outcomes: Awaited<ReturnType<typeof load>>["outcomes"], file: string) =>
  Object.fromEntries(outcomes.filter((o) => o.decl.slice(2, o.decl.indexOf("#")) === file).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
const rows = async (file: string) => rowsOf((await load()).outcomes, `${DIR}/${file}.ts`)

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

describe("a constant that holds a schema of Effect is schema wiring (T-P6-288)", () => {
  it("under each name, in each form; what is no schema has a code", async () => {
    const schemas = [
      "named", "renamed", "ofAll", "ofModule", "ofMember", "handed", "whole", "shape", "byKey", "noCall", "noCallRenamed", "chain", "chainRenamed", "checked", "piped",
      "ofConstant", "same", "declared", "inBrackets", "satisfied", "callOfCall", "ofTags",
    ]
    expect(await rows("effects")).toEqual({
      ...Object.fromEntries([...schemas, "Named", "Renamed", "OfMember", "Chain"].map((name) => [name, "typeOnly"])),
      isNamed: "TSL-E401", isRenamed: "TSL-E401", decoded: "TSL-E213", truth: "TSL-E214", withMore: "TSL-E401", spread: "TSL-E401",
      readNamed: "extracted", readRenamed: "extracted", readOfMember: "extracted", readChain: "extracted",
    })
  })

  it("only when making it runs no code but Effect's and that of a function that gives one such expression", async () => {
    const refused = [
      "throwing", "comma", "called", "inAnnotation", "inField", "inPipe", "inPipeByName", "inMap", "ofGetter", "ofOwnGetter", "ofSpread", "ofNew", "assigned", "counted", "inText", "decodedNow",
      "madeNow", "inChain", "ofKey", "byDefault", "bySwapped", "ofIterator", "inEvolve", "isNow", "optionNow", "promiseNow", "makeOptionNow",
      "makeEffectNow", "documentNow", "representedNow", "comparedNow", "ofPipe", "isByFlow", "isByFilter", "isByMap", "isByApply", "isInPipe", "optionInPipe", "documentInPipe", "comparedInPipe", "makeInPipe", "effectNow", "effectInPipe", "mappedEffect", "heldEffect", "inArgument", "getterInPipe", "givenByCall", "givenEffect", "givenInMap", "givenInPipe", "givenMember", "givenCheck", "givenIterator", "decodedSchema", "inBody", "inBodyPipe", "inConfig", "valueInPipe", "runtimeNow", "runtimeByKey", "carriedInPipe", "carriedInMap",
    ]
    const wiring = ["labelled", "labelledField", "filtered", "suspended", "mapped", "mappedByEffect", "pipedByName", "evolved", "ofParts", "decodedTo", "transformed", "encodedKeys", "grouped", "pipedTwice", "annotatedInPipe", "pipedByFunction", "checkedInPipe", "keysInPipe", "pickable", "fieldsAssigned", "ofBrand", "ofDefault", "ofDuration", "givenSchema", "byRoot", "ofArgument", "noisy", "lazy",
      "decides", "negative", "base", "inOrder"]
    const found = await rows("runs")
    for (const name of refused) expect(found[name], name).toMatch(/^TSL-E(?!241)/)
    for (const name of wiring) expect(found[name], name).toBe("typeOnly")
  })

  it("no constant of a file whose loading throws is wiring, for it never has a value (T-P6-847)", async () => {
    const ends = async (file: string): Promise<string> => import(`./fixtures/schema-wiring-origin/${file}.ts`).then(() => "loads", (error: Error) => error.name)
    expect(await Promise.all(["runs", "throws", "early", "endless"].map(ends))).toEqual(["loads", "Error", "ReferenceError", "RangeError"])
    expect(await rows("throws")).toEqual({ pick: "TSL-E401", bad: "TSL-E242", before: "TSL-E242", inText: "TSL-E107", throwing: "TSL-E107", wiring: "TSL-E242" })
    expect(await rows("early")).toEqual({ late: "TSL-E214", early: "TSL-E107", after: "TSL-E242" })
    // That a function never comes back is not known of the whole file, only of the constant.
    expect(await rows("endless")).toEqual({ again: "TSL-E107", endless: "TSL-E107", wiring: "typeOnly" })
  })

  it("a library function that may hand out or run a part of a schema has a code, and each constant that Node makes quietly is wiring (T-P6-801)", async () => {
    const { ran } = (await import(`./fixtures/schema-wiring-origin/library.ts`)) as { readonly ran: Readonly<Record<string, boolean>> }
    const found = await rows("library")
    expect(Object.values(ran).filter(Boolean)).toHaveLength(25)
    expect(Object.values(ran).filter((runs) => !runs)).toHaveLength(12)
    for (const [name, runs] of Object.entries(ran)) expect(found[name], name).toEqual(runs ? expect.stringMatching(/^TSL-E(?!241)/) : "typeOnly")
    const { program } = await load()
    expect(program.diagnostics.filter((d) => d.code === "TSL-E213").map((d) => d.message).join("\n")).toContain("what `get` of effect/struct gives is called, and what that runs is not known")
  })

  it("each name that the rule knows is one that Effect exports", async () => {
    for (const [module, names] of ARRANGES) {
      const given = (await import(`effect/${module[0]!.toUpperCase()}${module.slice(1)}`)) as Readonly<Record<string, unknown>>
      for (const name of names) if (module !== "pipeable") expect(typeof given[name], `${module}.${name}`).toMatch(/function|object/)
    }
  })

  it("the program's own `Schema` is lowered as an object of another name is", async () => {
    expect(await rows("own-class")).toEqual({ Schema: "extracted", "Schema.Struct": "extracted", "Schema.constructor": "extracted", made: "extracted", useMade: "extracted" })
    const own = await rows("own")
    for (const name of ["own", "nested", "unit", "useOwn"]) expect([own[name], own[name]], name).toEqual([own[`${name}Other`], expect.stringMatching(/^TSL-E/)])
    const imported = await rows("own-import")
    expect(imported["imported"]).toBe(imported["importedOther"])
    expect(imported["imported"]).toMatch(/^TSL-E/)
  })

  it("nor is an object of another package, or of a version of Effect that is not governed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-schema-origin-"))
    made.push(dir)
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), text)
    }
    const KEY = 'readonly "~effect/Schema/Schema": "~effect/Schema/Schema"'
    for (const [name, version] of [["other", "1.0.0"], ["effect", "3.10.0"]] as const) {
      write(`node_modules/${name}/package.json`, JSON.stringify({ name, version, type: "module", types: "./dist/index.d.ts" }))
      write(`node_modules/${name}/dist/index.d.ts`, 'export * as Schema from "./Schema.js"\n')
      write(`node_modules/${name}/dist/Schema.d.ts`, `export interface Struct { ${KEY} }\nexport declare function Struct(n: number): Struct\n`)
    }
    write("tsconfig.json", programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", target: "es2022", types: [] }, files: ["a.ts"] }))
    write("a.ts", 'import { Schema } from "other"\nimport { Schema as Old } from "effect"\nexport const other = Schema.Struct(1)\nexport const old = Old.Struct(1)\n')
    const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const found = rowsOf(outcomes, "a.ts")
    expect(found).toEqual({ other: expect.stringMatching(/^TSL-E/), old: "TSL-E408" })
  })
})

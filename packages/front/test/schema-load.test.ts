import { readdirSync, readFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { join } from "node:path"
import { Array as Arr, Brand, Effect, Function as Fn, Option as Opt, String as Str, Struct, Tuple, pipe } from "effect"
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import * as Transformation from "effect/SchemaTransformation"
import { describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { constantOf, KEEPING_RULES, SCHEMA_RULES } from "../src/adapters/effect-schema.ts"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-802: a constant that only carries a schema has no code only where it is known that Effect makes the schema. Each construction is a row that Node makes, and
 * each condition one that it refuses; Node is asked for both. */

/** The pinned node types do not name it. */
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/schema-load"
const textOf = (file: string): string => readFileSync(join(REPO, DIR, `${file}.ts`), "utf8")

/** What the constants of a fixture file are, by name. */
async function rows(file: string): Promise<Readonly<Record<string, string>>> {
  const { outcomes } = await extractCached(`${DIR}/tsconfig.json`, REPO)
  return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}.ts#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
}

/** Each exported constant of the file, made by itself after those that are not exported: whether Effect makes it, or what it throws. */
function made(file: string): Readonly<Record<string, string>> {
  const lines = stripTypeScriptTypes(textOf(file)).split("\n").filter((line) => !line.startsWith("import ") && !line.startsWith("//"))
  const own = lines.filter((line) => !line.startsWith("export ")).join("\n")
  const given = { closed: [S.String, S.optionalKey(S.Number)], S, Getter, Transformation, Arr, Brand, Effect, Fn, Opt, Str, Struct, Tuple, pipe, Color: { Red: 0, 0: "Red", Green: "green" }, Bad: { A: Infinity, Infinity: "A" } }
  return Object.fromEntries(lines.flatMap((line): readonly (readonly [string, string])[] => {
    const [, name, text] = /^export const (\w+) = (.*?);?$/.exec(line) ?? []
    if (name === undefined) return []
    const make = new Function(...Object.keys(given), `"use strict"; ${own}; return () => (${text})`)(...Object.values(given)) as () => unknown
    try {
      return [[name, S.isSchema(make()) ? "made" : "no schema"]]
    } catch (error) {
      return [[name, `throws: ${String(error)}`]]
    }
  }))
}

describe("a schema that Effect may refuse to make (T-P6-802)", () => {
  it("each construction that is listed is made, and is wiring", async () => {
    const [found, node] = [await rows("makes"), made("makes")]
    expect(Object.keys(node).length).toBeGreaterThan(90)
    for (const [name, outcome] of Object.entries(node)) expect([outcome, found[name]], name).toEqual(["made", "typeOnly"])
  })

  it("the same construction in a form that throws has a code", async () => {
    const [found, node] = [await rows("throws"), made("throws")]
    expect(Object.keys(node).length).toBeGreaterThan(50)
    for (const [name, outcome] of Object.entries(node)) expect([outcome, found[name]], name).toEqual([expect.stringMatching(/^throws/), expect.stringMatching(/^TSL-E(?!241)/)])
  })

  it("what this release makes and a later one refuses has a code too", async () => {
    const [found, node] = [await rows("stricter"), made("stricter")]
    expect(Object.keys(node).length).toBe(10)
    for (const [name, outcome] of Object.entries(node)) expect([outcome, found[name]], name).toEqual(["made", expect.stringMatching(/^TSL-E(?!241)/)])
  })

  it("a length, a text and a range are taken where both releases of Effect make the schema and its type is right, and have a code where not (T-P6-806)", async () => {
    for (const [file, count, node, outcome] of [
      ["arranged-makes", 21, "made", /^typeOnly$/],
      ["arranged-stricter", 16, "made", /^TSL-E401$/],
      ["arranged-texts", 12, "made", /^TSL-E401$/],
      ["arranged-throws", 19, expect.stringMatching(/^throws/), /^TSL-E401$/],
    ] as const) {
      const [found, outcomes] = [await rows(file), made(file)]
      expect(Object.keys(outcomes).length, file).toBe(count)
      for (const [name, is] of Object.entries(outcomes)) expect([is, found[name]], `${file} ${name}`).toEqual([node, expect.stringMatching(outcome)])
    }
  })

  it("the fields of a schema without some of them make a schema, and a getter among them has a code (T-P6-809)", async () => {
    for (const [file, count, node, outcome] of [
      ["fields-makes", 8, "made", /^typeOnly$/],
      ["fields-throws", 6, expect.stringMatching(/^throws/), /^TSL-E(?!241)/],
    ] as const) {
      const [found, outcomes] = [await rows(file), made(file)]
      expect(Object.keys(outcomes).length, file).toBe(count)
      for (const [name, is] of Object.entries(outcomes)) expect([is, found[name]], `${file} ${name}`).toEqual([node, expect.stringMatching(outcome)])
    }
  })

  it("the message names the constant that is the cause and its code, or the function of Effect that may throw", async () => {
    const { program } = await extractCached(`${DIR}/tsconfig.json`, REPO)
    const said = (file: string, name: string): readonly string[] => {
      const line = textOf(file).split("\n").findIndex((text) => text.startsWith(`export const ${name} `)) + 1
      return program.diagnostics.filter(({ span }) => span.file === `${DIR}/${file}.ts` && span.line === line).map(({ code, message }) => `${code} ${message.slice(message.indexOf(": ") + 2)}`)
    }
    for (const spelling of ["named", "module"]) {
      const file = `${spelling}-refused-table`
      // The one at the root, also where the constants between are only schemas, and in another file.
      for (const name of ["first", "x"]) expect(said(file, name)).toEqual([`TSL-E217 ${name} uses v:${DIR}/${file}.ts#table, and it is refused (TSL-E214)`])
      expect(said(file, "near")).toEqual([`TSL-E217 near uses v:${DIR}/parts.ts#tableAway, and it is refused (TSL-E214)`])
      expect(said(`${spelling}-written-undefined`, "x")).toEqual(["TSL-E401 x holds a schema, and it is not known that Effect makes it while the module loads: it reads `shape`, an object or a list that other code of the file may write (EL-COMP-011 §6)"])
      expect(said(`${spelling}-unlisted`, "x")[0]).toContain(" is not in the list of functions that are known to throw nothing (EL-COMP-011 §6)")
      // What is refused after the lowering, as the clock and chance are, takes its schemas along too.
      const late = `v:${DIR}/${spelling}-refused-late.ts#`
      expect(said(`${spelling}-refused-late`, "first")).toEqual([`TSL-E217 first uses ${late}stamp, and it is refused (TSL-E214)`])
      for (const name of ["second", "x"]) expect(said(`${spelling}-refused-late`, name)).toEqual([`TSL-E217 ${name} uses ${late}held, and it is refused (TSL-E217)`])
      expect(said(`${spelling}-reads-refused`, "x")).toEqual([`TSL-E217 x uses v:${DIR}/${spelling}-reads-refused.ts#bad, and it is refused (TSL-E401)`])
    }
    expect(said("throws", "recordTwice")).toEqual(["TSL-E401 recordTwice holds a schema, and it is not known that Effect makes it while the module loads: `Record` of effect/schema throws for some arguments, and that it takes these is not known (EL-COMP-011 §6)"])
  })

  it("a module that is extracted alone keeps its schemas, though the constants of other files that they wait for have no row", async () => {
    const { outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO, onlyModule: `${DIR}/named-accepted.ts` })
    expect(outcomes.filter(({ decl }) => /#(?:DAY|TITLE)$/.test(decl))).toEqual([])
    expect(outcomes.find(({ decl }) => decl.endsWith("#x"))?.status).toBe("typeOnly")
  })

  it("a schema does not wait for a constant of a namespace, which has no row: the code is the schema's own", async () => {
    expect((await rows("in-a-namespace"))["x"]).toBe("TSL-E213")
  })

  it("each name that the rule lists is one that Effect has, and stands in a row that is made", () => {
    const text = textOf("makes")
    for (const name of SCHEMA_RULES.keys()) expect(text, name).toMatch(new RegExp(`\\.${name}\\b`))
    for (const [module, names] of KEEPING_RULES) {
      const from: object = module === "schemaast" ? S.isMinLength(1) : module === "schemagetter" ? Getter : Transformation
      for (const name of names) expect(typeof Reflect.get(from, name), `${module}.${name}`).toBe("function")
    }
  })

  it("what the rule says of each schema that Effect exports is so", () => {
    let count = 0
    for (const [name, value] of Object.entries(S)) {
      if (!S.isSchema(value)) continue
      count++
      const says = constantOf(name)
      const { ast } = value
      expect([ast._tag === "Suspend", ast.context?.isOptional ?? false], name).toEqual([false, false])
      if (!says.encoded) expect(ast.encoding, name).toBeUndefined()
      expect(() => [S.toEncoded(value), S.flip(value), says.key === true ? S.Record(value as never, S.Number) : 0, says.part === true ? S.TemplateLiteral([value as never]) : 0], name).not.toThrow()
      expect(S.toEncoded(value).ast.context?.isOptional ?? false, name).toBe(false)
    }
    expect(count).toBeGreaterThan(100)
  })

  it("each program that Node does not load has a code on the constant, in both spellings; a `suspend` in a field stays wiring, and so does what is only read", async () => {
    const files = readdirSync(join(REPO, DIR)).filter((name) => /^(named|module)-/.test(name) && !name.endsWith("-b.ts")).map((name) => name.slice(0, -3))
    // Of a cycle the second file is loaded first: that is the order in which the early read fails.
    const entryOf = (file: string): string => join(REPO, DIR, `${file}${file.includes("-cycle") ? "-b" : ""}.ts`)
    const code = `for (const file of ${JSON.stringify(files.map(entryOf))}) await import(file).then(() => console.log("loads"), () => console.log("fails"))`
    const node = outputOf(process.execPath, ["--no-warnings", "--input-type=module", "-e", code]).trim().split("\n")
    expect(files.filter((_, i) => node[i] === "loads")).toEqual(["accepted", "kept", "refused-late", "refused-table", "table", "tagged-field", "unlisted", "written-taken"].flatMap((name) => [`module-${name}`, `named-${name}`]).sort())
    for (const file of files) {
      const found = await rows(file)
      // A list that its methods write, or that a callback or another name of it may: a record with its texts as keys.
      if (/-written-(?:taken|in-a-callback|value-of)$/.test(file)) expect([found["x"], found["y"]], file).toEqual(["TSL-E401", "TSL-E217"])
      if (file.endsWith("-kept")) expect(found["fromMixed"], file).toBe("typeOnly")
      expect(found["x"], file).toEqual(/^(?:named|module)-(?:tagged-field|kept|accepted|table)$/.test(file) ? "typeOnly" : expect.stringMatching(/^TSL-E(?!241)/))
    }
  })
})

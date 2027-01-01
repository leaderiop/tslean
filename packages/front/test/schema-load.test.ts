import { readdirSync, readFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { join } from "node:path"
import { Brand, Effect, Struct, Tuple, pipe } from "effect"
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import * as Transformation from "effect/SchemaTransformation"
import { describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { constantOf, KEEPING_RULES, SCHEMA_RULES } from "../src/adapters/effect-schema.ts"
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
  const given = { closed: [S.String, S.optionalKey(S.Number)], S, Getter, Transformation, Brand, Effect, Struct, Tuple, pipe, Color: { Red: 0, 0: "Red", Green: "green" }, Bad: { A: Infinity, Infinity: "A" } }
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

  it("each program that Node does not load has a code on the constant, in both spellings; a `suspend` in a field stays wiring", async () => {
    const files = readdirSync(join(REPO, DIR)).filter((name) => /^(named|module)-/.test(name) && !name.endsWith("-b.ts")).map((name) => name.slice(0, -3))
    // Of a cycle the second file is loaded first: that is the order in which the early read fails.
    const entryOf = (file: string): string => join(REPO, DIR, `${file}${file.includes("-cycle") ? "-b" : ""}.ts`)
    const code = `for (const file of ${JSON.stringify(files.map(entryOf))}) await import(file).then(() => console.log("loads"), () => console.log("fails"))`
    const node = outputOf(process.execPath, ["--no-warnings", "--input-type=module", "-e", code]).trim().split("\n")
    expect(files.filter((_, i) => node[i] === "loads")).toEqual(["module-tagged-field", "module-unlisted", "named-tagged-field", "named-unlisted"])
    for (const file of files) {
      const found = await rows(file)
      expect(found["x"], file).toEqual(file.endsWith("-tagged-field") ? "typeOnly" : expect.stringMatching(/^TSL-E(?!241)/))
    }
  })
})

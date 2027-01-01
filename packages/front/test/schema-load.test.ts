import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Array as Arr, Brand, Effect, Function as Fn, Option as Opt, String as Str, Struct, Tuple, pipe } from "effect"
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import * as Transformation from "effect/SchemaTransformation"
import * as HttpApiSchema from "effect/unstable/httpapi/HttpApiSchema"
import { describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { constantOf, KEEPING_RULES, SCHEMA_RULES } from "../src/adapters/effect-schema.ts"
import { extractProgram, extractTypeValid, ProjectErrors } from "../src/index.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { LOADS_ON_4_1_2, PROGRAMS, REFUSED_THOUGH_MADE } from "./support/schema-load-programs.ts"

/** T-P6-802: a constant that only carries a schema has no code only where it is known that Effect makes the schema. Each construction is a row that Node makes, and
 * each condition one that it refuses; Node is asked for both. */

/** The pinned node types do not name it. */
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/schema-load"
const textOf = (file: string): string => readFileSync(join(REPO, DIR, `${file}.ts`), "utf8")

/** All fixtures. A row asks once, before its loop: where no test uses the work of another (`TSL_TEST_FRESH=1`, each complete check of main), every question extracts them all again. */
const project = (): Promise<Extraction> => extractCached(`${DIR}/tsconfig.json`, REPO)
/** What the constants of a fixture file are, by name. */
const rows = async (file: string): Promise<Readonly<Record<string, string>>> => rowsOf(await project(), file)
function rowsOf({ outcomes }: Extraction, file: string): Readonly<Record<string, string>> {
  return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}.ts#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
}

/** Each exported constant of the file, made by itself after those that are not exported: whether Effect makes it, or what it throws. */
function made(file: string): Readonly<Record<string, string>> {
  const lines = stripTypeScriptTypes(textOf(file)).split("\n").filter((line) => !line.startsWith("import ") && !line.startsWith("//"))
  const own = lines.filter((line) => !line.startsWith("export ")).join("\n")
  const given = { HttpApiSchema, NAMES: { a: "x", b: "y" }, Parts: { NAMES: { a: "x" }, nothing: { q: null }, sizes: { big: 1n, start: "a", least: 3 } }, closed: [S.String, S.optionalKey(S.Number)], S, Getter, Transformation, Arr, Brand, Effect, Fn, Opt, Str, Struct, Tuple, pipe, Color: { Red: 0, 0: "Red", Green: "green" }, Bad: { A: Infinity, Infinity: "A" } }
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
    expect(Object.keys(node).length).toBe(12)
    for (const [name, outcome] of Object.entries(node)) expect([outcome, found[name]], name).toEqual(["made", expect.stringMatching(/^TSL-E(?!241)/)])
  })

  it("two literals of a key that name one property have a code, though only 4.2.3 refuses them (T-P6-805)", async () => {
    const [found, node] = [await rows("same-name"), made("same-name")]
    expect(Object.keys(node).length).toBe(14)
    for (const [name, outcome] of Object.entries(node)) expect([outcome, found[name]], name).toEqual(["made", "TSL-E401"])
  })

  it("a length, a text and a range are taken where both releases of Effect make the schema and its type is right, and have a code where not (T-P6-806)", async () => {
    const extraction = await project()
    for (const [file, count, node, outcome] of [
      ["arranged-makes", 21, "made", /^typeOnly$/],
      ["arranged-stricter", 16, "made", /^TSL-E401$/],
      ["arranged-texts", 12, "made", /^TSL-E401$/],
      ["arranged-throws", 19, expect.stringMatching(/^throws/), /^TSL-E401$/],
    ] as const) {
      const [found, outcomes] = [rowsOf(extraction, file), made(file)]
      expect(Object.keys(outcomes).length, file).toBe(count)
      for (const [name, is] of Object.entries(outcomes)) expect([is, found[name]], `${file} ${name}`).toEqual([node, expect.stringMatching(outcome)])
    }
  })

  it("the fields of a schema without some of them make a schema (T-P6-809), and a table that a function makes holds one (T-P6-810); what throws on the way has a code", async () => {
    const extraction = await project()
    for (const [file, count, node, outcome] of [
      ["fields-makes", 9, "made", /^typeOnly$/],
      ["fields-throws", 11, expect.stringMatching(/^throws/), /^TSL-E(?!241)/],
      ["parts-throws", 51, expect.stringMatching(/^throws/), /^TSL-E(?!241)/],
      ["made-but-refused", 4, "made", /^TSL-E(?!241)/],
      ["tables-makes", 21, "made", /^typeOnly$/],
      ["tables-throws", 20, expect.stringMatching(/^throws/), /^TSL-E(?!241)/],
    ] as const) {
      const [found, outcomes] = [rowsOf(extraction, file), made(file)]
      expect(Object.keys(outcomes).length, file).toBe(count)
      for (const [name, is] of Object.entries(outcomes)) expect([is, found[name]], `${file} ${name}`).toEqual([node, expect.stringMatching(outcome)])
    }
  })

  it("none of the programs of the review that Node does not load on a release of Effect is without a code, and of the others only those that are named have one (T-P6-810)", async () => {
    // One folder, one extraction and one process for all of them.
    const root = mkdtempSync(join(tmpdir(), "tslean-schema-load-"))
    try {
      const names = Object.keys(PROGRAMS)
      mkdirSync(join(root, "node_modules"))
      symlinkSync(join(REPO, "node_modules/effect"), join(root, "node_modules/effect"))
      writeFileSync(join(root, "package.json"), `{ "type": "module" }`)
      const compilerOptions = { strict: true, noUncheckedIndexedAccess: true, noEmit: true, target: "es2024", module: "nodenext", moduleResolution: "nodenext", types: [] }
      writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions, include: ["*.ts"] }))
      for (const [name, text] of Object.entries(PROGRAMS)) writeFileSync(join(root, `${name}.ts`), `${text}\n`)
      const code = `for (const name of ${JSON.stringify(names)}) await import(${JSON.stringify(root)} + "/" + name + ".ts").then(({ x }) => console.log(x?.ast === undefined ? "no schema" : "made"), () => console.log("throws"))`
      const node = outputOf(process.execPath, ["--no-warnings", "--input-type=module", "-e", code]).trim().split("\n")
      expect(node.length).toBe(names.length)
      expect(names.filter((name, i) => LOADS_ON_4_1_2.includes(name) && node[i] !== "throws")).toEqual([])
      const { outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
      const found = new Map(outcomes.map((o) => [o.decl, o.status === "refused" ? o.codes.join(",") : o.status]))
      const isTaken = (name: string): boolean => found.get(`v:${name}.ts#x`) === "typeOnly"
      expect(names.filter((name) => !isTaken(name) && !/^TSL-E(?!241)/.test(found.get(`v:${name}.ts#x`) ?? ""))).toEqual([])
      expect(names.filter((name, i) => isTaken(name) && node[i] !== "made")).toEqual([])
      expect(names.filter((name, i) => !isTaken(name) && node[i] === "made").sort()).toEqual(REFUSED_THOUGH_MADE)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("a name that only the other release exports is refused by the type check, and has a code where the error is silenced (T-P6-810)", async () => {
    // 4.1.2 does not have these of 4.0.0-rc.117, and 4.0.0-rc.117 not `Port` of 4.1.2. The package here is the installed one without them.
    const taken = ["isStartsWith", "isEndsWith", "isIncludes", "isLengthBetween", "isSizeBetween", "isPropertiesLengthBetween"]
    const root = mkdtempSync(join(tmpdir(), "tslean-schema-names-"))
    try {
      const [from, to] = [join(REPO, "node_modules/effect"), join(root, "node_modules/effect")]
      mkdirSync(join(to, "dist"), { recursive: true })
      copyFileSync(join(from, "package.json"), join(to, "package.json"))
      for (const name of readdirSync(join(from, "dist"))) if (name !== "Schema.d.ts") symlinkSync(join(from, "dist", name), join(to, "dist", name))
      const types = readFileSync(join(from, "dist/Schema.d.ts"), "utf8")
      const without = taken.reduce((text, name) => text.replaceAll(`export declare function ${name}(`, `export declare function other_${name}(`), types)
      expect(without.length - types.length).toBe(taken.length * "other_".length)
      writeFileSync(join(to, "dist/Schema.d.ts"), without)
      writeFileSync(join(root, "package.json"), `{ "type": "module" }`)
      const compilerOptions = { strict: true, noEmit: true, target: "es2024", module: "nodenext", moduleResolution: "nodenext", types: [] }
      writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions, include: ["*.ts"] }))
      const lines = [...taken.map((name) => `export const ${name} = S.String.check(S.${name}(${name.endsWith("Between") ? "1, 2" : `"a"`}))`), "export const Port = S.NullOr(S.Port)"]
      const names = [...taken, "Port"]
      const top = `import * as S from "effect/Schema"`
      writeFileSync(join(root, "plain.ts"), [top, "export const known = S.String.check(S.isMinLength(1))", ...lines].join("\n"))
      writeFileSync(join(root, "silenced.ts"), [top, ...lines.map((line) => `// @ts-expect-error\n${line}`)].join("\n"))
      const refused: unknown = await extractTypeValid("tsconfig.json", { repoRoot: root }).catch((error: unknown) => error)
      expect(refused).toBeInstanceOf(ProjectErrors)
      expect((refused as ProjectErrors).errors.map(({ code, span, message }) => `${code} ${span.file} ${/Property '(\w+)' does not exist/.exec(message)?.[1]}`)).toEqual(names.map((name) => `TSL-E001 plain.ts ${name}`))
      const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
      const found = new Map(outcomes.map((o) => [o.decl, o.status === "refused" ? o.codes.join(",") : o.status]))
      expect(found.get("v:plain.ts#known")).toBe("typeOnly")
      for (const file of ["plain", "silenced"]) for (const name of names) expect(found.get(`v:${file}.ts#${name}`), `${file} ${name}`).toMatch(/^TSL-E(?!241)/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("the message names the constant that is the cause and its code, or the function of Effect that may throw", async () => {
    const { program } = await project()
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
    const extraction = await project()
    for (const file of files) {
      const found = rowsOf(extraction, file)
      // A list that its methods write, or that a callback or another name of it may: a record with its texts as keys.
      if (/-written-(?:taken|in-a-callback|value-of)$/.test(file)) expect([found["x"], found["y"]], file).toEqual(["TSL-E401", "TSL-E217"])
      if (file.endsWith("-kept")) expect(found["fromMixed"], file).toBe("typeOnly")
      expect(found["x"], file).toEqual(/^(?:named|module)-(?:tagged-field|kept|accepted|table)$/.test(file) ? "typeOnly" : expect.stringMatching(/^TSL-E(?!241)/))
    }
  })
})

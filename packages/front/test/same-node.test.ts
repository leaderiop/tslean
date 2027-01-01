import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/index.ts"
import { children, placeOf, same, sameFile, spanWithin, startsAbove, within } from "../src/lower/syntax-shape.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import { below } from "../../../tests/support/random.ts"
import { apart, meetings, met } from "./support/moved-files.ts"
import type { Files } from "./support/moved-files.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-660: what the front end answers does not depend on where in its file a word stands. Two nodes of different files are two nodes, though
 * they have one kind and stand at one place. */

const REPO = join(import.meta.dirname, "../../..")
const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

const OPTIONS = { strict: true, target: "es2022", lib: ["es2022"], types: [], module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, noEmit: true }

/** A project of these files. */
function project(files: Files, options: object = {}, extended?: string): string {
  const root = mkdtempSync(join(tmpdir(), "tslean-same-node-"))
  folders.push(root)
  const names = Object.keys(files)
  // `include` of the extended config would stand beside `files`, and bring the files of the fixture in too.
  const config = extended === undefined ? programConfig({ compilerOptions: { ...OPTIONS, ...options }, files: names }) : programConfig({ extends: extended, compilerOptions: options, files: names, include: [] })
  const written = { "package.json": `{"type":"module"}`, "tsconfig.json": config, ...files }
  if (extended !== undefined) symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"))
  for (const [name, text] of Object.entries(written)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

/** What becomes of each declaration, and the entries of each module. */
async function answers(files: Files, options: object = {}, extended?: string): Promise<{ readonly outcomes: Readonly<Record<string, string>>; readonly entries: readonly string[] }> {
  const root = project(files, options, extended)
  const { outcomes, program } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
  return {
    outcomes: Object.fromEntries(outcomes.map((o) => [o.decl, [o.status, ...("codes" in o ? (o.codes as readonly string[]) : [])].join(" ")])),
    entries: program.modules.flatMap((module) => (module.assumptions ?? []).map(({ id }) => id)),
  }
}

const STATE = `export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
`
const CODE = `const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"`
const evil = (body: string): string => `export const evil = (at: string): void => { ${CODE}; ${body} }\n`
/** `Function`, read under a key that the source does not show. */
const HIDDEN = `class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
type D = { [k: string]: { [k: string]: any } }
const c: string = ["con", "structor"].join("")
`
const FUNCTION = "(h as unknown as D)[c]![c]"
/** Calls what it is given with a text, and runs what that gives where no call stands. */
const RUNS = "(f: any, t: string): void { const g = f(t); void `${{ toString: g } as any}` }"
const COMMONJS = { module: "commonjs", moduleResolution: "node10", ignoreDeprecations: "6.0" }

interface Row {
  readonly name: string
  /** What declares the name, and the word that stands before it. */
  readonly declared: readonly [text: string, before: string]
  /** What uses it, and the word that stands before it there. */
  readonly use: readonly [text: string, before: string]
  readonly options?: object
}

/** In each, `evil` changes `S.v`, so nothing is claimed of `S` and `read`. */
const ROWS: readonly Row[] = [
  { name: "eval, which a script declares again", declared: ["declare function eval(x: string): any\n", "function"], use: [evil("void eval(code)"), "void"] },
  { name: "Function, which a script declares again", declared: ["declare var Function: FunctionConstructor\n", "var"], use: [evil("void Function(code)()"), "void"] },
  { name: "new Function", declared: ["declare var Function: FunctionConstructor\n", "var"], use: [evil("new Function(code)()"), "new"] },
  { name: "require, which a script declares", declared: ["declare const require: (x: string) => any\n", "const"], use: ["export const evil = (): void => { void require(\"./a.ts\").S.v++ }\n", "void"], options: COMMONJS },
  { name: "module, which a script declares", declared: ["declare const module: { children: any[] }\n", "const"], use: ["export const evil = (): void => { void module.children.map((m: any) => { m.exports.S.v = 2 }) }\n", "void"], options: COMMONJS },
  { name: "a function that is given one that nobody shows", declared: [`export function run${RUNS}\n`, "function"], use: [`import { run } from "./d.ts"\n${HIDDEN}${evil(`void run(${FUNCTION}, code)`)}`, "void"] },
  { name: "a class that is given it", declared: [`export class Run { constructor${RUNS.replace(": void", "")} }\n`, "class"], use: [`import { Run } from "./d.ts"\n${HIDDEN}${evil(`void new Run(${FUNCTION}, code)`)}`, "new"] },
  { name: "an arrow function that is given it", declared: [`export const run = ${RUNS.replace("void {", "void => {")}\n`, "const"], use: [`import { run } from "./d.ts"\n${HIDDEN}${evil(`void run(${FUNCTION}, code)`)}`, "void"] },
  { name: "a method that is given it", declared: [`export class R { run${RUNS} }\n`, "{"], use: [`import { R } from "./d.ts"\n${HIDDEN}${evil(`new R(). run(${FUNCTION}, code)`)}`, "R()."] },
]

it("the helpers tell two files with one text apart", () => {
  const text = "export const one = 1\nexport const two = 2\n;one - two - one\n;one ** two ** one\n"
  withProject({ repoRoot: project({ "a.ts": text, "b.ts": text }), tsconfig: "tsconfig.json" }, ({ sourceFiles }) => {
    const [a, b] = [sourceFiles[0]!, sourceFiles[1]!]
    const [[one, two], [other]] = [children(a), children(b)]
    expect([same(one, one), same(one, two), same(one, other), same(a, b), same(one, undefined)]).toEqual([true, false, false, false, false])
    // The left part begins where the whole begins, and the right part of `**` ends where the whole ends.
    const wholes = children(a).filter(({ kind }) => kind === SyntaxKind.ExpressionStatement).map((statement) => children(statement)[0]!)
    const parts = wholes.map((whole) => children(whole).find(({ kind }) => kind === whole.kind)!)
    expect([parts[0]!.pos === wholes[0]!.pos, parts[1]!.end === wholes[1]!.end, same(wholes[0], parts[0]), same(wholes[1], parts[1])]).toEqual([true, true, false, false])
    expect([sameFile(one!, two!), sameFile(one!, a), sameFile(one!, other!), sameFile(a, b)]).toEqual([true, true, false, false])
    expect([within(one!, a), within(one!, one!), within(two!, one!), within(one!, two!), within(a, one!), within(other!, one!), within(other!, a)]).toEqual([true, true, false, false, false, false, false])
    expect(new Set([one!, two!, other!].map(placeOf)).size).toBe(3)
    const next = children(b)[1]!
    expect([startsAbove(one!, two!), startsAbove(two!, one!), startsAbove(one!, one!), startsAbove(one!, next)]).toEqual([true, false, false, false])
    const [outer, inner] = [{ file: "a.ts", start: 2, end: 8 }, { file: "a.ts", start: 3, end: 8 }]
    expect([spanWithin(inner, outer), spanWithin(outer, outer), spanWithin(outer, inner), spanWithin({ ...outer, end: 9 }, outer), spanWithin({ ...inner, file: "b.ts" }, outer)]).toEqual([true, true, false, false, false])
  })
})

describe("a name is not its declaration in another file, though both stand at one place", () => {
  it.each(ROWS)("$name", async ({ declared, use, options }) => {
    const [d, meets, beside] = met(...declared, ...use)
    const [here, there] = [await answers({ "a.ts": STATE, "d.ts": d, "u.ts": meets }, options), await answers({ "a.ts": STATE, "d.ts": d, "u.ts": beside }, options)]
    expect(there.outcomes).toMatchObject({ "v:a.ts#S": "refused TSL-E244", "v:a.ts#read": expect.stringMatching(/^refused TSL-E(?:217|244)$/) })
    expect(here).toEqual(there)
  })
})

const FIXTURES = join(REPO, "packages/translate/test/fixtures")
/** The programs of a few small files among those whose TSIR is recorded. */
const recorded = (): readonly { readonly name: string; readonly files: Files }[] =>
  readdirSync(FIXTURES).sort().flatMap((name) => {
    const inside = readdirSync(join(FIXTURES, name))
    if (!inside.includes("tsconfig.json")) return []
    const files = Object.fromEntries(inside.filter((file) => file.endsWith(".ts")).sort().map((file) => [file, readFileSync(join(FIXTURES, name, file), "utf8")]))
    const length = Object.values(files).join("").length
    return Object.keys(files).length > 1 && length < 12_000 && meetings(files).length > 0 ? [{ name, files }] : []
  })
/** `count` of `all`, chosen by `next`. */
const some = <A>(all: readonly A[], count: number, next: (n: number) => number): readonly A[] => {
  const left = [...all]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(next(left.length), 1)[0]!)
}

describe("the answers do not depend on the positions, where a declaration and a use in another file meet", () => {
  it.each(ROWS)("each meeting in the program of: $name", async ({ declared, use, options }) => {
    const files = { "a.ts": STATE, "d.ts": declared[0], "u.ts": use[0] }
    const found = meetings(files)
    expect(found.length).toBeGreaterThan(0)
    const expected = await answers(apart(files), options)
    for (const { word, at, files: met } of found) expect(await answers(met(), options), `${word}: ${at}`).toEqual(expected)
  })

  const next = below(660)
  const programs = some(recorded(), 12, next).map(({ name, files }) => ({ name, files, found: some(meetings(files), 3, next) }))
  it("finds the recorded programs", () => void expect(programs).toHaveLength(12))
  it.each(programs)("three meetings in $name", async ({ name, files, found }) => {
    const config = join(FIXTURES, name, "tsconfig.json")
    const expected = await answers(apart(files), {}, config)
    expect(Object.values(expected.outcomes)).toContain("extracted")
    for (const { word, at, files: met } of found) expect(await answers(met(), {}, config), `${word}: ${at}`).toEqual(expected)
  })
})

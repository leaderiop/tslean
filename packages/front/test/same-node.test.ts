import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/index.ts"
import { met } from "./support/moved-files.ts"
import type { Files } from "./support/moved-files.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-660: what the front end answers does not depend on where in its file a word stands. Two nodes of different files are two nodes, though
 * they have one kind and stand at one place. */

const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

const OPTIONS = { strict: true, target: "es2022", lib: ["es2022"], types: [], module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, noEmit: true }

/** What becomes of each declaration, and the entries of each module. */
async function answers(files: Files, options: object = {}): Promise<{ readonly outcomes: Readonly<Record<string, string>>; readonly entries: readonly string[] }> {
  const root = mkdtempSync(join(tmpdir(), "tslean-same-node-"))
  folders.push(root)
  const written = { "package.json": `{"type":"module"}`, "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, ...options }, include: ["*.ts"] }), ...files }
  for (const [name, text] of Object.entries(written)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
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

describe("a name is not its declaration in another file, though both stand at one place", () => {
  it.each(ROWS)("$name", async ({ declared, use, options }) => {
    const [d, meets, beside] = met(...declared, ...use)
    const [here, there] = [await answers({ "a.ts": STATE, "d.ts": d, "u.ts": meets }, options), await answers({ "a.ts": STATE, "d.ts": d, "u.ts": beside }, options)]
    expect(there.outcomes).toMatchObject({ "v:a.ts#S": "refused TSL-E244", "v:a.ts#read": "refused TSL-E217" })
    expect(here).toEqual(there)
  })
})

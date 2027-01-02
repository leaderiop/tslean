import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { API } from "typescript/unstable/sync"
import { afterAll, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-882: each question to the checker is a message to another process and back, which is most of the time of an extraction. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

type Ask = (this: unknown, method: string, options: unknown) => unknown
interface Asked { readonly checker: number; readonly method: string }

/** The questions to every checker that `work` opens. */
async function questionsOf(work: () => Promise<void>): Promise<readonly Asked[]> {
  const asked: Asked[] = []
  const prototype = API.prototype as unknown as { updateSnapshot: (this: { readonly client: { apiRequest: Ask } }, ...options: unknown[]) => unknown }
  const { updateSnapshot } = prototype
  const clients = new Set<unknown>()
  prototype.updateSnapshot = function (...options) {
    const { client } = this
    if (!clients.has(client)) {
      clients.add(client)
      const checker = clients.size
      const { apiRequest } = client
      client.apiRequest = function (method, given) {
        asked.push({ checker, method })
        return apiRequest.call(this, method, given)
      }
    }
    return updateSnapshot.apply(this, options)
  }
  try {
    await work()
  } finally {
    prototype.updateSnapshot = updateSnapshot
  }
  return asked
}

/** A program that calls a function out of a table, so that the method of the package is looked up in the second program too. The package has `count` more files, each imported by
 * the one before it. */
function projectWith(count: number): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-questions-"))
  scratch.push(root)
  const files: Record<string, string> = {
    "package.json": '{ "type": "module" }',
    "tsconfig.json": programConfig({ compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, noUncheckedIndexedAccess: true, noEmit: true, types: [] }, files: ["a.ts"] }),
    "a.ts": `import { make } from "pkg"
const table: Record<string, { readonly run: (n: number) => number }> = { a: { run: (n) => n + 1 } }
export const g = (k: string, n: number): number => table[k]?.run(n) ?? 0
export const f = (n: number): unknown => make(n).change((x) => x + 1)
export const h = (o: Record<string, number>, k: string): number => o[k] ?? 0
`,
    "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "main": "./index.js", "types": "./index.d.ts" }',
    "node_modules/pkg/index.js": "export const make = (n) => ({ change: (f) => f(n) })\n",
    "node_modules/pkg/index.d.ts": 'import type { N1 } from "./f1.js"\nexport interface Made { change(f: (n: number) => number): N1 }\nexport declare const make: (n: number) => Made\n',
  }
  for (let i = 1; i <= count; i++) files[`node_modules/pkg/f${i}.d.ts`] = i === count ? `export type N${i} = number\n` : `import type { N${i + 1} } from "./f${i + 1}.js"\nexport type N${i} = N${i + 1}\n`
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}
const extracted = (root: string) => async (): Promise<void> => void (await extractProgram(join(root, "tsconfig.json"), { repoRoot: root }))

it("where the imports of a package lead is one question to each program, however many files it has", async () => {
  const aboutPlaces = async (count: number): Promise<readonly [checkers: number, questions: number]> => {
    const asked = await questionsOf(extracted(projectWith(count)))
    return [new Set(asked.map(({ checker }) => checker)).size, asked.filter(({ method }) => /^getSymbols?At(?:Locations?|Positions?)$/.test(method)).length]
  }
  const few = await aboutPlaces(3)
  expect(few[0], "the packages are opened a second time").toBe(2)
  expect(await aboutPlaces(40)).toEqual(few)
})

/** A type of each form that an object can have, and whether it is a tuple or an array. */
const OBJECTS: Readonly<Record<string, readonly [type: string, is?: "tuple" | "array"]>> = {
  tuple: ["[1, 2]", "tuple"], readonlyTuple: ["readonly [1, 2]", "tuple"], emptyTuple: ["[]", "tuple"], openTuple: ["[1, ...2[]]", "tuple"], array: ["number[]", "array"], readonlyArray: ["readonly number[]", "array"], ofTuples: ["[1][]", "array"],
  mappedTuple: ["{ readonly [K in keyof [1, 2]]: string }"], mappedByName: ["Mapped<[1, 2]>", "tuple"], mappedArray: ["Mapped<number[]>", "array"],
  generic: ["Map<string, number>"], list: ["ReadonlySet<number>"], ownList: ["List"], literal: ["{ readonly a: 1 }"], empty: ["{}"], record: ["Record<string, number>"], call: ["(n: number) => number"], make: ["new () => object"], plain: ["Plain"], held: ["Held<1>"], ofClass: ["typeof Held"], module: ["typeof globalThis"], lookedUp: ["{ readonly a: [1] }"],
}

it("only a type reference is asked whether it is a tuple or an array, and the checker says no of every other object", async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-questions-"))
  scratch.push(root)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noEmit: true, types: [] }, files: ["a.ts"] }))
  writeFileSync(join(root, "a.ts"), `type Mapped<T> = { readonly [K in keyof T]: string }
interface List extends Array<number> {}
interface Plain { readonly a: 1 }
declare class Held<T> { readonly held: T }
${Object.entries(OBJECTS).map(([name, [type]]) => `export declare const ${name}: ${type}`).join("\n")}
`)
  const namesIn = (file: SourceFile): readonly Node[] =>
    file.statements.flatMap((statement) => (statement as unknown as { readonly declarationList?: { readonly declarations: ReadonlyArray<{ readonly name: Node }> } }).declarationList?.declarations.map(({ name }) => name) ?? [])
  const api = new API({ cwd: root })
  let references = 0
  try {
    const project = api.updateSnapshot({ openProjects: [join(root, "tsconfig.json")] }).getProjects()[0]!
    const names = namesIn(project.program.getSourceFile(join(root, "a.ts")) as unknown as SourceFile)
    expect(names.length).toBe(Object.keys(OBJECTS).length)
    for (const [index, [name, [, is]]] of Object.entries(OBJECTS).entries()) {
      const type = project.checker.getTypeAtLocation(names[index] as never)!
      const isReference = type.isTypeReference()
      if (isReference) references++
      expect([project.checker.isTupleType(type), project.checker.isArrayType(type)], name).toEqual([is === "tuple", is === "array"])
      expect(is === undefined || isReference, name).toBe(true)
    }
  } finally {
    api.close()
  }
  const facts: Record<string, string | undefined> = {}
  const asked = await questionsOf(async () =>
    withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
      for (const [index, name] of namesIn([...sourceFiles.values()][0]!).entries()) {
        const of = adapter.typeFacts(adapter.typeAt(name)!)
        facts[Object.keys(OBJECTS)[index]!] = of.has("tuple") ? "tuple" : of.has("array") ? "array" : undefined
      }
    }),
  )
  expect(facts).toEqual(Object.fromEntries(Object.entries(OBJECTS).map(([name, [, is]]) => [name, is])))
  expect(references).toBeLessThan(Object.keys(OBJECTS).length)
  expect(asked.filter(({ method }) => method === "isTupleType" || method === "isArrayType").length).toBe(2 * references)
})

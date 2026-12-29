import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { builtInAssumptions, builtInWrites, usersOf } from "../src/lower/changed-built-in.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-652: the search for who uses a changed built-in grows with the program and not with its square. Time says little on a busy machine, so the
 * lookups are counted: each question about a node or a constant is one in a `Map` or a `Set`, or reads the kind of a node. */
const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

const PACKAGE = {
  "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts" }',
  "node_modules/pkg/index.d.ts": "export declare function run(...o: unknown[]): number\n",
}
const FILES = 4
const CONSTRUCTORS = ["Date", "Map", "Set", "RegExp", "Promise", "WeakMap", "Array", "Error"]

/** `size` constants made by calls of a package, each of which names a constructor and the constant before or after it, and as many functions. */
function sources(size: number, writes: string): Readonly<Record<string, string>> {
  const file = (f: number): string => {
    const lines = Array.from({ length: size / FILES }, (_, i) => {
      const other = `c${f}_${i % 2 === 0 ? Math.min(i + 1, size / FILES - 1) : i - 1}`
      return `export const c${f}_${i}: number = run(() => ${other}, ${CONSTRUCTORS[i % CONSTRUCTORS.length]!})\nexport function f${f}_${i}(n: number): number { return n + c${f}_${i} }\n`
    })
    return `import { run } from "pkg"\n${lines.join("")}`
  }
  return { ...PACKAGE, ...Object.fromEntries(Array.from({ length: FILES }, (_, f) => [`a${f}.ts`, file(f)])), "w.ts": `import { run } from "pkg"\n${writes}\n;run\nexport {}\n` }
}

/** The lookups of both passes, and how many declarations each says something of. */
function lookups(size: number, writes: string): { readonly count: number; readonly users: number; readonly assumed: number } {
  const files = sources(size, writes)
  const root = mkdtempSync(join(tmpdir(), "tslean-changed-built-in-cost-"))
  folders.push(root)
  const compilerOptions = { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }
  for (const [name, text] of Object.entries({ ...files, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }) })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program, sourceFiles }) => {
    const inputs = { adapter, program, sourceFiles, repoRoot: root }
    const modules = Object.entries(files).filter(([path]) => path.startsWith("a")).map(([path, text]) => {
      let start = 0
      const functions = text.split("\n").flatMap((line) => {
        const span = { file: path, start, end: start + line.length, line: 1, column: 1 }
        start += line.length + 1
        const name = /^export (?:const|function) (\w+)/.exec(line)?.[1]
        return name === undefined ? [] : [{ id: `v:${path}#${name}`, name, span }]
      })
      return { path, functions, constants: [] }
    })
    const tsir = { modules } as unknown as TsirProgram
    const written = builtInWrites(inputs)
    let count = 0
    const counted = <T extends object>(on: T, name: "has" | "get" | "kind", accessor: boolean): (() => void) => {
      const own = Object.getOwnPropertyDescriptor(on, name)!
      const { get, value } = own as { readonly get?: () => unknown; readonly value?: (...args: unknown[]) => unknown }
      Object.defineProperty(on, name, accessor
        ? { ...own, get(this: unknown) { count++; return get!.call(this) } }
        : { ...own, value(this: unknown, ...args: unknown[]) { count++; return value!.apply(this, args) } })
      return () => { Object.defineProperty(on, name, own) }
    }
    let kinds: object = sourceFiles[0]!.statements[0]!
    while (!Object.hasOwn(kinds, "kind")) kinds = Object.getPrototypeOf(kinds) as object
    const restore = [counted(Map.prototype, "has", false), counted(Map.prototype, "get", false), counted(Set.prototype, "has", false), counted(kinds, "kind", true)]
    try {
      const users = usersOf(tsir, inputs, written.changes)
      const assumed = builtInAssumptions(tsir, inputs, written, new Set())
      return { count, users: users.length, assumed: assumed.length }
    } finally {
      for (const each of restore) each()
    }
  })
}

const NAMES = ["foo", "bar", "baz", "qux", "one", "two", "three", "four"]
const handed = (n: number): string => CONSTRUCTORS.slice(0, n).map((name) => `run(${name})`).join("\n")
const hidden = (n: number): string => `export const put = (o: any): void => { ${NAMES.slice(0, n).map((name) => `o.${name} = 1`).join("; ")} }`

describe("the lookups of who uses a changed built-in", () => {
  it.each([
    ["a member that the project changes", "(Math as any).abs = () => 7"],
    ["a constructor that a package is given", handed(1)],
    ["several of them", handed(8)],
    ["a write to an object that is not shown", hidden(1)],
    ["several kinds of write", hidden(8)],
  ])("grow about as the program: %s", (_, writes) => {
    const [small, large] = [lookups(80, writes), lookups(640, writes)]
    // (A row that finds nothing would count nothing.)
    expect(large.users + large.assumed).toBeGreaterThan(640)
    // Eight times the program.
    expect(large.count / small.count).toBeLessThan(10)
  })
})

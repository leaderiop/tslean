import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { builtInAssumptions, builtInWrites, usersOf } from "../src/lower/changed-built-in.ts"
import type { ChangeInputs } from "../src/lower/changed-built-in.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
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

/** Asks about a program of `files`, whose declarations are the exported constants and functions of each line in the files `a….ts`. */
function asked<T>(files: Readonly<Record<string, string>>, ask: (tsir: TsirProgram, inputs: ChangeInputs) => T): T {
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
    return ask(tsir, inputs)
  })
}

/** The same program under a checker that gives no answer about the names for which `lost` is true. */
function losing(inputs: ChangeInputs, lost: (name: string) => boolean): ChangeInputs {
  const isLost = (node: Node): boolean => node.kind === SyntaxKind.Identifier && lost((node as unknown as { readonly text: string }).text)
  const adapter = new Proxy(inputs.adapter, {
    get(on, name) {
      const value: unknown = Reflect.get(on, name)
      if (typeof value !== "function") return value
      return (...args: readonly unknown[]): unknown => {
        if ((name === "symbolAt" || name === "typesAt") && [args[0]].flat().some((node) => isLost(node as Node))) throw new CheckerPanicError(name)
        return Reflect.apply(value, on, args)
      }
    },
  })
  return { ...inputs, adapter }
}

/** The lookups of both passes, and how many declarations each says something of. */
function lookups(size: number, writes: string, lost: (name: string) => boolean = () => false): { readonly count: number; readonly users: number; readonly assumed: number } {
  return asked(sources(size, writes), (tsir, given) => {
    const written = builtInWrites(given)
    const inputs = losing(given, lost)
    let count = 0
    const counted = <T extends object>(on: T, name: "has" | "get" | "kind", accessor: boolean): (() => void) => {
      const own = Object.getOwnPropertyDescriptor(on, name)!
      const { get, value } = own as { readonly get?: () => unknown; readonly value?: (...args: unknown[]) => unknown }
      Object.defineProperty(on, name, accessor
        ? { ...own, get(this: unknown) { count++; return get!.call(this) } }
        : { ...own, value(this: unknown, ...args: unknown[]) { count++; return value!.apply(this, args) } })
      return () => { Object.defineProperty(on, name, own) }
    }
    let kinds: object = inputs.sourceFiles[0]!.statements[0]!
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
    ["a checker that fails on every constant of a file", hidden(1), (name: string) => name.startsWith("c0_")],
  ])("grow about as the program: %s", (_, writes, lost = () => false) => {
    const [small, large] = [lookups(80, writes, lost), lookups(640, writes, lost)]
    // (A row that finds nothing would count nothing.)
    expect(large.users + large.assumed).toBeGreaterThan(640)
    // Eight times the program.
    expect(large.count / small.count).toBeLessThan(10)
  })
  it.each([
    ["constructor that a package is given", handed],
    ["kind of write to an object that is not shown", hidden],
  ])("are not made again for each %s", (_, writes) => {
    expect(lookups(320, writes(8)).count / lookups(320, writes(1)).count).toBeLessThan(2)
  })
})

/** What is said of each declaration, in the order in which it is said: why it is refused, or if none is, what is assumed of it. `lost`: the names of which the checker cannot tell what they stand for, nor their type. */
function saidOf(lines: readonly string[], writes: string, lost: readonly string[] = [], more: Readonly<Record<string, string>> = {}): readonly string[] {
  const files = { ...PACKAGE, "a.ts": `import { run } from "pkg"\n${lines.join("\n")}\n;run\n`, ...more, "w.ts": `import { run } from "pkg"\n${writes}\n;run\nexport {}\n` }
  return asked(files, (tsir, inputs) => {
    const failing = losing(inputs, (name) => lost.includes(name))
    const written = builtInWrites(inputs)
    const refused = usersOf(tsir, failing, written.changes).map(({ message }) => message)
    const assumed = builtInAssumptions(tsir, failing, written, new Set()).filter(({ span }) => span.end > 0).map(({ note }) => note)
    return (refused.length > 0 ? refused : assumed).map((text) => text.replace(/^v:a2?\.ts#|,(?: and w\.ts:| which a place in ).*$/g, ""))
  })
}

describe("what is said of the users of a changed built-in", () => {
  const ABS = "(Math as any).abs = () => 7"
  it.each<[string, Parameters<typeof saidOf>, readonly string[]]>([
    ["the constants are taken in the order of the source, again from its start", [["export const a: any = [c]", "export const b: any = Math.abs(1)", "export const c: any = [b]", "export const d: any = [c]", "export function e(): any { return [a, d] }"], ABS], ["a uses `c`, which uses `b`, which uses `Math.abs` in line 3", "b uses `Math.abs` in line 3", "c uses `b`, which uses `Math.abs` in line 3", "d uses `c`, which uses `b`, which uses `Math.abs` in line 3", "e uses `d`, which uses `c`, which uses `b`, which uses `Math.abs` in line 3"]],
    ["a constant that uses several is said to use the first one taken", [["export const a: any = [c, b]", "export const b: any = Math.abs(1)", "export const c: any = Math.abs(2)"], ABS], ["a uses `b`, which uses `Math.abs` in line 3", "b uses `Math.abs` in line 3", "c uses `Math.abs` in line 4"]],
    ["a declaration names the first use that was found, not the first of its text", [["export const a: any = Math.abs(1)", "export function f(): any { return [a, Math.abs(2)] }"], ABS], ["a uses `Math.abs` in line 2", "f uses `Math.abs` in line 3"]],
    ["constants that use each other end", [["export const a: any = () => b", "export const b: any = [() => c, Math.abs(1)]", "export const c: any = [() => b]"], ABS], ["a uses `b`, which uses `Math.abs` in line 3", "b uses `Math.abs` in line 3", "c uses `b`, which uses `Math.abs` in line 3"]],
    ["a name that the checker lost can be any of the constants", [["export const a: any = Math.abs(1)", "export function f(): any { return lost }", "export function g(): any { return 1 }", "declare const lost: any"], ABS, ["lost"]], ["a uses `Math.abs` in line 2", "f uses `a`, which uses `Math.abs` in line 2"]],
    ["a constant whose own name it lost can be behind every name", [["export const lost: any = Math.abs(1)", "export const n: any = 1", "export function f(): any { return n }", "export function g(): any { return 1 }"], ABS, ["lost"]], ["lost uses `Math.abs` in line 2", "n uses `lost`, which uses `Math.abs` in line 2", "f uses `lost`, which uses `Math.abs` in line 2", "g uses `lost`, which uses `Math.abs` in line 2"]],
    ["two of these can each be the other", [["export const lost: any = Math.abs(1)", "export const gone: any = Math.abs(2)", "export function f(): any { return 1 }"], ABS, ["lost", "gone"]], ["lost uses `Math.abs` in line 2", "gone uses `Math.abs` in line 3", "f uses `lost`, which uses `Math.abs` in line 2"]],
    ["another file knows a constant by another name", [["export const a: any = Math.abs(1)"], ABS, [], { "a2.ts": 'import { a as other } from "./a"\nexport function f(): any { return other }\n' }], ["a uses `Math.abs` in line 2", "f uses `a`, which uses `Math.abs` in line 2"]],
    ["a constructor that a package is given", [["export const a: any = new Date()", "export function f(): any { return a }", "export function g(): any { return Map }"], "run(Date)"], ["a uses `Date` in line 2", "f uses `a`, which uses `Date` in line 2"]],
    ["a member that the checker cannot tell the owner of", [["const o: any = 1", "export function f(): any { return o.size }", "export function g(): any { return 1 }"], "run(Date)", ["size"]], ["f uses `Date` in line 3"]],
    ["a member of an object that is not shown, under a name, a key or no name", [["export function f(o: any): any { return o.size }", "export function g(o: any, k: string): any { return o[k] }", "export function h(o: any): any { return o.other }", "export function i(o: any[]): any { return `${o}` }", "export function j(o: any): any { return `${o}` }"], "export const put = (o: any): void => { o.size = 1; o.toString = 2 }"], ["f uses `size` of some built-in object in line 2", "g uses `size` of some built-in object in line 3", "i uses `size` of some built-in object in line 5", "j uses `size` of some built-in object in line 6", "h uses a built-in in line 4"]],
  ])("%s", (_, [lines, writes, lost, more], expected) => {
    expect(saidOf(lines, writes, lost, more)).toEqual(expected)
  })

  // The old search left out the name in the declaration by its place alone, and so the use in the other file.
  it("a use at the place where another file declares the constant is one like any other", () => {
    const other = 'import { b } from "./a"\nexport function f(): any { return b }\n'
    const first = 'import { run } from "pkg"\n'
    const [declared, used] = [`${first}export const`.length, other.indexOf(" b }\n")]
    for (const [away, writes] of [[0, "run(Date)"], [1, "run(Date)"], [0, ABS], [1, ABS]] as const) {
      const pad = `/*${"x".repeat(used - declared - "/**/\n".length + away)}*/`
      const constant = "export const b: any = [new Date(), Math.abs(1)]"
      expect(`${first}${pad}\n${constant}`.indexOf(" b:"), "the two names stand at one place").toBe(used + away)
      expect(saidOf([pad, constant], writes, [], { "a2.ts": other }).map((said) => said.split(" ")[0]), `${writes}, ${String(away)} characters away`).toEqual(["b", "f"])
    }
  })
})

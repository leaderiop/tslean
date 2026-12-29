import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { SyntaxKind as K } from "typescript/unstable/ast"
import { describe, expect, it, vi } from "vitest"
import { importsOf } from "../scripts/lib/test-record.mjs"
import { withSourceFiles } from "../scripts/mutation-guard-census.mjs"

/** T-P6-590: the reader of imports helps to decide which test results are used again. So TypeScript's own parser says what the imports of a text are, and the reader may miss none. */
vi.setConfig({ testTimeout: 120_000 })

const REPO = path.resolve(import.meta.dirname, "..")

interface Node {
  readonly kind: number
  readonly pos: number
  readonly end: number
  readonly text: string
  readonly isTypeOnly?: boolean
  readonly phaseModifier?: number
  readonly name?: Node
  readonly propertyName?: Node
  readonly initializer?: Node
  readonly elements?: readonly Node[]
  readonly namedBindings?: Node
  readonly importClause?: Node
  readonly exportClause?: Node
  readonly moduleSpecifier?: Node
  readonly moduleReference?: Node
  readonly expression?: Node
  readonly arguments?: readonly Node[]
  forEachChild(visit: (child: Node | undefined) => void): void
}
interface Import {
  readonly specifier: string
  readonly end: number
  readonly types: boolean
  readonly lazy: boolean
  /** Where the import itself begins, with the space before it. */
  readonly from: number
  /** What stands in the braces, as `importsOf` gives it; undefined where there are none. */
  readonly names?: readonly string[]
}

/** The imports that TypeScript sees in a text. */
function seenByTypeScript(file: Node): Import[] {
  const found: Import[] = []
  /** The braces of `const { a } = await import("x")`, by the call. */
  const taken = new Map<Node, Node>()
  const add = (from: Node, name: Node | undefined, types: boolean, lazy: boolean, braces?: Node) => {
    while (name !== undefined && [K.ParenthesizedExpression, K.AsExpression, K.SatisfiesExpression, K.NonNullExpression].includes(name.kind)) name = name.expression
    if (name?.kind !== K.StringLiteral && name?.kind !== K.NoSubstitutionTemplateLiteral) return
    const names = braces?.elements?.filter((each) => each.isTypeOnly !== true).map((each) => (each.propertyName ?? each.name)!.text)
    found.push({ specifier: name.text, end: name.end, types, lazy, from: from.pos, ...(names === undefined ? {} : { names }) })
  }
  /** What a call calls, without brackets: `import`, `import.defer`, `import.source`, `require`. */
  const loads = (callee: Node): "import" | "require" | null => {
    while (callee.kind === K.ParenthesizedExpression) callee = callee.expression!
    if (callee.kind === K.ImportKeyword || (callee.kind === K.MetaProperty && ["defer", "source"].includes(callee.name!.text))) return "import"
    return callee.kind === K.Identifier && callee.text === "require" ? "require" : null
  }
  const visit = (node: Node | undefined): void => {
    if (node === undefined) return
    if (node.kind === K.VariableDeclaration && node.name?.kind === K.ObjectBindingPattern && node.initializer?.kind === K.AwaitExpression) taken.set(node.initializer.expression!, node.name)
    if (node.kind === K.ImportDeclaration || node.kind === K.JSImportDeclaration) {
      const clause = node.importClause
      const bindings = clause?.namedBindings
      add(node, node.moduleSpecifier, clause?.phaseModifier === K.TypeKeyword, false, clause?.name === undefined && bindings?.kind === K.NamedImports ? bindings : undefined)
    } else if (node.kind === K.ExportDeclaration) add(node, node.moduleSpecifier, node.isTypeOnly === true, false, node.exportClause?.kind === K.NamedExports ? node.exportClause : undefined)
    else if (node.kind === K.ExternalModuleReference) add(node, node.expression, false, false)
    else if (node.kind === K.CallExpression) {
      const how = loads(node.expression!)
      if (how !== null) add(node, node.arguments?.[0], false, how === "import", taken.get(node))
    }
    node.forEachChild(visit)
  }
  visit(file)
  return found
}

/** Compares the reader with TypeScript over `texts`: what it misses, or says of an import that is not so; and how much both have seen. */
function compared(texts: ReadonlyMap<string, string>): { readonly wrong: string[]; readonly seen: number; readonly more: number; readonly named: number } {
  const wrong: string[] = []
  let [seen, more, named] = [0, 0, 0]
  withSourceFiles(texts, (get: (file: string) => Node) => {
    for (const [file, text] of texts) {
      const read = new Map(importsOf(text).map((each) => [each.end, each]))
      const right = seenByTypeScript(get(file))
      seen += right.length
      more += read.size - right.length
      for (const { specifier, end, types, lazy, from, names } of right) {
        const each = read.get(end)
        const say = (what: string) => wrong.push(`${file}: ${what}: ${JSON.stringify(text.slice(Math.max(0, end - 80), end))}`)
        if (each === undefined) say("missed")
        else if (each.specifier !== specifier) say(`read as ${each.specifier}`)
        else if (each.types && !types) say("taken for one of types only")
        else if (each.lazy !== lazy) say(lazy ? "an import() taken for another" : "taken for an import()")
        else if ((each.types || each.names !== null) && !lazy && (each.start < from || !/^\s*(?:im|ex)port\b/.test(text.slice(each.start, end)))) say(`begins at ${each.start}`)
        else if (each.names !== null) {
          named += 1
          if (JSON.stringify(each.names) !== JSON.stringify(names)) say(`names ${each.names.join()}`)
        }
      }
    }
  })
  return { wrong, seen, more, named }
}

/** Each form of an import; NAME stands for its module. */
const FORMS = [
  "import NAME", "import a from NAME", "import * as a from NAME", "import { a } from NAME", "import { a as b, type C, default as d } from NAME", "import { type A } from NAME", "import {} from NAME",
  "import a, { b } from NAME", "import a, * as b from NAME", "import type from NAME", "import type, { a } from NAME", "import from from NAME", "import { from } from NAME", "import {\n  a, // why\n  b,\n} from NAME",
  "import{a}from NAME", "import*as a from NAME", 'import { "a b" as c } from NAME', 'import a from NAME with { type: "json" }', "import defer * as a from NAME", "import a = require(NAME)", "export import a = require(NAME)",
  "import type A from NAME", "import type { A } from NAME", "import type * as A from NAME", "import type from from NAME", "import type A = require(NAME)",
  "export * from NAME", "export * as a from NAME", "export { a } from NAME", "export { a as b, type C } from NAME", "export {} from NAME", "export{a}from NAME", "export type { A } from NAME", "export type * from NAME", "export type * as A from NAME",
  "await import(NAME)", "const { a, b: c } = await import(NAME)", "export const { a } = await import(NAME)", "import(NAME).then(f)", "let { a = 1, b } = await import(NAME)", "const { a, ...b } = await import(NAME)", "const { a: { b } } = await import(NAME)", "const { a } = (await import(NAME)).b", "const { a } = await import(NAME) ?? c", "const { a } = import(NAME)", "import(NAME, {})", "const a = [import(NAME)]", "const { a } = await import(NAME).then(f)", "const { a } = await import(NAME)\n  .then(f)", "f(() => import(NAME))", "const a = require(NAME)",
  "import((NAME))", "import(NAME as string)", "import.defer(NAME)", "import.source(NAME)", "import /* ( */ NAME", "require?.(NAME)", "(require)(NAME)", "((require))((NAME))",
]
/** What can stand before it: every kind of statement, and pieces of text that look like an import. */
const BEFORE = [
  "", "a", "a()", "const a = 1", "let a", "var a, b", "const a = `x`", "const a = `${b}`", "const a = b\n  + c", "const a = /from \"/", "const a = b / c", "const a = '\"'", 'const a = "from"', "const from = 1", "const type = 1",
  "export type A = number", "export type A = { a: number }", "export type A<T> = T extends string ? 1 : 2", "export type A =\n  | 1\n  | 2", "export type A = typeof from", "type A = import(\"y\").B", "export type { A }", "export { a }", "export {}", "export interface A { a: number }", "interface A {}",
  "export default a", "export default function () {}", "export default class {}", "export = a", "export as namespace A", "export const a = 1", "export function f(): void {}", "export class A { a = 1 }", "export enum A { a }", "export declare const a: number", "declare module \"y\" {}", "declare module \"y\"", "declare global {}", "namespace A {}",
  "function f() {}", "async function* f() { yield 1 }", "class A { static { a } }", "abstract class A {}", "@a class A {}", "enum A {}", "if (a) b", "if (a) b; else c", "for (;;) a", "for (const a of b) c", "for (const a in b) c", "while (a) b", "do a; while (b)", "switch (a) { case 1: b }", "try { a } catch {}", "throw a", "a: b", "debugger", "{ a }", "'use strict'", "a++", "a = b", "a as B", "a satisfies B", "a!", "new A", "import.meta.url", "using a = b", "await a",
  "import type { A } from \"y\"", "import type A from \"y\"", "import \"y\"", "import a from 'y'", "const a = `\nimport type {\n`", "/*\nimport type {\n*/", "/*\nimport { a\n*/", "export * from \"y\"", "import a = B.C",
  "// from '", "// it's", "/* from \" */", "/* import type { */", "// import type a", "/** `import {` */", "#!/usr/bin/env node", "/// <reference types=\"y\" />", "const a = 'it\\'s from '", "const a = `from '`", "const a = \"import type { A }\"",
]
const BETWEEN = ["\n", ";\n", ";", " // why\n", " /* why */\n", "; /* why */ ", "\r\n", "\n\n  "]

describe("the reader of imports against TypeScript's parser", () => {
  it("each form after each kind of statement, however the two are parted", () => {
    const texts = new Map<string, string>()
    for (const [i, form] of FORMS.entries()) for (const [j, before] of BEFORE.entries()) for (const [k, between] of BETWEEN.entries()) texts.set(`${i}/${j}-${k}.mts`, `${before}${between}${form.replace("NAME", '"./x.ts"')}\n`)
    const { wrong, seen, named } = compared(texts)
    expect(wrong).toEqual([])
    // TypeScript has seen the import in nearly all of them, so there was something to miss.
    expect(seen).toBeGreaterThan(0.95 * texts.size)
    expect(named).toBeGreaterThan(5000)
  })

  it("each form with white space and comments between its words, other quotes, escapes, and something after it", () => {
    const texts = new Map<string, string>()
    const names = ["'./x.ts'", "`./x.ts`", '"./\\x61\\u0062\\u{63}\\.ts"', '"./a\\\nb.ts"', '"./x.ts?from=\'y\'"', '""', '"./é ü.ts"', "\"it's\""]
    const gaps = [" ", "\n", "\t", "/**/", " /* a * b **/ ", " // from \"y\"\n", "\n// it's\n\n", "\u00a0", "\u0085", "\u2028", "\ufeff", "/* from */ /* import type a */"]
    const after = ["", ";", "\n", " // why", ";import './y.ts'", "\nimport type { A } from './y.ts'", "\nfrom", "\n(a)", "\n[a]", "\n`a`"]
    for (const [i, form] of FORMS.entries()) {
      for (const [j, name] of names.entries()) texts.set(`${i}/n${j}.mts`, form.replace("NAME", name))
      for (const [j, gap] of gaps.entries()) {
        texts.set(`${i}/g${j}.mts`, form.replace("NAME", `${gap}"./x.ts"`))
        texts.set(`${i}/w${j}.mts`, form.replaceAll(" ", gap).replace("NAME", '"./x.ts"'))
      }
      for (const [j, rest] of after.entries()) texts.set(`${i}/a${j}.mts`, `${form.replace("NAME", '"./x.ts"')}${rest}`)
    }
    const { wrong, seen } = compared(texts)
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(0.95 * texts.size)
  })

  it("an import of values that ends a line which looks like the end of one of types is no import of types", () => {
    for (const text of ["const s = `\nimport type {\n`\nimport a // }\nfrom NAME", "/*\nimport type {\n*/ import a // }\nfrom NAME", "const s = '\\\nimport type {'\nimport a // }\nfrom NAME", "/*\nimport { a //*/ import b // }\nfrom NAME"]) {
      expect(compared(new Map([["a.mts", text.replace("NAME", '"./x.ts"')]])), text).toMatchObject({ wrong: [], seen: 1 })
      expect(importsOf(text.replace("NAME", '"./x.ts"')), text).toMatchObject([{ types: false, names: null }])
    }
  })

  it("an escape that stands for no character is left as it is", () => {
    expect(importsOf('import "\\u{ffffffff}"\nimport "\\u{110000}"\nimport "\\u{00010ffff}"\nimport "\\u{61}"').map(({ specifier }) => specifier)).toEqual(["u{ffffffff}", "u{110000}", "\u{10ffff}", "a"])
  })

  it("a long gap is read once, whatever follows it", () => {
    for (const gap of [`\n${"/".repeat(5000)}\n`, `\n${"//a".repeat(2000)}\n`, " ".repeat(50_000), "/**/".repeat(5000), "/*".repeat(5000)]) for (const rest of ["x", '"', '("']) importsOf(`import a from${gap}${rest}`)
    expect(importsOf(`import a from\n${"/".repeat(5000)}\n"./x.ts"`)).toHaveLength(1)
  })

  it("every source of this repository", () => {
    const files = execFileSync("git", ["ls-files", "-z", "--", ...["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"].map((end) => `*.${end}`)], { cwd: REPO, encoding: "utf8" }).split("\0").filter((file) => file !== "")
    // No text without one of these words has an import. A program in JavaScript is read as TypeScript, whose parser takes it too.
    const texts = new Map(files.map((file) => [file, readFileSync(path.join(REPO, file), "utf8")] as const).filter(([, text]) => /import|export|require/.test(text)).map(([file, text]) => [file.replace(/\.([mc]?)js(x?)$/, ".$1js.$1ts$2"), text]))
    const { wrong, seen } = compared(texts)
    expect(wrong).toEqual([])
    expect(texts.size).toBeGreaterThan(2000)
    expect(seen).toBeGreaterThan(5000)
  })
})

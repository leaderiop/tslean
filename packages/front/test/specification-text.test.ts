import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { commentsOf } from "../src/comments.ts"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-357: a specification, and a use of `@ts-ignore`, is a comment. A line of a template, of a block comment or of a JSX text that looks like
 * one was read as one: `TSL-E260` or `TSL-E261` for a program that has nothing wrong, and an assumption that nothing rests on. */

shareChecker()
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/specification-text"
const extracted = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: root }))

function inFile<A>(name: string, text: string, use: (project: Parameters<Parameters<typeof withProject>[1]>[0]) => A): A {
  const dir = mkdtempSync(join(tmpdir(), "tsl-comments-"))
  try {
    writeFileSync(join(dir, name), text)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", jsx: "preserve", types: [] }, files: [name] }))
    return withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, use)
  } finally {
    rmSync(dir, { recursive: true })
  }
}
/** What stands at each `//` comment of a file, up to the end of the line, and how many comments suppress. */
const read = (name: string, text: string): { readonly lines: readonly string[]; readonly suppressions: number } =>
  inFile(name, text, ({ sourceFiles }) => {
    const file = sourceFiles.find(({ fileName }) => fileName.endsWith(name))!
    const { lines, suppressions } = commentsOf(file)
    return { lines: [...lines].map((at) => /.*/.exec(file.text.slice(at))![0]), suppressions: suppressions.length }
  })

describe("a specification is a comment", () => {
  it("the texts of the fixture say nothing, and its one specification is kept", async () => {
    const { program } = await extracted()
    expect(program.diagnostics.filter(({ code }) => /^TSL-E26/.test(code))).toEqual([])
    const { functions, assumptions } = program.modules[0]!
    expect(functions.filter(({ specs }) => specs !== null).map(({ name, specs }) => [name, specs!.requires.length, specs!.ensures.length])).toEqual([["kept", 1, 1]])
    expect(assumptions.filter(({ k }) => k === "tsIgnore").map(({ span }) => span.line)).toEqual([20])
  })

  it.each([
    ["a template", "export const a = `\n//@ one\n`\n//@ two\n", ["//@ two"]],
    ["the code in a template", "export const a = (n: number) => `//@ one ${\n//@ two\nn /* //@ three */ + `${n //@ four\n}//@ five`} //@ six ${n}\n//@ seven`\n", ["//@ two", "//@ four"]],
    ["a block comment, also one of a declaration", "/*\n//@ one\n*/\n/**\n//@ two\n */\nexport const a = 1 //@ three\n", ["//@ three"]],
    ["a string and a regular expression", "export const a = ['//@ one', \"//@ two\", /[//@ three]/.source, /\\/\\/@/] //@ four\n", ["//@ four"]],
    ["a division", "export const a = (n: number) => n / 2 /n //@ one\n", ["//@ one"]],
    ["a comparison", "export const a = (n: number) => n <//@ one\n2\n", ["//@ one"]],
    ["an empty body, list and object", "export const a = () => {\n//@ one\n}\nexport const b = [\n//@ two\n], c = {\n//@ three\n}\n", ["//@ one", "//@ two", "//@ three"]],
    ["the first and the last line", "//@ one\nexport const a = 1\n//@ two", ["//@ one", "//@ two"]],
    ["the line behind `#!`", "#!/usr/bin/env node //@ one\n//@ two\nexport const a = 1\n", ["//@ two"]],
  ])("in %s", (_, text, lines) => {
    expect(read("a.ts", text).lines).toEqual(lines)
  })

  it("in JSX", () => {
    const text = `declare namespace JSX { interface IntrinsicElements { p: { readonly t?: string } } }
export const a = (n: number) => <p t="//@ one" //@ two
>
//@ three
{n //@ four
}//@ five<p //@ six
/> </p //@ seven
> //@ eight
`
    expect(read("a.tsx", text).lines).toEqual(["//@ two", "//@ four", "//@ six", "//@ seven", "//@ eight"])
  })

  it("in JSX, behind a string that ends with a backslash and in a closing tag", () => {
    const text = `declare namespace JSX { interface IntrinsicElements { p: { readonly t?: string } } }
export const a = <p t="\\" //@ one
></p>
export const b = <p><///@ two
p>
`
    expect(read("a.tsx", text).lines).toEqual(["//@ one", "//@ two"])
  })

  /** The checker has one text of a file, and another reading of the bytes gives another: longer, shorter or none. */
  const SPEC = "//@ requires n > 0\nexport const f = (n: number): number => n\n\n\t //@ requires n > 1\nexport const g = (n: number): number => n\n"
  const bytes = (...parts: readonly (string | readonly number[])[]): Uint8Array => new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...new TextEncoder().encode(part)] : part)))
  it.each<[string, Uint8Array]>([
    ["a byte order mark", bytes(`\uFEFF${SPEC}`)],
    ["two byte order marks", bytes(`\uFEFF\uFEFF${SPEC}`)],
    ["the bytes of a surrogate above", bytes("// x", [0xed, 0xa0, 0x80], `\n${SPEC}`)],
    ["a byte that is no UTF-8 above", bytes("// caf", [0xe9], `\n${SPEC}`)],
    ["UTF-16", bytes([0xff, 0xfe], [...SPEC].flatMap((c) => [c.charCodeAt(0), 0]))],
    ["a character of two units above", bytes(`// \u{1F600} é\n${SPEC}`)],
  ])("a file with %s keeps its specification", async (_, bytes) => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-comments-"))
    try {
      writeFileSync(join(dir, "a.ts"), bytes)
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", types: [] }, files: ["a.ts"] }))
      const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      expect(program.modules[0]!.functions.map(({ name, specs }) => [name, specs?.requires.length])).toEqual([["f", 1], ["g", 1]])
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})

describe("a comment that suppresses an error", () => {
  const isSuppressed = (above: string): boolean => inFile("a.ts", `${above}\nexport const wrong: number = "a"\n`, ({ errors }) => errors.length === 0)
  it.each([
    "// @ts-ignore", "//@ts-ignore", "/// @ts-ignore", "// @ts-ignore: a reason", "// @ts-expect-error", "// @ts-ignored", "/* @ts-ignore */", "/** @ts-ignore */", "/*\n * @ts-ignore\n */", "/*\n @ts-ignore */", "/* a\n * @ts-ignore */",
    "//// @ts-ignore", "// see @ts-ignore", "// @TS-IGNORE", "/* see @ts-ignore */", "/* @ts-ignore\n */", "export const t = `\n// @ts-ignore`", "export const t = `\n// @ts-ignore\n`", "export const t = '// @ts-ignore'", "// @ts-ignore\n", "// @ts-ignore\n// more",
    "//\t@ts-ignore", "//\u00A0@ts-ignore", "//* @ts-ignore", "/*\n\u00A0@ts-ignore */", "/*\n *\u00A0@ts-ignore */", "//\f@ts-ignore", "/*\n\t*\t@ts-ignore */", "/*\n\f@ts-ignore */", "/** * @ts-ignore */", "/*/ @ts-ignore */", "/***/ // @ts-ignore", "/* @ts-ignore */ /* b */", "/* a\r@ts-ignore */", "/* a\u2028@ts-ignore */", "// @ts-nocheck-this", "// @ ts-ignore", "// * @ts-ignore", "// / @ts-ignore", "/* * @ts-ignore */", "/*\n * * @ts-ignore */", "/*\n  // @ts-ignore */",
  ])("%j is counted where the checker takes it for one", (above) => {
    expect(read("a.ts", `${above}\nexport const a = 1\n`).suppressions > 0).toBe(isSuppressed(above))
  })
})

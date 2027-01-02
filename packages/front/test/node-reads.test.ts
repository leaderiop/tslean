import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { withProject } from "../src/project.ts"
import { compilerProgram } from "../src/tsapi/compiler-program.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { Programs } from "./support/many-programs.ts"
import { programConfig } from "./support/program-config.ts"
import { OF_MORE_FILES, OF_ONE_FILE } from "./support/silenced-programs.ts"
import { WrittenFiles } from "./support/written-files.ts"

/** T-P6-860: a file that Node does not read or does not join is refused, also where a comment silences what TypeScript says of it, and where TypeScript says nothing. */

shareChecker()

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))

/** Node as it is started plainly. With an `--import` in NODE_OPTIONS, which the recorder of the gate sets, Node 26 takes CommonJS files that it refuses otherwise. */
const node = (args: readonly string[], options: { readonly input?: string } = {}): ReturnType<typeof runCommand> => runCommand(process.execPath, args, { ...options, env: { ...process.env, NODE_OPTIONS: "" } })

/** Which of the groups Node does not load. Each file is made a module, or the function of a CommonJS file, and joined with what it imports; nothing of it runs. */
const JUDGE = `
const { SourceTextModule, compileFunction } = require("node:vm"), { existsSync, readFileSync } = require("node:fs"), { dirname, join } = require("node:path")
const [out, format] = process.argv.slice(1)
async function load(first) {
  if (format === "cjs") return void compileFunction(readFileSync(first, "utf8"), ["exports", "require", "module", "__filename", "__dirname"])
  const read = new Map()
  const moduleOf = (path) => {
    if (!existsSync(path)) throw new Error("no file " + path)
    if (!read.has(path)) read.set(path, new SourceTextModule(readFileSync(path, "utf8")))
    return read.get(path)
  }
  await moduleOf(first).link((name) => moduleOf(join(dirname(first), name)))
}
(async () => {
  const unread = []
  for (const [group, files] of JSON.parse(readFileSync(0, "utf8"))) for (const file of files) try { await load(join(out, file)) } catch (error) { if (error.name === "SyntaxError") { unread.push([group, error.message]); break } }
  console.log(JSON.stringify(unread))
})()`

describe("each program that Node does not load is refused, with `// @ts-ignore` over every line", () => {
  const programs = new Programs("tsl-node-reads-")
  const groups = [...OF_ONE_FILE.map((text) => ({ "a.ts": text })), ...OF_MORE_FILES].map((files) => ({ ...files, "m.ts": "const m: number = 1\nexport { m }\nexport default m" }))
  const namesOf = (group: number): readonly string[] => Object.keys(groups[group]!).map((name) => `g${group}/${name}`)
  const groupOf = (file: string): number => Number(/^g(\d+)\//.exec(file)![1])
  it.each<[string, object, number]>([
    ["esnext", {}, 650],
    ["es2021", { target: "es2021" }, 600],
    ["the older decorators", { experimentalDecorators: true }, 630],
    ["every import kept", { verbatimModuleSyntax: true }, 740],
    ["cjs", { module: "commonjs" }, 460],
  ])("%s", (format, options, least) => {
    const all = { target: "esnext", module: "esnext", moduleResolution: "bundler", lib: ["esnext"], strict: true, types: [], rewriteRelativeImportExtensions: true, noEmitOnError: false, ...options }
    programs.write("package.json", format === "cjs" ? "{}" : '{"type":"module"}')
    for (const [group, files] of groups.entries()) for (const [name, text] of Object.entries(files)) programs.write(`g${group}/${name}`, `${text}\nexport {}\n`.replace(/^(?=.)/gm, "// @ts-ignore\n"))
    // An error that no comment silences hides the later questions of the whole project, and a refused file can hide those about another one.
    const [inWords, refused] = [new Set<number>(), new Set<number>()]
    for (;;) {
      programs.choose(groups.flatMap((_, group) => (inWords.has(group) || refused.has(group) ? [] : namesOf(group))), all)
      const now = programs.refusals()
      if (now.length === 0) break
      for (const { file, code } of now) (code === "TSL-E001" ? inWords : refused).add(groupOf(file))
    }
    const asked = groups.flatMap((_, group) => (inWords.has(group) ? [] : [group]))
    programs.choose(asked.flatMap(namesOf), all)
    const written = new Set(programs.compile())
    const input = JSON.stringify(asked.map((group) => [group, namesOf(group).map((name) => name.replace(/ts$/, "js")).filter((name) => written.has(name))]))
    const { code, stdout, stderr } = node(["--no-warnings", "--experimental-vm-modules", "-e", JUDGE, programs.out, format], { input })
    expect(code, stderr).toBe(0)
    const unread = JSON.parse(stdout) as ReadonlyArray<readonly [group: number, message: string]>
    expect(unread.filter(([group]) => !refused.has(group)).map(([group, message]) => [groups[group], message])).toEqual([])
    expect(unread.length).toBeGreaterThan(least)
    // A program that Node loads is accepted too.
    expect(asked.length - refused.size).toBeGreaterThan(300)
  }, 300_000)
})

describe("what Node says, in the place where it stands in the source", () => {
  const files = new WrittenFiles("tsl-node-says-")
  const OPTIONS = { target: "es2022", module: "nodenext", lib: ["es2022"], strict: true, types: [], noEmit: true }
  const errorsOf = (folder: string, texts: Readonly<Record<string, string>>, options: object = {}): readonly string[] => {
    for (const [name, text] of Object.entries({ "package.json": '{"type":"module"}', ...texts })) files.write(`${folder}/${name}`, text)
    files.write(`${folder}/tsconfig.json`, programConfig({ compilerOptions: { ...OPTIONS, ...options }, files: Object.keys(texts).filter((name) => /\.[cm]?[jt]sx?$/.test(name)) }))
    return withProject({ repoRoot: join(files.root, folder), tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span }) => `${span.file}:${span.line}:${span.column} ${code} ${message}`))
  }
  const REGEX = /^a\.ts:4:\d+ TSL-E015 Syntax that Node does not read: SyntaxError: Invalid regular expression: .*, says Node \d+\.\d+\.\d+ of the JavaScript that the compiler writes\. Node loads nothing of this file\.$/
  const TEXT = "type T = 1\ninterface I { a: T }\n// @ts-ignore\nexport const f = (x: I, y?: T): RegExp => /(/"

  it("in a module, and in a file with an enum that the compiler writes as more lines", () => {
    expect(errorsOf("module", { "a.ts": TEXT, "b.ts": "export enum E { A, B, C }" })).toEqual([expect.stringMatching(REGEX)])
    const [line] = errorsOf("lines", { "a.ts": `enum E { A, B, C }\n\n${TEXT.split("\n").slice(2).join("\n")}`.replace("x: I, y?: T", "x: E") })
    expect(line).toMatch(REGEX)
  })
  it("in a CommonJS file", () => {
    expect(errorsOf("commonjs", { "package.json": "{}", "a.ts": TEXT })).toEqual([expect.stringMatching(REGEX)])
  })
  it("after characters that end a line for the compiler and not for every program", () => {
    const text = TEXT.replace("type T = 1\n", 'type T = "\u2028é𝒳"\r\ntype U = 1\r').replace("/(/", "/(/\nexport const last = 1\n")
    const column = /y\?: T\): RegExp => /.exec(text)
    if (column === null) throw new Error("the text has no regular expression")
    const before = text.slice(0, column.index + column[0].length)
    expect(errorsOf("separator", { "a.ts": text })).toEqual([expect.stringMatching(new RegExp(`^a\\.ts:6:${before.length - before.lastIndexOf("\n")} TSL-E015 .*Invalid regular expression`))])
  })
  it("in a function that Node reads only when it is called", () => {
    expect(errorsOf("lazy", { "a.ts": "export function f(): unknown {\n  return class { m() { return () => {\n// @ts-ignore\nreturn /(/ } } }\n}" })).toEqual([expect.stringMatching(REGEX)])
  })
  it("in JSX that is left for another program, nothing", () => {
    for (const jsx of ["preserve", "react-native"]) expect(errorsOf(jsx, { "a.tsx": "declare const React: any\ndeclare global { namespace JSX { interface IntrinsicElements { p: {} } } }\nexport const a: unknown = <p>1</p>" }, { jsx })).toEqual([])
  })
  it("of a program that holds a source map in a text", () => {
    expect(errorsOf("map", { "a.ts": `${TEXT}\nexport const map = \`\n//# sourceMappingURL=data:application/json;base64,e30=\n\`` })).toEqual([expect.stringMatching(REGEX)])
  })
  it("with options that forbid to write, that write elsewhere, or that write other files too", () => {
    for (const [index, options] of [
      { allowImportingTsExtensions: true }, { noEmit: false, emitDeclarationOnly: true, declaration: true, outDir: "../elsewhere" }, { noEmit: false, composite: true, declarationMap: true }, { noEmit: false, incremental: true, sourceMap: true },
      { isolatedDeclarations: true, declaration: true }, { noEmitOnError: true }, { rootDir: "." }, { inlineSources: true, inlineSourceMap: true }, { rewriteRelativeImportExtensions: true },
    ].entries()) expect(errorsOf(`options-${index}`, { "a.ts": TEXT, "b.ts": "export const b: number = 1" }, options), JSON.stringify(options)).toEqual([expect.stringMatching(REGEX)])
  })
  /** Every option of the compiler that writes a file or says where, with a file that the compiler itself then writes. (`generateCpuProfile` and `pprofDir` write nothing from a tsconfig.) */
  const WRITING: readonly (readonly [options: object, written: string])[] = [
    [{ generateTrace: "trace" }, "trace/trace.json"], [{ generateCpuProfile: "cpu.prof" }, "a.js"], [{ pprofDir: "pprof" }, "a.js"],
    [{ incremental: true }, "tsconfig.tsbuildinfo"], [{ incremental: true, tsBuildInfoFile: "kept.tsbuildinfo" }, "kept.tsbuildinfo"], [{ composite: true }, "tsconfig.tsbuildinfo"],
    [{ declaration: true }, "a.d.ts"], [{ declaration: true, declarationDir: "types" }, "types/a.d.ts"], [{ declaration: true, declarationMap: true }, "a.d.ts.map"], [{ declaration: true, emitDeclarationOnly: true }, "a.d.ts"],
    [{ outDir: "out" }, "out/a.js"], [{ sourceMap: true }, "a.js.map"], [{ sourceMap: true, mapRoot: "maps" }, "a.js.map"], [{ sourceMap: true, sourceRoot: "sources" }, "a.js.map"], [{ inlineSourceMap: true }, "a.js"],
    [{ generateTrace: "trace", composite: true, tsBuildInfoFile: "kept.tsbuildinfo", declarationDir: "types", declarationMap: true, sourceMap: true, outDir: "out" }, "trace/trace.json"],
  ]
  /** Each file and folder below this one, with when it was last written, and what a file holds. */
  const below = (folder: string): readonly string[] =>
    readdirSync(join(files.root, folder), { withFileTypes: true }).flatMap((entry) => {
      const path = join(files.root, folder, entry.name)
      const at = `${folder}/${entry.name} ${statSync(path, { bigint: true, throwIfNoEntry: false })?.ctimeNs}`
      return entry.isDirectory() ? [at, ...below(`${folder}/${entry.name}`)] : [`${at} ${readFileSync(path, "utf8")}`]
    }).sort()
  it.each(WRITING)("with %j, and the folder of the project is as it was", (options, written) => {
    const folder = `writing-${WRITING.findIndex(([each]) => each === options)}`
    const texts = { "a.ts": TEXT, "b.ts": "export const b: number = 1" }
    // `errorsOf` writes the same texts, so it leaves these files alone.
    for (const [file, text] of Object.entries({ "package.json": '{"type":"module"}', ...texts, "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, noEmit: false, ...options }, files: Object.keys(texts) }) })) files.write(`${folder}/${file}`, text)
    const before = below(folder)
    expect(errorsOf(folder, texts, { noEmit: false, ...options })).toEqual([expect.stringMatching(REGEX)])
    expect(below(folder)).toEqual(before)
    // So the option would have written here.
    node([TSC, "-p", join(files.root, folder), "--noCheck"])
    expect(statSync(join(files.root, folder, written), { bigint: true, throwIfNoEntry: false })).toBeDefined()
  })
  it("with `outFile`, which TypeScript refuses before anything is written", () => {
    files.write("one/a.ts", TEXT)
    files.write("one/tsconfig.json", programConfig({ compilerOptions: { ...OPTIONS, noEmit: false, outFile: "all.js" }, files: ["a.ts"] }))
    const before = below("one")
    expect(withProject({ repoRoot: join(files.root, "one"), tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ typescriptCode }) => typescriptCode))).toContain(5102)
    expect(below("one")).toEqual(before)
  })
  it("in a file of a project that this one references, with the options of that one", () => {
    files.write("referring/below/tsconfig.json", programConfig({ compilerOptions: { ...OPTIONS, noEmit: false, composite: true, outDir: "out", generateTrace: "trace" }, files: ["c.ts"] }))
    files.write("referring/below/c.ts", TEXT)
    files.write("referring/below/out/c.d.ts", "export declare const f: (x: {\n    a: 1;\n}, y?: 1) => RegExp;\n")
    files.write("referring/package.json", '{"type":"module"}')
    files.write("referring/a.ts", 'import { f } from "./below/c.js"\nexport const g: unknown = f')
    files.write("referring/tsconfig.json", programConfig({ compilerOptions: OPTIONS, files: ["a.ts"], references: [{ path: "./below" }] }))
    const before = below("referring")
    const errors = withProject({ repoRoot: join(files.root, "referring"), tsconfig: "tsconfig.json" }, (project) => project.errors.map(({ code, span }) => `${span.file}:${span.line} ${code}`))
    expect(errors).toEqual(["below/c.ts:4 TSL-E015"])
    expect(below("referring")).toEqual(before)
  })
  it("in a file that only the options of such a project leave as Node does not read it: the target of this one would write its decorator as a call", () => {
    files.write("newer/below/tsconfig.json", programConfig({ compilerOptions: { ...OPTIONS, target: "esnext", noEmit: false, composite: true, outDir: "out" }, files: ["c.ts"] }))
    files.write("newer/below/c.ts", "const mark = (_: unknown, _of: unknown): void => {}\nexport class C { @mark m(): void {} }")
    files.write("newer/below/out/c.d.ts", "export declare class C {\n    m(): void;\n}\n")
    files.write("newer/package.json", '{"type":"module"}')
    files.write("newer/a.ts", 'import { C } from "./below/c.js"\nexport const g: unknown = C')
    files.write("newer/tsconfig.json", programConfig({ compilerOptions: OPTIONS, files: ["a.ts"], references: [{ path: "./below" }] }))
    const errors = withProject({ repoRoot: join(files.root, "newer"), tsconfig: "tsconfig.json" }, (project) => project.errors.map(({ code, message, span }) => `${span.file}:${span.line} ${code} ${message}`))
    expect(errors).toEqual([expect.stringMatching(/^below\/c\.ts:2 TSL-E015 Syntax that Node does not read: SyntaxError: .*, says Node /)])
  })
  // Node takes the mark away from a module only, so in a CommonJS file the `#!` after it is no comment.
  it.each([
    ["CommonJS", "a.cjs", "\uFEFF#!/usr/bin/env node\nexports.a = 1\n", { allowJs: true, checkJs: true }, false],
    ["a module", "a.mjs", "\uFEFF#!/usr/bin/env node\nexport const a = 1\n", { allowJs: true, checkJs: true }, true],
    ["CommonJS that the compiler writes with a mark", "a.cts", "#!/usr/bin/env node\nconst a = 1\nexport = a\n", { emitBOM: true }, false],
    ["a module that it writes with a mark", "a.mts", "#!/usr/bin/env node\nexport const a = 1\n", { emitBOM: true }, true],
    ["CommonJS with a mark and no such line", "b.cts", "const a = 1\nexport = a\n", { emitBOM: true }, true],
  ])("with a mark of the order of bytes before a `#!` line, as Node does: %s", (name, file, text, options, isRead) => {
    const folder = `mark-${name.replaceAll(" ", "-")}`
    expect(errorsOf(folder, { [file]: text }, options)).toEqual(isRead ? [] : [expect.stringMatching(new RegExp(`^${file.replace(".", "\\.")}:1:\\d+ TSL-E015 .*SyntaxError: Invalid or unexpected token`))])
    node([TSC, "-p", join(files.root, folder), "--noCheck", "--noEmit", "false", "--outDir", join(files.root, folder, "out")])
    // JavaScript runs as it stands.
    const ran = file.endsWith("ts") ? join("out", file.replace("ts", "js")) : file
    expect(node([join(files.root, folder, ran)]).code === 0).toBe(isRead)
  })
  describe("in JavaScript of the project, which Node can be given itself", () => {
    const JAVASCRIPT = { allowJs: true, checkJs: true }
    const inNode = (folder: string, file: string): boolean => node(["--check", join(files.root, folder, file)]).code === 0
    const D = "/** @type {any} */\nconst d = (/** @type {any} */ _, /** @type {any} */ _c) => {}\n"
    it.each<[string, Readonly<Record<string, string>>, object, readonly string[]]>([
      ["a decorator, which the compiler writes as a call", { "a.js": `${D}export class A { @d m() {} }` }, {}, ["a.js:3:18 TSL-E015 Syntax that Node does not read: a decorator. Node loads nothing of this file."]],
      ["the same, where the compiler writes files", { "a.js": `${D}export class A { @d m() {} }` }, { noEmit: false, outDir: "out" }, ["a.js:3:18 TSL-E015 Syntax that Node does not read: a decorator. Node loads nothing of this file."]],
      ["a decorator of the older kind", { "a.js": `${D}export class A { @d m() {} }` }, { experimentalDecorators: true }, ["a.js:3:18 TSL-E015 Syntax that Node does not read: a decorator. Node loads nothing of this file."]],
      ["an accessor field", { "a.js": "export class B { accessor x = 1 }" }, {}, ["a.js:1:18 TSL-E015 Syntax that Node does not read: an accessor field. Node loads nothing of this file."]],
    ])("%s", (name, texts, options, errors) => {
      const folder = `js-${name.replaceAll(/\W+/g, "-")}`
      expect(errorsOf(folder, texts, { ...JAVASCRIPT, ...options })).toEqual(errors)
      expect(inNode(folder, "a.js")).toBe(false)
    })
    it("a `using`, which Node 22 does not read", () => {
      expect(errorsOf("js-using", { "a.js": "export function f() { using x = null; return x }" }, { ...JAVASCRIPT, lib: ["esnext"] })).toEqual(["a.js:1:23 TSL-E015 Syntax that Node does not read: a `using` declaration. Node 22 loads nothing of this file."])
    })
    it("what only Node itself says, by the place in the file", () => {
      const said = errorsOf("js-says", { "a.js": "export const a = 1\n// @ts-ignore\nexport const r = /(/" }, JAVASCRIPT)
      expect(said).toEqual([expect.stringMatching(/^a\.js:3:\d+ TSL-E015 Syntax that Node does not read: SyntaxError: Invalid regular expression: .*, says Node \d+\.\d+\.\d+ of the file as it stands\. Node loads nothing of this file\.$/)])
      expect(inNode("js-says", "a.js")).toBe(false)
    })
    it("of an export in a file that is said to be CommonJS, only the entry that names it, and of an `import.meta` there an error", () => {
      const noteOf = (folder: string): string | undefined => withProject({ repoRoot: join(files.root, folder), tsconfig: "tsconfig.json" }, ({ filesNote }) => filesNote?.replace(/^.*?ASSUMED\): /, ""))
      for (const [file, manifest, because, wayOut] of [
        ["a.cjs", "{}", "its ending says that it is CommonJS", "the ending .mjs"],
        ["a.js", '{"type":"commonjs"}', 'package.json says "type": "commonjs"', '"type": "module"'],
      ] as const) for (const [index, options] of [{}, { noEmit: false, outDir: "out" }, { module: "commonjs", moduleResolution: "bundler" }, { module: "esnext", moduleResolution: "bundler" }].entries()) {
        const folder = `js-said-${file}-${index}`
        expect(errorsOf(folder, { [file]: "export const a = 1", "package.json": manifest }, { ...JAVASCRIPT, ...options }), folder).toEqual([])
        // The compiler writes CommonJS, but for an `a.js` under `esnext`.
        expect(noteOf(folder), folder).toBe(`Node itself does not load ${file}: there is \`import\` or \`export\` in it, and ${because}. The result holds only for a program that a bundler${index === 3 && file === "a.js" ? "" : " or the compiler"} has made; with ${wayOut} Node loads it`)
        expect(inNode(folder, file), folder).toBe(false)
      }
      expect(errorsOf("js-meta", { "a.js": "// @ts-ignore\nvoid import.meta.url", "package.json": '{"type":"commonjs"}' }, { ...JAVASCRIPT, module: "esnext", moduleResolution: "bundler" })).toEqual([expect.stringMatching(/^a\.js:2:\d+ TSL-E015 .* of the file as it stands\./)])
    })
    it("nothing, where Node loads the file: also CommonJS that is called a module by an option, a module that the compiler makes CommonJS of, and a file with a mark of the order of bytes", () => {
      for (const [folder, text, manifest, options] of [
        ["js-force", "/** @param {number} await */\nfunction f(await) { return 1 }\nmodule.exports = { f }", "{}", { moduleDetection: "force" }],
        ["js-becomes-cjs", "export const a = 1", '{"type":"module"}', { module: "commonjs", moduleResolution: "bundler" }],
        ["js-no-type", "export const a = 1", "{}", { module: "commonjs", moduleResolution: "bundler" }],
        ["js-mark", "\uFEFF#!/usr/bin/env node\nexport const a = 1", '{"type":"module"}', {}],
      ] as const) {
        expect(errorsOf(folder, { "a.js": text, "package.json": manifest }, { ...JAVASCRIPT, ...options }), folder).toEqual([])
        if (!folder.endsWith("mark")) expect(inNode(folder, "a.js"), folder).toBe(true)
      }
    })
    it("nothing of JSX, which another program makes JavaScript of", () => {
      const REACT = { "r.d.ts": "declare const React: any\ndeclare namespace JSX { interface IntrinsicElements { p: {} } }" }
      expect(errorsOf("js-jsx", { ...REACT, "a.js": "export const a = <p>1</p>" }, { ...JAVASCRIPT, jsx: "react" })).toEqual([])
    })
  })
  it("also where the program that runs ts-lean has options for Node of its own", () => {
    vi.stubEnv("NODE_OPTIONS", "--import=data:text/javascript,console.log(1)")
    try {
      expect(errorsOf("options-of-node", { "a.ts": TEXT })).toEqual([expect.stringMatching(REGEX)])
      // With that option Node 26 itself takes this file.
      expect(errorsOf("options-of-node-mark", { "a.cjs": "\uFEFF#!/usr/bin/env node\nexports.a = 1\n" }, { allowJs: true, checkJs: true })).toEqual([expect.stringMatching(/^a\.cjs:1:\d+ TSL-E015 .*SyntaxError: Invalid or unexpected token/)])
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe("a name that Node gives to every CommonJS file (G0-10 of T-P6-857)", () => {
  const programs = new Programs("tsl-wrapper-")
  const NAMES = ["exports", "require", "module", "__filename", "__dirname"]
  const AT_TOP: Readonly<Record<string, (name: string) => string>> = {
    "const": (name) => `const ${name} = 1`, "let": (name) => `let ${name} = 1`, "class": (name) => `class ${name} {}`, "a pattern": (name) => `const { a: [${name}] } = { a: [1] }`,
    "var": (name) => `var ${name} = 1`, "var without a value": (name) => `var ${name}: unknown`, "var in a block": (name) => `{ var ${name} = 1 }`, "var of a loop": (name) => `for (var [${name}] of [[1]]) {}`,
    "function": (name) => `function ${name}() {}`, "enum": (name) => `enum ${name} { A }`, "namespace": (name) => `namespace ${name} { export const q = 1 }`, "an escape": (name) => `const \\u{${name.codePointAt(0)!.toString(16)}}${name.slice(1)} = 1`,
    "import * as": (name) => `import * as ${name} from "./m.js"\nexport const own: unknown = ${name}`, "import =": (name) => `import ${name} = require("./m.js")\nexport const own: unknown = ${name}`,
  }
  const ELSEWHERE: Readonly<Record<string, (name: string) => string>> = {
    "a block": (name) => `{ const ${name} = 1 }`, "a loop": (name) => `for (const ${name} of [1]) {}`, "a parameter": (name) => `function f(${name}: number) { return ${name} }`, "var in a function": (name) => `function f() { { var ${name} = 1 } return ${name} }`,
    "a type": (name) => `type ${name} = 1`, "declare": (name) => `declare const ${name}: unknown`, "a namespace": (name) => `namespace N { var ${name} = 1; export const q = ${name} }`, "a key": (name) => `const o = { ${name}: 1 }`,
    "a catch": (name) => `try {} catch (${name}) {}`, "a static block": (name) => `class K { static { var ${name} = 1 } }`, "an import by name": (name) => `import { ${name} } from "./m.js"\nexport const own: unknown = ${name}`,
  }
  const rows = (forms: typeof AT_TOP): ReadonlyArray<readonly [what: string, text: string]> => NAMES.flatMap((name) => Object.entries(forms).map(([form, make]) => [`${form}: ${name}`, make(name)] as const))
  const refusedOf = (texts: ReadonlyArray<readonly [string, string]>, type: string): readonly string[] => {
    programs.write("package.json", JSON.stringify({ type }))
    programs.write("m.ts", `${NAMES.map((name) => `const a_${name} = 1\nexport { a_${name} as ${name} }`).join("\n")}\n`)
    for (const [index, [, text]] of texts.entries()) programs.write(`w${index}.ts`, `${text}\nexport const last = 1\n`)
    programs.choose(["m.ts", ...texts.map((_, index) => `w${index}.ts`)], { target: "es2022", module: "nodenext", lib: ["es2022"], strict: true, types: [], noEmit: true })
    return programs.refusals().map(({ file, code }) => `${texts[Number(file.slice(1, -3))]![0]} ${code}`).sort()
  }
  it("is refused at the top of the file, whatever declares it", () => {
    expect(refusedOf(rows(AT_TOP), "commonjs")).toEqual(rows(AT_TOP).map(([what]) => `${what} TSL-E015`).sort())
  })
  it("is no matter elsewhere in the file, and for a type", () => {
    expect(refusedOf(rows(ELSEWHERE), "commonjs")).toEqual([])
  })
  it("is a name like another one in an ES module", () => {
    expect(refusedOf([...rows(AT_TOP).filter(([what]) => !what.startsWith("import =")), ...rows(ELSEWHERE)], "module")).toEqual([])
  })
})

/** Every error that the compiler has, TypeScript 7.0.2. Of each was asked whether it can stand, under a comment, over a program that Node does not load, or that runs as another one:
 * Node answers the first for the text of a file, `unlinked-names.ts` for the names of other files, and the lists of TSL-E013 in `project.ts` the second. */
const JUDGED = `
  1002-1003 1005-1007 1009-1022 1024-1025 1028-1031 1034-1036 1038-1040 1042 1044 1046-1049 1051-1056 1058-1066 1068-1071 1079 1084 1089-1111 1113-1121
  1123-1132 1134-1142 1144-1149 1155-1156 1160-1166 1168-1200 1202-1203 1205-1207 1209-1216 1218 1221-1255 1257-1295 1300 1308-1309 1312-1335 1337-1341
  1343-1369 1375-1382 1385-1390 1392-1443 1448-1451 1453-1461 1463-1464 1470-1549 2015 2200-2212 2300-2332 2334-2341 2343-2359 2362-2379 2383-2420
  2422-2423 2425-2428 2430-2452 2454 2456-2469 2472-2478 2480-2481 2483-2484 2487-2520 2522-2524 2526-2534 2536-2540 2542-2545 2547-2556 2558-2568
  2570-2571 2574-2578 2580-2585 2588-2598 2602-2604 2606-2621 2623-2639 2649-2681 2683-2690 2692-2804 2806-2823 2833-2840 2842-2846 2848-2883 4000 4002
  4004 4006 4008 4010 4012 4014 4016 4019-4078 4081-4085 4091-4092 4094-4128 5001-5002 5009-5012 5023-5025 5033 5042 5047 5051-5059 5061-5083 5085-5098
  5101-5112 6000-6002 6004-6017 6019-6020 6023-6027 6029-6032 6034-6041 6043-6046 6048 6050-6056 6058-6061 6064-6066 6070-6080 6082-6102 6104-6116
  6119-6128 6130-6142 6144 6146-6171 6179-6180 6182-6184 6186-6189 6191-6227 6229-6266 6270-6287 6290-6294 6302 6304-6307 6310 6350-6359 6361-6365 6367
  6369-6371 6374 6377 6379-6421 6423-6425 6500-6506 6600-6609 6611-6695 6697-6707 6709-6715 6717-6721 6803-6809 6900-6903 6905-6909 6911-6932 7005-7006
  7008-7020 7022-7061 8000-8006 8008-8013 8016-8017 8019-8040 9005-9023 9025-9039 17000-17002 17004-17021 18000 18002-18004 18006-18007 18009-18019
  18024 18026-18039 18041-18051 18053-18061 69010 80001-80010 90001-90008 90010-90014 90016-90031 90034-90039 90041 90053-90071 95001 95003-95009
  95011-95075 95077-95102 95105-95173 95175-95177 95179-95197
`
it("the compiler has no error that nobody has judged", () => {
  // The compiler is one program, which holds the name of each message with its number: `Circular_definition_of_import_alias_0_2303`.
  const text = readFileSync(compilerProgram(), "utf8")
  const all = new Set([...text.matchAll(/[A-Za-z_][\w$]*?_(\d{4,5})(?!\d)/g)].map(([, number]) => Number(number)))
  const judged = JUDGED.trim().split(/\s+/).map((range) => range.split("-").map(Number) as [number, number?])
  // For each new number: does Node load a program with that error under `// @ts-ignore`, and does it do there what its text says? Programs for it go to `support/silenced-programs.ts`.
  expect([...all].filter((number) => !judged.some(([first, last = first]) => number >= first && number <= last)).sort((a, b) => a - b)).toEqual([])
  expect(all.size).toBeGreaterThan(2000)
})

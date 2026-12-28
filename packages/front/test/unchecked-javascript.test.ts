import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/**
 * T-P6-538 (ADR-EL-006 clause (b)): a project is refused with TSL-E007 for the JavaScript files it holds that nobody
 * checked, and not for the setting `allowJs`, which Next writes into every new project.
 */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
type Options = Readonly<Record<string, unknown>>
const OPTIONS: Options = { target: "esnext", module: "nodenext", moduleResolution: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, allowJs: true }

function projectOf(files: Files, options: Options = {}, include: readonly string[] = ["**/*"]) {
  const repoRoot = mkdtempSync(join(tmpdir(), "tsl-unchecked-js-"))
  directories.push(repoRoot)
  for (const [name, text] of Object.entries({ "package.json": '{ "type": "module" }', "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, ...options }, include }), ...files })) {
    mkdirSync(dirname(join(repoRoot, name)), { recursive: true })
    writeFileSync(join(repoRoot, name), text)
  }
  return { repoRoot, tsconfig: "tsconfig.json" }
}
const errorsOf = (project: ReturnType<typeof projectOf>) =>
  withProject(project, ({ errors }) => errors.map(({ code, typescriptCode, message, span }) => ({ code: typescriptCode === undefined ? code : `${code} TS${typescriptCode}`, message, file: span.file })))
const codesOf = (...of: Parameters<typeof projectOf>) => errorsOf(projectOf(...of)).map(({ code }) => code)

const TS = "export const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v\n"
const JS = "export const b = 1\n"

describe("the files of the program decide, not the setting (TSL-E007, T-P6-538)", () => {
  it.each<[string, Files, Options, (readonly string[])?]>([
    ["no JavaScript file", { "a.ts": TS }, {}],
    ["no JavaScript file, checkJs written off", { "a.ts": TS }, { checkJs: false }],
    ["a JavaScript file that the program does not hold", { "a.ts": TS, "next.config.mjs": JS }, {}, ["**/*.ts"]],
    ["a declaration of a JavaScript file", { "a.ts": 'import { b } from "./b.js"\nexport const c = b\n', "b.js": JS, "b.d.ts": "export declare const b: number\n" }, {}, ["a.ts"]],
    ["a JSON file", { "a.ts": 'import j from "./j.json" with { type: "json" }\nexport const c: number = j.n\n', "j.json": '{ "n": 1 }' }, { resolveJsonModule: true }],
    ["a checked JavaScript file", { "a.ts": TS, "b.js": JS }, { checkJs: true }],
    ["a JavaScript file under @ts-check", { "a.ts": TS, "b.js": `// @ts-check\n${JS}` }, {}],
    ["a JavaScript file under @ts-check, checkJs written off", { "a.ts": TS, "b.js": `// @ts-check\n${JS}` }, { checkJs: false }],
    ["allowJs off", { "a.ts": TS, "b.js": JS }, { allowJs: false }],
  ])("admits %s", (_title, files, options, include) => {
    expect(codesOf(files, options, include)).toEqual([])
  })

  it.each<[string, Files, Options?, (readonly string[])?]>([
    ["b.js", { "a.ts": TS, "b.js": JS }],
    ["b.js", { "a.ts": TS, "b.js": JS }, { checkJs: false }],
    ["b.jsx", { "a.ts": TS, "b.jsx": JS }, { jsx: "preserve" }],
    ["b.mjs", { "a.ts": TS, "b.mjs": JS }],
    ["b.cjs", { "a.ts": TS, "b.cjs": "const b = 1\n" }],
    ["b.js", { "a.ts": 'import { b } from "./b.js"\nexport const c = b\n', "b.js": JS }, {}, ["a.ts"]],
    ["b.js", { "a.ts": 'export const c = async (): Promise<number> => (await import("./b.js")).b\n', "b.js": JS }, {}, ["a.ts"]],
    ["b.js", { "a.ts": TS, "b.js": `/* @ts-check */\n${JS}` }],
    ["b.js", { "a.ts": TS, "b.js": `${JS}// @ts-check\n` }],
    ["b.js", { "a.ts": TS, "b.js": `// @ts-check\n// @ts-nocheck\n${JS}` }],
  ])("refuses at the tsconfig and names %s: %j", (name, files, options, include) => {
    const [first, ...others] = errorsOf(projectOf(files, options, include))
    expect(first).toEqual({
      code: "TSL-E007",
      message: `JavaScript sources are not type-checked: checkJs is off, so the checker reports no error in ${name}, and the types there are not evidence.`,
      file: "tsconfig.json",
    })
    // Whoever says so in the file has TSL-E008 too.
    expect(others.map(({ code }) => code)).toEqual(files[name]!.includes("@ts-nocheck") ? ["TSL-E008"] : [])
  })

  it("names five files, sorted, counts the rest, and leaves out the checked ones", () => {
    const files = Object.fromEntries(["g", "f", "e", "d", "c", "b", "a"].map((name) => [`${name}.js`, name === "c" ? `// @ts-check\n${JS}` : JS]))
    expect(errorsOf(projectOf({ ...files, "h.js": JS })).map(({ message }) => message)).toEqual([expect.stringContaining("no error in a.js, b.js, d.js, e.js, f.js, and 2 more, and the types")])
    // The program holds z.js before y.js, since b.ts imports it.
    expect(errorsOf(projectOf({ "b.ts": 'import "./z.js"\nexport const c = 1\n', "y.js": JS, "z.js": JS }))[0]!.message).toContain("no error in y.js, z.js, and")
  })

  it("stands after the strict flags", () => {
    expect(codesOf({ "a.ts": TS, "b.js": JS }, { noImplicitAny: false })).toEqual(["TSL-E002", "TSL-E007"])
  })

  // What T-P6-521 decides about is not opened here.
  it("refuses a JavaScript file that the program reads out of a package, also under @ts-check", () => {
    const files = { "a.ts": 'import { b } from "pkg"\nexport const c = b\n', "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "main": "index.js" }', "node_modules/pkg/index.js": `// @ts-check\n${JS}` }
    expect(errorsOf(projectOf(files, { maxNodeModuleJsDepth: 1 }, ["a.ts"]))[0]).toMatchObject({ code: "TSL-E007", message: expect.stringContaining("node_modules/pkg/index.js") })
    const linked = projectOf({ "a.ts": files["a.ts"], "lib/package.json": files["node_modules/pkg/package.json"], "lib/index.js": JS }, { maxNodeModuleJsDepth: 1 }, ["a.ts"])
    mkdirSync(join(linked.repoRoot, "node_modules"))
    symlinkSync(join(linked.repoRoot, "lib"), join(linked.repoRoot, "node_modules/pkg"))
    expect(errorsOf(linked)[0]).toMatchObject({ code: "TSL-E007", message: expect.stringContaining("lib/index.js") })
  })
})

it("@ts-check makes the checker say of a file what checkJs makes it say (T-P6-538)", () => {
  const wrong = [
    '/** @type {number} */\nexport const n = "x"\n',
    "export const f = (x) => x\n",
    "export const m = (1).missing\n",
    'import { S } from "./a.ts"\nS.v = 2\n',
    'import { S } from "./a.ts"\nObject.assign(S, 1).none\n',
    '/** @param {number} x */\nexport const f = (x) => x\nf("x")\nlet y\nexport const g = () => y\n',
    "export class C { constructor() { this.v = null } get() { return this.v.none } }\n",
    'export const a = /** @type {{ v: number }} */ ({ v: "x" })\n',
    "/** @typedef {{ n: Missing }} T */\n/** @type {T} */\nexport const t = { n: 1 }\n",
  ]
  for (const text of wrong) {
    const byFile = codesOf({ "a.ts": TS, "b.js": `// @ts-check\n${text}` })
    expect(byFile, text).toEqual(codesOf({ "a.ts": TS, "b.js": text }, { checkJs: true }))
    expect(byFile, text).not.toEqual([])
    expect(codesOf({ "a.ts": TS, "b.js": text }), text).toEqual(["TSL-E007"])
  }
})

const outcomesOf = async (files: Files, options: Options) => {
  const project = projectOf(files, options)
  const { outcomes, program } = await extractProgram(project.tsconfig, { repoRoot: project.repoRoot })
  return { outcomes: outcomes.map(({ decl, status, codes }) => `${decl.replace(/^.*#/, "")} ${status} ${codes.join(" ")}`.trim()), modules: program.modules }
}

it("a project without a JavaScript file has the outcome that it has with allowJs off (T-P6-538)", async () => {
  const files = { "a.ts": `${TS}export const no = (x: any): number => x\n`, "c.ts": 'import { read } from "./a.ts"\nexport const twice = (): number => read() * 2\n' }
  const [on, off] = [await outcomesOf(files, {}), await outcomesOf(files, { allowJs: false })]
  expect(on).toEqual(off)
  expect(on.outcomes).toEqual(["S extracted", "read extracted", "no refused TSL-E100", "twice extracted"])
})

/** Why the whole project goes, and not only what reaches the file: nothing in `a.ts` names the other file, and Node reads 2. */
it.each([
  ["b.cjs", 'require("./a.ts").S.v = 2\n'],
  ["b.cjs", 'exports.go = () => { require("./a.ts").S.v = 2 }\n'],
  ["b.js", 'import { S } from "./a.ts"\n/** @type {string} */\nconst s = S\ns.v = 2\n'],
])("refuses the project for an unchecked %s that changes what a.ts reads: %j (T-P6-538)", (name, text) => {
  expect(codesOf({ "a.ts": TS, [name]: text })).toEqual(["TSL-E007"])
})

/** And what reaches the file has types that are wrong. */
it.each<[string, Files]>([
  ["a JSDoc type", { "a.ts": 'import { n } from "./b.js"\nexport const read = (): number => n + 1\n', "b.js": '/** @type {number} */\nexport const n = "x"\n' }],
  ["module.exports", { "a.ts": 'import b from "./b.cjs"\nexport const read = (): number => b.n + 1\n', "b.cjs": 'exports.n = /** @type {number} */ (/** @type {unknown} */ ("x"))\n' }],
  ["a global of a script", { "a.ts": "export const read = (): number => LIMIT + 1\n", "b.cjs": '/** @type {number} */\nvar LIMIT = "x"\n' }],
])("refuses the project for %s (T-P6-538)", (_title, files) => {
  expect(codesOf(files, { esModuleInterop: true })[0]).toBe("TSL-E007")
})
